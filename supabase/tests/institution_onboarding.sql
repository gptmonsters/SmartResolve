begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(20);

insert into auth.users(id,email,email_confirmed_at) values
('10000000-0000-0000-0000-000000000001','applicant@example.test',now()),
('10000000-0000-0000-0000-000000000002','reviewer@example.test',now()),
('10000000-0000-0000-0000-000000000003','unverified@example.test',null);
insert into platform_reviewers(auth_user_id) values ('10000000-0000-0000-0000-000000000002');
insert into storage.objects(bucket_id,name) values ('institution-evidence','10000000-0000-0000-0000-000000000001/proof.pdf');

set local role service_role;
select throws_ok($q$select submit_institution_application('10000000-0000-0000-0000-000000000003','Alpha School','secondary','Katsina','missing.pdf')$q$, '42501','Verified email required','unverified address cannot submit');
select throws_ok($q$select submit_institution_application('10000000-0000-0000-0000-000000000001','Alpha School','secondary','Katsina','missing.pdf')$q$, '22023','Evidence required','evidence is required');
select ok(submit_institution_application('10000000-0000-0000-0000-000000000001','Alpha School','secondary','Katsina','10000000-0000-0000-0000-000000000001/proof.pdf') is not null, 'verified applicant can submit');
select throws_ok($q$select review_institution_application('10000000-0000-0000-0000-000000000001',(select id from institution_applications),true,'Approved','ALPHA')$q$,'42501','Reviewer required','applicant cannot approve');
select ok(review_institution_application('10000000-0000-0000-0000-000000000002',(select id from institution_applications),true,'Authority checked','ALPHA') is not null,'platform reviewer approves and issues code');
select matches((select code from institutions where name='Alpha School'), '^AS[0-9A-F]{6}'institution waits for activation');
select throws_ok($q$select activate_first_institution_admin('10000000-0000-0000-0000-000000000003',(select id from institution_applications))$q$,'42501','Invalid application scope','activation bound to verified applicant');
select ok(activate_first_institution_admin('10000000-0000-0000-0000-000000000001',(select id from institution_applications)) is not null,'applicant activates first admin');
select throws_ok($q$select activate_first_institution_admin('10000000-0000-0000-0000-000000000001',(select id from institution_applications))$q$,'22023','Activation unavailable','activation cannot be reused');
select is((select active from institutions where name='Alpha School'),true,'activation enables institution');

select throws_ok($q$select set_institution_suspension('10000000-0000-0000-0000-000000000001',(select id from institutions),true,'Invalid')$q$,'42501','Reviewer required','applicant cannot suspend');
select ok(set_institution_suspension('10000000-0000-0000-0000-000000000002',(select id from institutions),true,'Security review') is not null,'reviewer suspends an active institution');
select is((select active from institutions),false,'suspension closes application data access');
select ok(submit_institution_appeal('10000000-0000-0000-0000-000000000001',(select id from institutions),'Remediation complete') is not null,'First Admin can appeal');
select ok(set_institution_suspension('10000000-0000-0000-0000-000000000002',(select id from institutions),false,'Remediation verified') is not null,'reviewer reactivates the institution');
select is((select count(*) from institution_status_events),2::bigint,'status changes are audited');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","aal":"aal1"}';
select is((select count(*) from institution_applications),1::bigint,'applicant sees their status');
select is((select count(*) from institutions),0::bigint,'admin cannot enter institution before MFA');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","aal":"aal1"}';
select is((select count(*) from institution_applications),0::bigint,'other user cannot see applicant details');
reset role;
select * from finish();
rollback;
, 'school code uses name and random suffix, ignoring caller input');
select is((select active from institutions where name='Alpha School'),false,'institution waits for activation');
select throws_ok($q$select activate_first_institution_admin('10000000-0000-0000-0000-000000000003',(select id from institution_applications))$q$,'42501','Invalid application scope','activation bound to verified applicant');
select ok(activate_first_institution_admin('10000000-0000-0000-0000-000000000001',(select id from institution_applications)) is not null,'applicant activates first admin');
select throws_ok($q$select activate_first_institution_admin('10000000-0000-0000-0000-000000000001',(select id from institution_applications))$q$,'22023','Activation unavailable','activation cannot be reused');
select is((select active from institutions where code='ALPHA'),true,'activation enables institution');

select throws_ok($q$select set_institution_suspension('10000000-0000-0000-0000-000000000001',(select id from institutions),true,'Invalid')$q$,'42501','Reviewer required','applicant cannot suspend');
select ok(set_institution_suspension('10000000-0000-0000-0000-000000000002',(select id from institutions),true,'Security review') is not null,'reviewer suspends an active institution');
select is((select active from institutions),false,'suspension closes application data access');
select ok(submit_institution_appeal('10000000-0000-0000-0000-000000000001',(select id from institutions),'Remediation complete') is not null,'First Admin can appeal');
select ok(set_institution_suspension('10000000-0000-0000-0000-000000000002',(select id from institutions),false,'Remediation verified') is not null,'reviewer reactivates the institution');
select is((select count(*) from institution_status_events),2::bigint,'status changes are audited');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","aal":"aal1"}';
select is((select count(*) from institution_applications),1::bigint,'applicant sees their status');
select is((select count(*) from institutions),0::bigint,'admin cannot enter institution before MFA');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","aal":"aal1"}';
select is((select count(*) from institution_applications),0::bigint,'other user cannot see applicant details');
reset role;
select * from finish();
rollback;
