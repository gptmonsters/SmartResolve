begin;

create table public.organization_units (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  parent_id uuid,
  name text not null check (length(btrim(name)) between 2 and 160),
  unit_type text not null check (unit_type in ('school','faculty','department','programme','level','section','class','arm')),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (institution_id,id),
  foreign key (institution_id,parent_id) references public.organization_units(institution_id,id)
);
create unique index organization_unit_unique_active_name
  on public.organization_units(institution_id,parent_id,lower(name)) nulls not distinct where archived_at is null;

create table public.institution_enrollments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  unit_id uuid,
  full_name text not null check (length(btrim(full_name)) between 2 and 160),
  email text not null check (length(email) <= 254 and email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  matric text check (matric is null or (length(matric) between 1 and 80 and matric = lower(btrim(matric)))),
  role public.institution_role not null check (role in ('student','officer','admin')),
  provisioned_by uuid not null,
  account_id uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  activated_at timestamptz,
  unique (institution_id,email),
  unique (institution_id,matric),
  unique (account_id),
  foreign key (institution_id,unit_id) references public.organization_units(institution_id,id),
  foreign key (institution_id,provisioned_by) references public.institution_accounts(institution_id,id),
  foreign key (institution_id,account_id) references public.institution_accounts(institution_id,id),
  check ((role='student') = (matric is not null)),
  check ((account_id is null) = (activated_at is null))
);

alter table public.organization_units enable row level security;
alter table public.institution_enrollments enable row level security;
revoke all on public.organization_units, public.institution_enrollments from public, anon, authenticated, service_role;
grant select, insert, update on public.organization_units, public.institution_enrollments to service_role;

create function public.institution_account_manager(p_user_id uuid)
returns public.institution_accounts language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts;
begin
  select a.* into v_actor from public.institution_accounts a
  join public.institutions i on i.id=a.institution_id
  where a.auth_user_id=p_user_id and a.active and i.active and a.role in ('admin','first_admin')
    and exists (select 1 from public.institution_account_permissions p
      where (p.institution_id,p.account_id)=(a.institution_id,a.id) and p.permission_code='manage_accounts')
  for share of a,i;
  if not found then raise exception 'Account management access required' using errcode='42501'; end if;
  return v_actor;
end;
$$;

create function public.provision_institution_enrollments(p_user_id uuid,p_entries jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare
  v_actor public.institution_accounts;
  v_count integer;
begin
  v_actor := public.institution_account_manager(p_user_id);
  if jsonb_typeof(p_entries) is distinct from 'array' then
    raise exception 'Provide an array of enrollments' using errcode='22023';
  end if;
  if jsonb_array_length(p_entries) not between 1 and 100 then
    raise exception 'Provide between 1 and 100 enrollments' using errcode='22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_entries) as e(role text)
    where e.role is null or e.role not in ('student','officer','admin')
      or (e.role='admin' and v_actor.role <> 'first_admin')
  ) then raise exception 'Cannot provision requested role' using errcode='42501'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_entries) as entry(unit_id uuid)
    where entry.unit_id is not null and not exists (
      select 1 from public.organization_units u where u.id=entry.unit_id
        and u.institution_id=v_actor.institution_id and u.archived_at is null
    )
  ) then raise exception 'Invalid organization unit' using errcode='22023'; end if;

  insert into public.institution_enrollments(institution_id,unit_id,full_name,email,matric,role,provisioned_by)
  select v_actor.institution_id,e.unit_id,btrim(e.full_name),lower(btrim(e.email)),
    nullif(lower(btrim(e.matric)),''),e.role::public.institution_role,v_actor.id
  from jsonb_to_recordset(p_entries) as e(unit_id uuid,full_name text,email text,matric text,role text);

  get diagnostics v_count = row_count;
  insert into public.audit_events(institution_id,actor_account_id,action)
  values(v_actor.institution_id,v_actor.id,'enrollments_provisioned');
  return v_count;
end;
$$;

