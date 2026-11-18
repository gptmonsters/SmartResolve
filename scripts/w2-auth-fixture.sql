-- Disposable W2 fixtures. Applied only to the Supabase stack in CI.
create table public.w2_accounts (
  user_id uuid primary key references auth.users(id),
  institution_code text not null,
  requires_mfa boolean not null default false
);

create table public.w2_institution_records (
  institution_code text primary key
);

alter table public.w2_accounts enable row level security;
alter table public.w2_institution_records enable row level security;

revoke all on public.w2_accounts, public.w2_institution_records from anon, authenticated;
grant select on public.w2_accounts, public.w2_institution_records to authenticated;
grant insert, select on public.w2_accounts, public.w2_institution_records to service_role;

create policy read_own_account on public.w2_accounts
  for select to authenticated using (user_id = (select auth.uid()));

create policy read_own_institution on public.w2_institution_records
  for select to authenticated using (
    exists (
      select 1 from public.w2_accounts as account
      where account.user_id = (select auth.uid())
        and account.institution_code = w2_institution_records.institution_code
        and (not account.requires_mfa or (select auth.jwt() ->> 'aal') = 'aal2')
    )
  );
