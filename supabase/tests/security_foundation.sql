begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(22);

insert into auth.users (id, email) values
('00000000-0000-0000-0000-000000000101','student-a@example.test'),
('00000000-0000-0000-0000-000000000102','student-b@example.test'),
('00000000-0000-0000-0000-000000000103','officer-a@example.test'),
('00000000-0000-0000-0000-000000000104','admin-a@example.test'),
('00000000-0000-0000-0000-000000000105','officer-b@example.test'),
('00000000-0000-0000-0000-000000000106','other-student@example.test');
insert into institutions (id, code, name) values
('00000000-0000-0000-0000-000000000001','ALPHA','Alpha School'),
('00000000-0000-0000-0000-000000000002','BETA','Beta School');

insert into institution_accounts (id, institution_id, auth_user_id, role, login_identifier) values
('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000101','student','mat001'),
('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000102','student','mat001'),
('00000000-0000-0000-0000-000000000103','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000103','officer','officer-a@example.test'),
('00000000-0000-0000-0000-000000000104','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000104','admin','admin-a@example.test'),
('00000000-0000-0000-0000-000000000105','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000105','officer','officer-b@example.test'),
('00000000-0000-0000-0000-000000000106','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000106','student','mat002');

insert into institution_account_permissions (institution_id, account_id, permission_code)
select '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000104', code
from institution_permissions where code in ('review_complaints','assign_complaints','approve_closure');

insert into complaint_categories (id, institution_id, name) values
('00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000001','Facilities'),
('00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000002','Facilities');

set local role service_role;
select ok((create_complaint_foundation('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000201','Alpha private','Example',true)).tracking_id ~ '^SR-ALPHA-[0-9]{4}-000001$', 'private case receives first tracking number');
select ok((create_complaint_foundation('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000201','Alpha case','Example',false)).tracking_id ~ '^SR-ALPHA-[0-9]{4}-000002$', 'tracking increments within tenant');
select ok((create_complaint_foundation('00000000-0000-0000-0000-000000000102','00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000202','Beta case','Example',false)).tracking_id ~ '^SR-BETA-[0-9]{4}-000001$', 'other tenant starts its own sequence');

select throws_ok($q$select create_complaint_foundation('00000000-0000-0000-0000-000000000101','00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000202','Wrong category','Example',false)$q$, '42501', 'Invalid complaint scope', 'RPC rejects cross-tenant category');
select throws_ok($q$select transition_complaint_foundation('00000000-0000-0000-0000-000000000104','00000000-0000-0000-0000-000000000001',(select id from complaints where title='Alpha case'),'closed','Invalid')$q$, '22023', 'Invalid status transition', 'RPC rejects status skip');
select is((transition_complaint_foundation('00000000-0000-0000-0000-000000000104','00000000-0000-0000-0000-000000000001',(select id from complaints where title='Alpha case'),'in_review','Review')).status::text, 'in_review');
select throws_ok($q$select transition_complaint_foundation('00000000-0000-0000-0000-000000000104','00000000-0000-0000-0000-000000000001',(select id from complaints where title='Alpha case'),'assigned','Wrong officer','00000000-0000-0000-0000-000000000105')$q$, '42501', 'Invalid officer assignment', 'assignment stays inside tenant');
select is((transition_complaint_foundation('00000000-0000-0000-0000-000000000104','00000000-0000-0000-0000-000000000001',(select id from complaints where title='Alpha case'),'assigned','Assign','00000000-0000-0000-0000-000000000103')).status::text, 'assigned');
select is((select count(*) from audit_events where action='complaint_status_changed'), 2::bigint, 'transitions audited');
select is((select actor_account_id from audit_events where complaint_id=(select id from complaints where confidential)), null::uuid, 'confidential author omitted from audit');

reset role;
insert into storage.objects (bucket_id, name) values ('complaint-evidence','synthetic-test');
-- A broad permissive policy must not override the bucket-specific restriction.
create policy w3_test_broad_read on storage.objects for select to authenticated using (true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000101","aal":"aal1"}';
select is((select array_agg(title order by title) from complaints), array['Alpha case','Alpha private'], 'student sees own cases only');
select is((select count(*) from complaints where tracking_id like 'SR-BETA-%'), 0::bigint, 'tracking lookup cannot disclose another institution');
select throws_ok($q$update institution_accounts set role='admin'$q$, '42501', 'permission denied for table institution_accounts', 'student cannot self-escalate');
select throws_ok($q$insert into complaints (title) values ('Forged')$q$, '42501', 'permission denied for table complaints', 'student cannot forge complaint ownership');
select throws_ok($q$delete from complaints$q$, '42501', 'permission denied for table complaints', 'student cannot delete complaints');
select throws_ok($q$select create_complaint_foundation(null,null,null,null,null,false)$q$, '42501', 'permission denied for function create_complaint_foundation', 'RPC is server-only');
select is((select count(*) from storage.objects where bucket_id='complaint-evidence'), 0::bigint, 'private bucket blocks direct read even with permissive policy');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000106","aal":"aal1"}';
select is((select count(*) from complaints), 0::bigint, 'another student at the same institution sees no complaint');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000103","aal":"aal1"}';
select is((select array_agg(title) from complaints), array['Alpha case'], 'officer only sees assigned cases');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000104","aal":"aal1"}';
select is((select count(*) from complaints), 0::bigint, 'admin must complete MFA');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000104","aal":"aal2"}';
select is((select count(*) from complaints), 2::bigint, 'admin sees own institution after MFA');
select is((select count(*) from confidential_complaint_identities), 0::bigint, 'admin cannot read confidential identity directly');

reset role;
select * from finish();
rollback;
