begin;
alter table public.institution_enrollments add column invitation_requested_at timestamptz;

create function public.update_pending_institution_enrollment(
  p_user_id uuid,p_enrollment_id uuid,p_full_name text,p_email text,p_renew boolean
) returns void language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts;
begin
  v_actor := public.institution_account_manager(p_user_id);
  if p_renew is null or ((p_full_name is null) <> (p_email is null)) or (p_full_name is null and not p_renew) then
    raise exception 'Invalid enrollment update' using errcode='22023';
  end if;
  update public.institution_enrollments
  set full_name=coalesce(btrim(p_full_name),full_name),
      email=coalesce(lower(btrim(p_email)),email),
      expires_at=case when p_renew then statement_timestamp()+interval '7 days' else expires_at end
  where id=p_enrollment_id and institution_id=v_actor.institution_id and account_id is null
    and (role <> 'admin' or v_actor.role='first_admin');
  if not found then raise exception 'Enrollment update unavailable' using errcode='42501'; end if;
  insert into public.audit_events(institution_id,actor_account_id,action)
  values (v_actor.institution_id,v_actor.id,case when p_renew then 'enrollment_renewed' else 'enrollment_updated' end);
end;
$$;

create function public.prepare_staff_invitation(p_user_id uuid,p_enrollment_id uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare v_actor public.institution_accounts; v_email text;
begin
  v_actor := public.institution_account_manager(p_user_id);
  update public.institution_enrollments
  set invitation_requested_at=statement_timestamp()
  where id=p_enrollment_id and institution_id=v_actor.institution_id and account_id is null
    and role in ('officer','admin') and (role <> 'admin' or v_actor.role='first_admin')
    and expires_at>statement_timestamp()
    and (invitation_requested_at is null or invitation_requested_at < statement_timestamp()-interval '1 minute')
  returning email into v_email;
  if not found then raise exception 'Staff invitation unavailable' using errcode='22023'; end if;
  insert into public.audit_events(institution_id,actor_account_id,action)
  values(v_actor.institution_id,v_actor.id,'staff_invitation_requested');
  return v_email;
end;
$$;

revoke all on function public.update_pending_institution_enrollment(uuid,uuid,text,text,boolean),
 public.prepare_staff_invitation(uuid,uuid) from public, anon, authenticated;
grant execute on function public.update_pending_institution_enrollment(uuid,uuid,text,text,boolean),
 public.prepare_staff_invitation(uuid,uuid) to service_role;
commit;
