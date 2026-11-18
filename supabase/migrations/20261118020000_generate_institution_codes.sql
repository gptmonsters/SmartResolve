create or replace function public.review_institution_application(
  p_reviewer_id uuid, p_application_id uuid, p_approve boolean, p_reason text, p_code text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_application public.institution_applications;
  v_institution_id uuid;
  v_decision text;
  v_prefix text;
  v_code text;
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
    -- Keep the legacy argument for rolling deploys. The database issues every new code.
    select string_agg(left(word, 1), '' order by ord) into v_prefix
    from regexp_split_to_table(upper(v_application.name), '[^A-Z0-9]+') with ordinality as words(word, ord)
    where word <> '' and word not in ('OF','AND','THE','FOR','AT','IN','ON');
    if coalesce(length(v_prefix), 0) < 2 then
      v_prefix := left(regexp_replace(upper(v_application.name), '[^A-Z0-9]', '', 'g'), 6);
    end if;
    v_prefix := left(coalesce(nullif(v_prefix, ''), 'SCH'), 8);

    for attempt in 1..16 loop
      v_code := v_prefix || upper(left(replace(gen_random_uuid()::text, '-', ''), 6));
      insert into public.institutions (code,name,active)
      values (v_code,v_application.name,false)
      on conflict (code) do nothing
      returning id into v_institution_id;
      exit when found;
    end loop;
    if v_institution_id is null then
      raise exception 'Could not allocate institution code' using errcode = '40001';
    end if;
    insert into public.institution_admin_activations (application_id,expires_at)
    values (p_application_id,statement_timestamp() + interval '7 days');
  end if;
  insert into public.institution_application_reviews (application_id,reviewer_id,decision,reason)
  values (p_application_id,p_reviewer_id,v_decision,btrim(p_reason));
  update public.institution_applications set status=v_decision,institution_id=v_institution_id where id=p_application_id;
  return v_institution_id;
end;
$$;
