begin;

create type public.institution_role as enum ('student', 'officer', 'admin', 'first_admin');
create type public.complaint_status as enum ('pending', 'in_review', 'assigned', 'in_progress', 'resolved', 'closed');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{2,16}$'),
  name text not null check (length(btrim(name)) > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.institution_accounts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  auth_user_id uuid not null unique references auth.users(id),
  role public.institution_role not null,
  login_identifier text not null check (login_identifier = lower(btrim(login_identifier)) and login_identifier <> ''),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, id),
  unique (institution_id, role, login_identifier)
);

create unique index institution_accounts_first_admin
  on public.institution_accounts (institution_id) where role = 'first_admin' and active;

create table public.institution_permissions (
  code text primary key check (code ~ '^[a-z_]+$')
);
insert into public.institution_permissions (code)
values ('review_complaints'), ('manage_accounts'), ('assign_complaints'), ('approve_closure'), ('reveal_confidential_identity');

create table public.institution_account_permissions (
  institution_id uuid not null,
  account_id uuid not null,
  permission_code text not null references public.institution_permissions(code),
  created_at timestamptz not null default now(),
  primary key (institution_id, account_id, permission_code),
  foreign key (institution_id, account_id) references public.institution_accounts(institution_id, id)
);

create table public.complaint_categories (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  name text not null check (length(btrim(name)) > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, id),
  unique (institution_id, name)
);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  category_id uuid not null,
  student_account_id uuid,
  officer_account_id uuid,
  tracking_id text not null unique,
  title text not null check (length(btrim(title)) > 0),
  description text not null check (length(btrim(description)) > 0),
  confidential boolean not null default false,
  status public.complaint_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (institution_id, id),
  check (confidential = (student_account_id is null)),
  foreign key (institution_id, category_id) references public.complaint_categories(institution_id, id),
  foreign key (institution_id, student_account_id) references public.institution_accounts(institution_id, id),
  foreign key (institution_id, officer_account_id) references public.institution_accounts(institution_id, id)
);

create index complaints_institution_status_created on public.complaints (institution_id, status, created_at desc);
create index complaints_institution_category on public.complaints (institution_id, category_id);
create index complaints_institution_officer on public.complaints (institution_id, officer_account_id);
create index complaints_institution_student on public.complaints (institution_id, student_account_id);

create table public.confidential_complaint_identities (
  institution_id uuid not null,
  complaint_id uuid not null,
  student_account_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (institution_id, complaint_id),
  foreign key (institution_id, complaint_id) references public.complaints(institution_id, id),
  foreign key (institution_id, student_account_id) references public.institution_accounts(institution_id, id)
);

create table public.complaint_attachments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  complaint_id uuid not null,
  object_path text not null unique,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  scan_state text not null default 'pending' check (scan_state in ('pending', 'clean', 'blocked')),
  created_at timestamptz not null default now(),
  foreign key (institution_id, complaint_id) references public.complaints(institution_id, id),
  check (object_path like institution_id::text || '/' || complaint_id::text || '/%')
);

create index complaint_attachments_complaint on public.complaint_attachments (institution_id, complaint_id);

create table public.tracking_sequences (
  institution_id uuid not null references public.institutions(id),
  year integer not null check (year between 2000 and 9999),
  last_number bigint not null check (last_number > 0),
  primary key (institution_id, year)
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id),
  actor_account_id uuid,
  complaint_id uuid,
  action text not null check (length(btrim(action)) > 0),
  from_status public.complaint_status,
  to_status public.complaint_status,
  reason text,
  created_at timestamptz not null default now(),
  foreign key (institution_id, actor_account_id) references public.institution_accounts(institution_id, id),
  foreign key (institution_id, complaint_id) references public.complaints(institution_id, id)
);
create index audit_events_institution_created on public.audit_events (institution_id, created_at desc);

create function public.guard_foundation_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  case tg_table_name
    when 'institutions' then
      if new.code is distinct from old.code then
        raise exception 'Institution code is immutable' using errcode = '23514';
      end if;
    when 'complaints' then
      if (new.institution_id, new.tracking_id, new.confidential, new.student_account_id)
         is distinct from (old.institution_id, old.tracking_id, old.confidential, old.student_account_id) then
        raise exception 'Complaint ownership and tracking are immutable' using errcode = '23514';
      end if;
    when 'institution_accounts' then
      if (new.institution_id, new.auth_user_id) is distinct from (old.institution_id, old.auth_user_id) then
        raise exception 'Account institution and identity are immutable' using errcode = '23514';
      end if;
    else null;
  end case;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.guard_foundation_update() from public, anon, authenticated;
create trigger institutions_guard before update on public.institutions
  for each row execute function public.guard_foundation_update();
