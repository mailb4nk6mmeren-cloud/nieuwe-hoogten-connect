-- Nieuwe Hoogten Connect. Installeer uitsluitend in het door de eigenaar gekozen project.
-- Deze SQL maakt nieuwe tabellen aan; geen bestaande tabellen of projectbrede instellingen worden gewijzigd.
begin;
create schema nh_connect_private;
revoke all on schema nh_connect_private from public, anon, authenticated;

create table public.nh_connect_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','kiosk')),
  created_at timestamptz not null default now()
);
alter table public.nh_connect_members enable row level security;
revoke all on public.nh_connect_members from public, anon, authenticated;
grant select on public.nh_connect_members to authenticated;
create policy nh_member_self on public.nh_connect_members
  for select to authenticated using (user_id = (select auth.uid()));

create table public.nh_connect_contacts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  first_name text not null check (char_length(btrim(first_name)) between 1 and 60),
  email text check (email is null or (email = btrim(email) and char_length(email) between 5 and 120 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  email_key text generated always as (lower(email)) stored,
  phone text check (phone is null or (phone = btrim(phone) and char_length(phone) between 6 and 30 and phone ~ '^\+?[0-9 ()-]+$' and char_length(regexp_replace(phone,'[^0-9]','','g')) between 6 and 16)),
  wants_program boolean not null default false,
  wants_callback boolean not null default false,
  wants_newsletter boolean not null default false,
  period text check (period is null or period in ('April 2027','Later in 2027','2028 of later','Ik oriënteer me nog')),
  callback_time text check (callback_time is null or callback_time in ('Overdag','Avond','Weekend')),
  source text not null default 'Vakantiebeurs 2027',
  consent_version text not null default '2027-beurs-v1',
  consent_text jsonb not null default '{
    "program":"Ontvang het reisprogramma — Route en praktische informatie, rechtstreeks in je inbox.",
    "callback":"Vrijblijvend gebeld worden — Samen bespreken we of de reis bij jou past.",
    "newsletter":"Nieuwsbrief van Nieuwe Hoogten — Maximaal twee keer per jaar: nieuwe reizen, wandeltips en verhalen uit Schotland."
  }'::jsonb,
  status text not null default 'Nieuw' check (status in ('Nieuw','Nog bellen','In gesprek','Info gestuurd','Geboekt','Afgerond')),
  note text not null default '' check (char_length(note)<=1000),
  followup_on date,
  program_revoked_at timestamptz,
  newsletter_revoked_at timestamptz,
  callback_revoked_at timestamptz,
  email_status text not null default 'not_requested' check (email_status in ('not_requested','pending','sent','failed')),
  email_sent_at timestamptz,
  constraint nh_any_purpose check (wants_program or wants_callback or wants_newsletter),
  constraint nh_email_purpose check ((wants_program or wants_newsletter) = (email is not null)),
  constraint nh_phone_purpose check (wants_callback = (phone is not null)),
  constraint nh_period_purpose check (period is null or wants_program or wants_callback),
  constraint nh_callback_time_purpose check (callback_time is null or wants_callback),
  constraint nh_revocation_program check (program_revoked_at is null or wants_program),
  constraint nh_revocation_newsletter check (newsletter_revoked_at is null or wants_newsletter),
  constraint nh_revocation_callback check (callback_revoked_at is null or wants_callback)
);
create index nh_connect_contacts_created_idx on public.nh_connect_contacts(created_at desc);
create index nh_connect_email_key_idx on public.nh_connect_contacts(email_key) where email_key is not null;
create index nh_connect_followup_idx on public.nh_connect_contacts(followup_on) where followup_on is not null;
create index nh_connect_email_pending_idx on public.nh_connect_contacts(created_at) where email_status='pending';

-- Server sets the initial workflow and e-mail queue status; clients cannot write these fields on insert.
create function nh_connect_private.initialize_contact() returns trigger
  language plpgsql security invoker set search_path = ''
as $$
begin
  new.status := case when new.wants_callback then 'Nog bellen' else 'Nieuw' end;
  new.email_status := case when new.email is not null then 'pending' else 'not_requested' end;
  return new;
end;
$$;
revoke all on function nh_connect_private.initialize_contact() from public, anon, authenticated;
create trigger nh_connect_initial_values
  before insert on public.nh_connect_contacts
  for each row execute function nh_connect_private.initialize_contact();

alter table public.nh_connect_contacts enable row level security;
revoke all on public.nh_connect_contacts from public, anon, authenticated;
-- Shared authenticated role receives only needed privileges; RLS decides which members get them.
grant insert(id,first_name,email,phone,wants_program,wants_callback,wants_newsletter,period,callback_time)
  on public.nh_connect_contacts to authenticated;
grant select, delete on public.nh_connect_contacts to authenticated;
grant update(status,note,followup_on,program_revoked_at,newsletter_revoked_at,callback_revoked_at)
  on public.nh_connect_contacts to authenticated;

create policy nh_contact_insert on public.nh_connect_contacts
  for insert to authenticated with check (
    created_by = (select auth.uid())
    and exists (select 1 from public.nh_connect_members m where m.user_id=(select auth.uid()) and m.role in ('admin','kiosk'))
  );
create policy nh_contact_admin_read on public.nh_connect_contacts
  for select to authenticated using (
    exists (select 1 from public.nh_connect_members m where m.user_id=(select auth.uid()) and m.role='admin')
  );
create policy nh_contact_admin_update on public.nh_connect_contacts
  for update to authenticated using (
    exists (select 1 from public.nh_connect_members m where m.user_id=(select auth.uid()) and m.role='admin')
  ) with check (
    exists (select 1 from public.nh_connect_members m where m.user_id=(select auth.uid()) and m.role='admin')
  );
create policy nh_contact_admin_delete on public.nh_connect_contacts
  for delete to authenticated using (
    exists (select 1 from public.nh_connect_members m where m.user_id=(select auth.uid()) and m.role='admin')
  );
-- A future trusted mail worker can use service_role server-side only; this client never uses it.
grant select on public.nh_connect_contacts to service_role;
grant update(email_status,email_sent_at) on public.nh_connect_contacts to service_role;
commit;
