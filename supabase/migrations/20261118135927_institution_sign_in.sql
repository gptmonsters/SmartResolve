begin;

create table public.institution_login_limits (
  digest text primary key,
  window_started_at timestamptz not null,
  attempts integer not null check (attempts between 1 and 10)
);
create index institution_login_limits_window on public.institution_login_limits(window_started_at);
alter table public.institution_login_limits enable row level security;
revoke all on public.institution_login_limits from public, anon, authenticated, service_role;
grant select, insert, update on public.institution_login_limits to service_role;

create function public.resolve_institution_login(p_school_code text,p_identifier text,p_student boolean)
returns table(auth_user_id uuid,email text,role public.institution_role,institution_id uuid)
language plpgsql security invoker set search_path='' as $$
declare
  v_now timestamptz := statement_timestamp();
  v_code text := upper(btrim(p_school_code));
  v_identifier text := lower(btrim(p_identifier));
  v_key text;
begin
  if v_code is null or v_code !~ '^[A-Z0-9]{2,16}$' or
     v_identifier is null or length(v_identifier) not between 1 and 254 or p_student is null then
    return;
  end if;
  v_key := encode(sha256(convert_to(jsonb_build_array(v_code,v_identifier,p_student)::text,'UTF8')),'hex');
  insert into public.institution_login_limits as l(digest,window_started_at,attempts)
  values(v_key,v_now,1)
  on conflict(digest) do update set
    window_started_at=case when l.window_started_at <= v_now-interval '10 minutes' then v_now else l.window_started_at end,
    attempts=case when l.window_started_at <= v_now-interval '10 minutes' then 1 else l.attempts+1 end
  where l.window_started_at <= v_now-interval '10 minutes' or l.attempts < 10;
  if not found then return; end if;

  return query select a.auth_user_id,u.email::text,a.role,i.id
  from public.institutions i join public.institution_accounts a on a.institution_id=i.id
  join auth.users u on u.id=a.auth_user_id
  where i.code=v_code and i.active and a.active and u.email_confirmed_at is not null
    and (case when p_student then a.role='student' and a.login_identifier=v_identifier
      else a.role in ('officer','admin','first_admin') and lower(u.email)=v_identifier end);
end;
$$;
revoke all on function public.resolve_institution_login(text,text,boolean) from public, anon, authenticated;
grant execute on function public.resolve_institution_login(text,text,boolean) to service_role;

select cron.schedule('smartresolve-login-rate-limit-cleanup','17 * * * *',
  $$delete from public.institution_login_limits where window_started_at < now() - interval '1 hour'$$);

commit;
