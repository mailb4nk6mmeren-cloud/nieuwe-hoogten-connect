-- Run after setup. Expected: both RLS enabled, zero anon privileges, authenticated member/lead policies as documented.
select relname,relrowsecurity from pg_class
where oid in ('public.nh_connect_members'::regclass,'public.nh_connect_contacts'::regclass);
select schemaname,tablename,policyname,roles,cmd from pg_policies
where schemaname='public' and tablename in ('nh_connect_members','nh_connect_contacts')
order by tablename,policyname;
select
 has_table_privilege('anon','public.nh_connect_contacts','SELECT') as anon_read,
 has_any_column_privilege('anon','public.nh_connect_contacts','INSERT') as anon_insert,
 has_table_privilege('anon','public.nh_connect_members','SELECT') as anon_member_read,
 has_column_privilege('authenticated','public.nh_connect_contacts','consent_text','UPDATE') as change_consent,
 has_column_privilege('authenticated','public.nh_connect_contacts','email_status','UPDATE') as change_mail_status;
-- Last five columns must all be false.
