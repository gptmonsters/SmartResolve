begin;

create extension if not exists pg_cron;

create table public.institution_suspension_notices (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  reviewer_id uuid not null references public.platform_reviewers(auth_user_id),
  reason text not null check (length(btrim(reason)) between 1 and 2000),
  effective_at timestamptz not null,
  created_at timestamptz not null default statement_timestamp(),
  applied_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.platform_reviewers(auth_user_id),
  check (effective_at > created_at),
  check (applied_at is null or cancelled_at is null)
);
create unique index institution_single_suspension_notice
  on public.institution_suspension_notices (institution_id)
  where applied_at is null and cancelled_at is null;
create index institution_due_suspension_notices
  on public.institution_suspension_notices (effective_at, institution_id)
  where applied_at is null and cancelled_at is null;

alter table public.institution_suspension_notices enable row level security;
revoke all on public.institution_suspension_notices from public, anon, authenticated, service_role;
grant select, insert, update on public.institution_suspension_notices to service_role;

create function public.plan_institution_suspension(
  p_reviewer_id uuid, p_institution_id uuid, p_reason text, p_effective_at timestamptz
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  perform 1 from public.platform_reviewers where auth_user_id=p_reviewer_id and active;
  if not found then raise exception 'Reviewer required' using errcode='42501'; end if;
  perform 1 from public.institutions where id=p_institution_id and active for update;
  if not found then raise exception 'Active institution required' using errcode='22023'; end if;
  if p_effective_at is null or not isfinite(p_effective_at) or p_effective_at <= statement_timestamp() then
    raise exception 'Suspension time must be in the future' using errcode='22023';
  end if;
  insert into public.institution_suspension_notices(institution_id,reviewer_id,reason,effective_at)
  values(p_institution_id,p_reviewer_id,btrim(p_reason),p_effective_at) returning id into v_id;
  return v_id;
end;
$$;

create function public.cancel_institution_suspension(p_reviewer_id uuid, p_institution_id uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid;
begin
  perform 1 from public.platform_reviewers where auth_user_id=p_reviewer_id and active;
  if not found then raise exception 'Reviewer required' using errcode='42501'; end if;
  perform 1 from public.institutions where id=p_institution_id for update;
  update public.institution_suspension_notices
  set cancelled_at=statement_timestamp(), cancelled_by=p_reviewer_id
  where institution_id=p_institution_id and applied_at is null and cancelled_at is null
  returning id into v_id;
  if not found then raise exception 'No pending suspension' using errcode='22023'; end if;
  return v_id;
end;
$$;

create function public.cancel_notice_on_institution_status_change()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.institution_suspension_notices set cancelled_at=statement_timestamp()
  where institution_id=new.id and applied_at is null and cancelled_at is null;
  return new;
end;
$$;

create trigger cancel_notice_on_status_change after update of active on public.institutions
for each row when (old.active is distinct from new.active)
execute function public.cancel_notice_on_institution_status_change();

create function public.apply_due_institution_suspensions()
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_institution_id uuid;
  v_notice public.institution_suspension_notices;
  v_count integer := 0;
begin
  for v_institution_id in
    select i.id from public.institutions i
    join public.institution_suspension_notices s on s.institution_id=i.id
    where i.active and s.applied_at is null and s.cancelled_at is null and s.effective_at <= statement_timestamp()
    order by s.effective_at, i.id limit 100 for update of i skip locked
  loop
    update public.institution_suspension_notices set applied_at=statement_timestamp()
    where institution_id=v_institution_id and applied_at is null and cancelled_at is null and effective_at <= statement_timestamp()
    returning * into v_notice;
    if not found then continue; end if;

    insert into public.institution_status_events(institution_id,reviewer_id,action,reason)
    values(v_institution_id,v_notice.reviewer_id,'suspend',v_notice.reason);
    update public.institutions set active=false where id=v_institution_id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.plan_institution_suspension(uuid,uuid,text,timestamptz),
  public.cancel_institution_suspension(uuid,uuid), public.cancel_notice_on_institution_status_change(),
  public.apply_due_institution_suspensions() from public, anon, authenticated, service_role;
grant execute on function public.plan_institution_suspension(uuid,uuid,text,timestamptz),
  public.cancel_institution_suspension(uuid,uuid) to service_role;

select cron.schedule('smartresolve-institution-suspensions', '* * * * *',
  'select public.apply_due_institution_suspensions()');

commit;
