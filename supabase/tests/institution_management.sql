begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(15);
insert into auth.users(id,email,email_confirmed_at) values
('50000000-0000-0000-0000-000000000001','manager-a@example.test',now()),
('50000000-0000-0000-0000-000000000002','manager-b@example.test',now()),
('50000000-0000-0000-0000-000000000003','student@example.test',now()),
('50000000-0000-0000-0000-000000000004','staff@example.test',now());
insert into institutions(id,code,name) values
('50000000-0000-0000-0000-000000000101','FIVEA','W5 Alpha'),
('50000000-0000-0000-0000-000000000102','FIVEB','W5 Beta');
insert into institution_accounts(id,institution_id,auth_user_id,role,login_identifier) values
('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000101','50000000-0000-0000-0000-000000000001','first_admin','manager-a@example.test'),
('50000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000102','50000000-0000-0000-0000-000000000002','admin','manager-b@example.test');
insert into institution_account_permissions(institution_id,account_id,permission_code)
  select institution_id,id,'manage_accounts' from institution_accounts where auth_user_id in
  ('50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002');

set local role service_role;
select ok(create_institution_unit('50000000-0000-0000-0000-000000000001',null,'Computing','department') is not null,'manager creates a department');
select throws_ok($$select create_institution_unit('50000000-0000-0000-0000-000000000002',(select id from organization_units where name='Computing'),'Class A','class')$$,'22023','Invalid parent unit','cannot attach to another institution');
select ok(create_institution_category('50000000-0000-0000-0000-000000000001','Library') is not null,'manager creates a category');
select throws_ok($$select provision_institution_enrollments('50000000-0000-0000-0000-000000000002','[{"role":"admin"}]')$$,'42501','Cannot provision requested role','delegated admin cannot create another admin');
select is(provision_institution_enrollments('50000000-0000-0000-0000-000000000001','[{"full_name":"Fixture Student","email":"student@example.test","matric":"MAT001","role":"student"},{"full_name":"Fixture Admin","email":"staff@example.test","role":"admin"}]'),2,'First Admin provisions students and staff');
select throws_ok($$select provision_institution_enrollments('50000000-0000-0000-0000-000000000001','[{"full_name":"Other Student","email":"other@example.test","matric":"mat001","role":"student"}]')$$,'23505',null,'normalized duplicate matric rejected');
select throws_ok($$select activate_institution_enrollment('50000000-0000-0000-0000-000000000003','FIVEB','mat001',false)$$,'42501','Enrollment unavailable','wrong institution cannot activate');
select throws_ok($$select activate_institution_enrollment('50000000-0000-0000-0000-000000000003','FIVEA','mat999',false)$$,'42501','Enrollment unavailable','wrong matric cannot activate');
select ok(activate_institution_enrollment('50000000-0000-0000-0000-000000000003','FIVEA','MAT001',false) is not null,'verified email activates student');
select is(activate_institution_enrollment('50000000-0000-0000-0000-000000000003','FIVEA','mat001',false),(select id from institution_accounts where auth_user_id='50000000-0000-0000-0000-000000000003'),'repeat activation returns the existing identity');
select throws_ok($$select activate_institution_enrollment('50000000-0000-0000-0000-000000000004','FIVEA',null,false)$$,'42501','Enrollment unavailable','admin activation requires MFA');
select ok(activate_institution_enrollment('50000000-0000-0000-0000-000000000004','FIVEA',null,true) is not null,'verified admin activation');
select throws_ok($$select set_institution_account_permission('50000000-0000-0000-0000-000000000002',(select id from institution_accounts where auth_user_id='50000000-0000-0000-0000-000000000004'),'manage_accounts',true)$$,'42501','Permission change unavailable','delegated admin cannot grant permissions');
select lives_ok($$select set_institution_account_permission('50000000-0000-0000-0000-000000000001',(select id from institution_accounts where auth_user_id='50000000-0000-0000-0000-000000000004'),'manage_accounts',true)$$,'First Admin can delegate a scoped permission');

set local role authenticated;
select throws_ok($$select * from institution_enrollments$$,'42501','permission denied for table institution_enrollments','browser cannot read private enrollment records');
reset role;
select * from finish();
rollback;
