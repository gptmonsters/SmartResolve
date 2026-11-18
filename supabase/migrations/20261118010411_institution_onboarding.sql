begin;

create table public.platform_reviewers (
  auth_user_id uuid primary key references auth.users(id),
  active boolean not null default true
);

create table public.institution_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references auth.users(id),
  name text not null check (length(btrim(name)) between 2 and 200),
  institution_type text not null check (institution_type in ('primary', 'secondary', 'college', 'polytechnic', 'university')),
  location text not null check (length(btrim(location)) between 2 and 300),
  contact_email text not null,
  evidence_path text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  institution_id uuid unique references public.institutions(id),
  created_at timestamptz not null default now(),
  check (evidence_path like applicant_id::text || '/%'),
  check ((status = 'approved') = (institution_id is not null))
);
create unique index application_one_pending_per_applicant
  on public.institution_applications (applicant_id) where status = 'pending';

create table public.institution_application_reviews (
  application_id uuid primary key references public.institution_applications(id),
  reviewer_id uuid not null references public.platform_reviewers(auth_user_id),
  decision text not null check (decision in ('approved','rejected')),
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.institution_admin_activations (
  application_id uuid primary key references public.institution_applications(id),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

alter table public.platform_reviewers enable row level security;
alter table public.institution_applications enable row level security;
alter table public.institution_application_reviews enable row level security;
alter table public.institution_admin_activations enable row level security;
revoke all on public.platform_reviewers, public.institution_applications,
  public.institution_application_reviews, public.institution_admin_activations
  from public, anon, authenticated, service_role;
grant select on public.platform_reviewers to service_role;
grant select, insert, update on public.institution_applications, public.institution_admin_activations to service_role;
grant insert, select on public.institution_application_reviews to service_role;
grant select on public.institution_applications to authenticated;
create policy applicant_reads_own_application on public.institution_applications for select to authenticated
  using (applicant_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('institution-evidence', 'institution-evidence', false, 5242880, array['application/pdf','image/jpeg','image/png']);
create policy institution_evidence_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'institution-evidence') with check (bucket_id <> 'institution-evidence');

-- The service adapter must verify the caller's session and supply its user ID.
create function public.submit_institution_application(
  p_applicant_id uuid, p_name text, p_type text, p_location text, p_evidence_path text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_email text;
  v_id uuid;
begin
  select lower(email) into v_email from auth.users
  where id = p_applicant_id and email_confirmed_at is not null and email is not null;
  if not found then raise exception 'Verified email required' using errcode = '42501'; end if;
  if exists (select 1 from public.platform_reviewers where auth_user_id = p_applicant_id)
     or exists (select 1 from public.institution_accounts where auth_user_id = p_applicant_id) then
    raise exception 'Use a separate institution identity' using errcode = '42501';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'institution-evidence' and name = p_evidence_path) then
    raise exception 'Evidence required' using errcode = '22023';
  end if;
  insert into public.institution_applications (applicant_id,name,institution_type,location,contact_email,evidence_path)
  values (p_applicant_id,btrim(p_name),p_type,btrim(p_location),v_email,p_evidence_path)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.review_institution_application(
  p_reviewer_id uuid, p_application_id uuid, p_approve boolean, p_reason text, p_code text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_application public.institution_applications;
  v_institution_id uuid;
  v_decision text;
begin
  if not exists (select 1 from public.platform_reviewers where auth_user_id = p_reviewer_id and active) then
    raise exception 'Reviewer required' using errcode = '42501';
  end if;
  select * into v_application from public.institution_applications where id = p_application_id for update;
  if not found or v_application.applicant_id = p_reviewer_id then
    raise exception 'Invalid application scope' using errcode = '42501';
  end if;
  if v_application.status <> 'pending' then raise exception 'Application already reviewed' using errcode = '22023'; end if;
  if p_approve is null then raise exception 'Decision required' using errcode = '22023'; end if;
  v_decision := case when p_approve then 'approved' else 'rejected' end;
  if p_approve then
    insert into public.institutions (code,name,active)
    values (upper(btrim(p_code)),v_application.name,false) returning id into v_institution_id;
    insert into public.institution_admin_activations (application_id,expires_at)
    values (p_application_id,statement_timestamp() + interval '7 days');
  end if;
  insert into public.institution_application_reviews (application_id,reviewer_id,decision,reason)
  values (p_application_id,p_reviewer_id,v_decision,btrim(p_reason));
  update public.institution_applications set status=v_decision,institution_id=v_institution_id where id=p_application_id;
  return v_institution_id;
end;
$$;

create function public.activate_first_institution_admin(
  p_applicant_id uuid, p_application_id uuid
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_application public.institution_applications;
  v_activation public.institution_admin_activations;
  v_account_id uuid;
begin
  select * into v_application from public.institution_applications
  where id=p_application_id and applicant_id=p_applicant_id and status='approved';
  if not found then raise exception 'Invalid application scope' using errcode='42501'; end if;
  if not exists (
    select 1 from auth.users where id=p_applicant_id and email_confirmed_at is not null
    and lower(email)=v_application.contact_email
  ) then raise exception 'Verified application email required' using errcode='42501'; end if;
  select * into v_activation from public.institution_admin_activations
  where application_id=p_application_id for update;
  if not found or v_activation.consumed_at is not null or v_activation.expires_at <= statement_timestamp() then
    raise exception 'Activation unavailable' using errcode='22023';
  end if;
  insert into public.institution_accounts (institution_id,auth_user_id,role,login_identifier)
  values (v_application.institution_id,p_applicant_id,'first_admin',v_application.contact_email) returning id into v_account_id;
  insert into public.institution_account_permissions (institution_id,account_id,permission_code)
  select v_application.institution_id,v_account_id,code from public.institution_permissions
  where code in ('review_complaints','manage_accounts','assign_complaints','approve_closure');
  update public.institution_admin_activations set consumed_at=statement_timestamp() where application_id=p_application_id;
  update public.institutions set active=true where id=v_application.institution_id;
  insert into public.audit_events (institution_id,actor_account_id,action)
  values (v_application.institution_id,v_account_id,'first_admin_activated');
  return v_account_id;
end;
$$;
revoke all on function public.submit_institution_application(uuid,text,text,text,text),
  public.review_institution_application(uuid,uuid,boolean,text,text),
  public.activate_first_institution_admin(uuid,uuid) from public, anon, authenticated;
grant execute on function public.submit_institution_application(uuid,text,text,text,text),
  public.review_institution_application(uuid,uuid,boolean,text,text),
  public.activate_first_institution_admin(uuid,uuid) to service_role;

-- Service RPCs need only verified identity fields from the Auth schema.
grant usage on schema auth to service_role;
grant select (id,email,email_confirmed_at) on auth.users to service_role;

commit;
