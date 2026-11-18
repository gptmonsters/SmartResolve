begin;

create table public.institution_status_events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  reviewer_id uuid not null references public.platform_reviewers(auth_user_id),
  action text not null check (action in ('suspend','reactivate')),
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index institution_status_events_latest
  on public.institution_status_events(institution_id, created_at desc);

create table public.institution_appeals (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  suspended_event_id uuid not null references public.institution_status_events(id),
  applicant_account_id uuid not null,
  reason text not null check (length(btrim(reason)) between 1 and 4000),
  created_at timestamptz not null default now(),
  unique (suspended_event_id),
  foreign key (institution_id,applicant_account_id) references public.institution_accounts(institution_id,id)
);

alter table public.institution_status_events enable row level security;
alter table public.institution_appeals enable row level security;
revoke all on public.institution_status_events, public.institution_appeals
  from public, anon, authenticated, service_role;
grant select, insert on public.institution_status_events, public.institution_appeals to service_role;

create function public.set_institution_suspension(
  p_reviewer_id uuid, p_institution_id uuid, p_suspend boolean, p_reason text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  v_active boolean;
  v_id uuid;
begin
  perform 1 from public.platform_reviewers where auth_user_id=p_reviewer_id and active;
  if not found then raise exception 'Reviewer required' using errcode='42501'; end if;
  select active into v_active from public.institutions where id=p_institution_id for update;
  if not found or p_suspend is null or v_active <> p_suspend then
    raise exception 'Invalid institution status change' using errcode='22023';
  end if;
  if not exists (select 1 from public.institution_accounts
    where institution_id=p_institution_id and role='first_admin' and active) then
    raise exception 'Institution activation required' using errcode='22023';
  end if;
  insert into public.institution_status_events(institution_id,reviewer_id,action,reason)
  values (p_institution_id,p_reviewer_id,case when p_suspend then 'suspend' else 'reactivate' end,btrim(p_reason))
  returning id into v_id;
  update public.institutions set active=not p_suspend where id=p_institution_id;
  return v_id;
end;
$$;

create function public.submit_institution_appeal(
  p_applicant_id uuid, p_institution_id uuid, p_reason text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  v_account_id uuid;
  v_event_id uuid;
  v_appeal_id uuid;
begin
  select a.id into v_account_id from public.institution_accounts a
  join public.institutions i on i.id=a.institution_id
  where i.id=p_institution_id and not i.active and a.auth_user_id=p_applicant_id
    and a.role='first_admin' and a.active for share of i,a;
  if not found then raise exception 'Invalid appeal scope' using errcode='42501'; end if;
  select id into v_event_id from public.institution_status_events
  where institution_id=p_institution_id and action='suspend'
  order by created_at desc,id desc limit 1;
  if not found then raise exception 'Suspension required' using errcode='22023'; end if;
  insert into public.institution_appeals(institution_id,suspended_event_id,applicant_account_id,reason)
  values (p_institution_id,v_event_id,v_account_id,btrim(p_reason)) returning id into v_appeal_id;
  return v_appeal_id;
end;
$$;

revoke all on function public.set_institution_suspension(uuid,uuid,boolean,text),
  public.submit_institution_appeal(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.set_institution_suspension(uuid,uuid,boolean,text),
  public.submit_institution_appeal(uuid,uuid,text) to service_role;

commit;