create function public.activate_institution_enrollment(p_user_id uuid,p_school_code text,p_matric text,p_mfa_verified boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  v_entry public.institution_enrollments;
  v_email text;
  v_institution_id uuid;
  v_account_id uuid;
begin
  select lower(u.email) into v_email from auth.users u
  where u.id=p_user_id and u.email_confirmed_at is not null;
  if not found or exists (select 1 from public.platform_reviewers where auth_user_id=p_user_id) then
    raise exception 'Enrollment unavailable' using errcode='42501';
  end if;

  select i.id into v_institution_id from public.institutions i
  where i.code=upper(btrim(p_school_code)) and i.active for share;
  if not found then raise exception 'Enrollment unavailable' using errcode='42501'; end if;
  select e.* into v_entry from public.institution_enrollments e
  where e.institution_id=v_institution_id and e.email=v_email
    and (e.matric is not distinct from nullif(lower(btrim(p_matric)),''))
  for update;
  if not found or (v_entry.account_id is null and v_entry.expires_at <= statement_timestamp())
     or (v_entry.role='admin' and p_mfa_verified is distinct from true) then
    raise exception 'Enrollment unavailable' using errcode='42501';
  end if;
  if v_entry.account_id is not null then
    select id into v_account_id from public.institution_accounts
    where id=v_entry.account_id and auth_user_id=p_user_id and active;
    if not found then raise exception 'Enrollment unavailable' using errcode='42501'; end if;
    return v_account_id;
  end if;

  if exists (select 1 from public.institution_accounts where auth_user_id=p_user_id)
     or exists (select 1 from public.institution_applications where applicant_id=p_user_id and status in ('pending','approved')) then
    raise exception 'Enrollment unavailable' using errcode='42501';
  end if;
  insert into public.institution_accounts(institution_id,auth_user_id,role,login_identifier)
  values(v_institution_id,p_user_id,v_entry.role,coalesce(v_entry.matric,v_email))
  returning id into v_account_id;
  update public.institution_enrollments set account_id=v_account_id,activated_at=statement_timestamp() where id=v_entry.id;
  insert into public.audit_events(institution_id,actor_account_id,action)
  values(v_institution_id,v_account_id,'enrollment_activated');
  return v_account_id;
end;
$$;

create function public.create_institution_unit(p_user_id uuid,p_parent_id uuid,p_name text,p_type text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts; v_id uuid;
begin
  v_actor := public.institution_account_manager(p_user_id);
  if p_parent_id is not null and not exists (
    select 1 from public.organization_units where institution_id=v_actor.institution_id
      and id=p_parent_id and archived_at is null
  ) then raise exception 'Invalid parent unit' using errcode='22023'; end if;
  insert into public.organization_units(institution_id,parent_id,name,unit_type)
  values(v_actor.institution_id,p_parent_id,btrim(p_name),p_type) returning id into v_id;
  return v_id;
end;
$$;

create function public.create_institution_category(p_user_id uuid,p_name text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts; v_id uuid;
begin
  v_actor := public.institution_account_manager(p_user_id);
  if length(btrim(p_name)) not between 2 and 160 then
    raise exception 'Invalid category name' using errcode='22023';
  end if;
  insert into public.complaint_categories(institution_id,name)
  values(v_actor.institution_id,btrim(p_name)) returning id into v_id;
  return v_id;
end;
$$;

create function public.set_institution_account_permission(
  p_user_id uuid,p_target_account_id uuid,p_permission_code text,p_enabled boolean
) returns void language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts;
begin
  v_actor := public.institution_account_manager(p_user_id);
  if v_actor.role <> 'first_admin' or p_enabled is null
    or p_permission_code is null or p_permission_code not in ('manage_accounts','review_complaints','assign_complaints','approve_closure') then
    raise exception 'Permission change unavailable' using errcode='42501';
  end if;
  perform 1 from public.institution_accounts where id=p_target_account_id
    and institution_id=v_actor.institution_id and active and role='admin' for update;
  if not found then raise exception 'Permission change unavailable' using errcode='42501'; end if;
  if p_enabled then
    insert into public.institution_account_permissions(institution_id,account_id,permission_code)
    values(v_actor.institution_id,p_target_account_id,p_permission_code) on conflict do nothing;
  else
    delete from public.institution_account_permissions where institution_id=v_actor.institution_id
      and account_id=p_target_account_id and permission_code=p_permission_code;
  end if;
  insert into public.audit_events(institution_id,actor_account_id,action)
  values(v_actor.institution_id,v_actor.id,'account_permission_changed');
end;
$$;

grant delete on public.institution_account_permissions to service_role;
revoke all on function public.institution_account_manager(uuid), public.provision_institution_enrollments(uuid,jsonb),
  public.activate_institution_enrollment(uuid,text,text,boolean), public.create_institution_unit(uuid,uuid,text,text),
  public.create_institution_category(uuid,text), public.set_institution_account_permission(uuid,uuid,text,boolean)
  from public, anon, authenticated;
grant execute on function public.institution_account_manager(uuid), public.provision_institution_enrollments(uuid,jsonb),
  public.activate_institution_enrollment(uuid,text,text,boolean), public.create_institution_unit(uuid,uuid,text,text),
  public.create_institution_category(uuid,text), public.set_institution_account_permission(uuid,uuid,text,boolean)
  to service_role;

commit;