create trigger institution_accounts_guard before update on public.institution_accounts
  for each row execute function public.guard_foundation_update();
create trigger complaint_categories_update before update on public.complaint_categories
  for each row execute function public.guard_foundation_update();
create trigger complaints_guard before update on public.complaints
  for each row execute function public.guard_foundation_update();

alter table public.institutions enable row level security;
alter table public.institution_accounts enable row level security;
alter table public.institution_permissions enable row level security;
alter table public.institution_account_permissions enable row level security;
alter table public.complaint_categories enable row level security;
alter table public.complaints enable row level security;
alter table public.confidential_complaint_identities enable row level security;
alter table public.complaint_attachments enable row level security;
alter table public.tracking_sequences enable row level security;
alter table public.audit_events enable row level security;

revoke all on public.institutions, public.institution_accounts, public.institution_permissions,
  public.institution_account_permissions, public.complaint_categories, public.complaints,
  public.confidential_complaint_identities, public.complaint_attachments, public.tracking_sequences,
  public.audit_events from public, anon, authenticated, service_role;

grant select on public.institutions, public.institution_accounts,
  public.institution_account_permissions, public.complaint_categories, public.complaints,
  public.confidential_complaint_identities to authenticated;

grant select, insert, update on public.institutions, public.institution_accounts,
  public.institution_account_permissions, public.complaint_categories, public.complaints,
  public.confidential_complaint_identities, public.complaint_attachments, public.tracking_sequences to service_role;
grant select on public.institution_permissions to service_role;
grant select, insert on public.audit_events to service_role;

create policy account_self_read on public.institution_accounts for select to authenticated using (
  auth_user_id = (select auth.uid()) and active
  and (role not in ('admin', 'first_admin') or (select auth.jwt() ->> 'aal') = 'aal2')
);

create policy institution_member_read on public.institutions for select to authenticated using (
  active and exists (select 1 from public.institution_accounts a where a.institution_id = institutions.id)
);

create policy permission_self_read on public.institution_account_permissions for select to authenticated using (
  exists (
    select 1 from public.institution_accounts a
    join public.institutions i on i.id = a.institution_id
    where (a.institution_id, a.id) = (institution_account_permissions.institution_id, institution_account_permissions.account_id)
  )
);

create policy category_member_read on public.complaint_categories for select to authenticated using (
  active and exists (select 1 from public.institutions i where i.id = complaint_categories.institution_id)
);

create policy confidential_author_read on public.confidential_complaint_identities for select to authenticated using (
  exists (
    select 1 from public.institution_accounts a
    join public.institutions i on i.id = a.institution_id
    where (a.institution_id, a.id) = (confidential_complaint_identities.institution_id, confidential_complaint_identities.student_account_id)
      and a.role = 'student'
  )
);

create policy complaint_role_read on public.complaints for select to authenticated using (
  exists (
    select 1 from public.institution_accounts a
    join public.institutions i on i.id = a.institution_id
    where a.institution_id = complaints.institution_id and (
      (a.role = 'student' and (
        a.id = complaints.student_account_id or exists (
          select 1 from public.confidential_complaint_identities c
          where (c.institution_id, c.complaint_id, c.student_account_id)
                = (complaints.institution_id, complaints.id, a.id)
        )
      ))
      or (a.role = 'officer' and a.id = complaints.officer_account_id)
      or (a.role in ('admin', 'first_admin') and exists (
        select 1 from public.institution_account_permissions p
        where (p.institution_id, p.account_id) = (a.institution_id, a.id)
          and p.permission_code = 'review_complaints'
      ))
    )
  )
);

insert into storage.buckets (id, name, public)
values ('complaint-evidence', 'complaint-evidence', false);

-- Restrictive policies keep this bucket server-only even if broad object
-- policies are added for other buckets. Authorized signed URLs come later.
create policy complaint_evidence_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'complaint-evidence')
  with check (bucket_id <> 'complaint-evidence');

create function public.create_complaint_foundation(
  p_actor_account_id uuid, p_institution_id uuid, p_category_id uuid,
  p_title text, p_description text, p_confidential boolean
) returns public.complaints
language plpgsql security invoker set search_path = ''
as $$
declare
  v_code text;
  v_year integer := extract(year from statement_timestamp() at time zone 'UTC');
  v_number bigint;
  v_result public.complaints;
begin
  select i.code into v_code
  from public.institutions i
  join public.institution_accounts a on a.institution_id = i.id
  join public.complaint_categories c on c.institution_id = i.id
  where i.id = p_institution_id and i.active and a.id = p_actor_account_id
    and a.active and a.role = 'student' and c.id = p_category_id and c.active
  for share of i, a, c;

  if not found then
    raise exception 'Invalid complaint scope' using errcode = '42501';
  end if;

  insert into public.tracking_sequences as s (institution_id, year, last_number)
  values (p_institution_id, v_year, 1)
  on conflict (institution_id, year) do update set last_number = s.last_number + 1
  returning last_number into v_number;

  insert into public.complaints (
    institution_id, category_id, student_account_id, tracking_id, title, description, confidential
  ) values (
    p_institution_id, p_category_id, case when not p_confidential then p_actor_account_id end,
    'SR-' || v_code || '-' || v_year || '-' || lpad(v_number::text, greatest(6, length(v_number::text)), '0'),
    btrim(p_title), btrim(p_description), p_confidential
  ) returning * into v_result;

  if p_confidential then
    insert into public.confidential_complaint_identities (institution_id, complaint_id, student_account_id)
    values (p_institution_id, v_result.id, p_actor_account_id);
  end if;

  insert into public.audit_events (institution_id, actor_account_id, complaint_id, action)
  values (p_institution_id, case when not p_confidential then p_actor_account_id end, v_result.id, 'complaint_created');

  return v_result;
end;
$$;
revoke all on function public.create_complaint_foundation(uuid, uuid, uuid, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.create_complaint_foundation(uuid, uuid, uuid, text, text, boolean)
  to service_role;

create function public.transition_complaint_foundation(
  p_actor_account_id uuid, p_institution_id uuid, p_complaint_id uuid,
  p_next public.complaint_status, p_reason text, p_officer_account_id uuid default null
) returns public.complaints
language plpgsql security invoker set search_path = ''
as $$
declare
  v_complaint public.complaints;
  v_actor public.institution_accounts;
  v_required_permission text;
  v_previous public.complaint_status;
begin
  select a.* into v_actor from public.institution_accounts a
  join public.institutions i on i.id = a.institution_id
  where a.id = p_actor_account_id and a.institution_id = p_institution_id and a.active and i.active
  for share of a, i;
  if not found then raise exception 'Invalid actor' using errcode = '42501'; end if;

  select * into v_complaint from public.complaints
  where institution_id = p_institution_id and id = p_complaint_id for update;
  if not found then raise exception 'Invalid complaint scope' using errcode = '42501'; end if;
  v_previous := v_complaint.status;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Transition reason is required' using errcode = '22023';
  end if;
  if p_officer_account_id is not null and p_next is distinct from 'assigned' then
    raise exception 'Officer is only accepted when assigning' using errcode = '22023';
  end if;

  case
    when v_previous = 'pending' and p_next = 'in_review' then
      v_required_permission := 'review_complaints';
    when v_previous = 'in_review' and p_next = 'assigned' then
      v_required_permission := 'assign_complaints';
    when v_previous = 'resolved' and p_next in ('closed', 'in_progress') then
      v_required_permission := 'approve_closure';
    when (v_previous = 'assigned' and p_next = 'in_progress')
      or (v_previous = 'in_progress' and p_next = 'resolved') then
      if v_actor.role <> 'officer' or v_actor.id is distinct from v_complaint.officer_account_id then
        raise exception 'Only the assigned officer may update progress' using errcode = '42501';
      end if;
    else
      raise exception 'Invalid status transition' using errcode = '22023';
  end case;

  if v_required_permission is not null then
    if v_actor.role not in ('admin', 'first_admin') then
      raise exception 'Missing transition permission' using errcode = '42501';
    end if;
    perform 1 from public.institution_account_permissions
    where institution_id = p_institution_id and account_id = v_actor.id and permission_code = v_required_permission
    for share;
    if not found then raise exception 'Missing transition permission' using errcode = '42501'; end if;
  end if;

  if p_next = 'assigned' then
    perform 1 from public.institution_accounts
    where institution_id = p_institution_id and id = p_officer_account_id and active and role = 'officer'
    for share;
    if not found then raise exception 'Invalid officer assignment' using errcode = '42501'; end if;
  end if;

  update public.complaints
  set status = p_next, officer_account_id = coalesce(p_officer_account_id, officer_account_id)
  where institution_id = p_institution_id and id = p_complaint_id returning * into v_complaint;

  insert into public.audit_events (institution_id, actor_account_id, complaint_id, action, from_status, to_status, reason)
  values (p_institution_id, v_actor.id, p_complaint_id, 'complaint_status_changed', v_previous, p_next, btrim(p_reason));

  return v_complaint;
end;
$$;
revoke all on function public.transition_complaint_foundation(uuid, uuid, uuid, public.complaint_status, text, uuid)
  from public, anon, authenticated;
grant execute on function public.transition_complaint_foundation(uuid, uuid, uuid, public.complaint_status, text, uuid)
  to service_role;

commit;
