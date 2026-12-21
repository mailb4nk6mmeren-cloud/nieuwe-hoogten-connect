import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';

test('Lokale Postgres RLS-test: anoniem en kiosk lezen niets; alleen admin mag beheren', async t=>{
 const db=new PGlite(); t.after(()=>db.close());
 const admin='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',kiosk='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 const lead='11111111-1111-4111-8111-111111111111';
 await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values ('${admin}'),('${kiosk}'),('${other}');`);
 await db.exec(await readFile(new URL('../database/setup.sql',import.meta.url),'utf8'));
 await db.exec(`insert into public.nh_connect_members(user_id,role) values ('${admin}','admin'),('${kiosk}','kiosk');`);
 async function asRole(role,user=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);await db.exec('set role '+role);}
 await asRole('anon');
 await assert.rejects(db.query('select * from public.nh_connect_contacts'));
 await assert.rejects(db.query("insert into public.nh_connect_contacts(first_name,wants_callback,phone) values ('Test',true,'0612345678')"));
 await asRole('authenticated',other);
 await assert.rejects(db.query("insert into public.nh_connect_contacts(first_name,wants_callback,phone) values ('Test',true,'0612345678')"));
 assert.equal((await db.query('select * from public.nh_connect_contacts')).rows.length,0);
 await asRole('authenticated',kiosk);
 assert.equal((await db.query('select role from public.nh_connect_members')).rows[0].role,'kiosk');
 await db.query("insert into public.nh_connect_contacts(id,first_name,email,phone,wants_program,wants_callback,wants_newsletter) values ($1,'Test','test@example.invalid','0612345678',true,true,true)",[lead]);
 assert.equal((await db.query('select * from public.nh_connect_contacts')).rows.length,0);
 assert.equal((await db.query("update public.nh_connect_contacts set note='Ongewenst' where id=$1",[lead])).affectedRows,0);
 assert.equal((await db.query('delete from public.nh_connect_contacts where id=$1',[lead])).affectedRows,0);
 await assert.rejects(db.query("insert into public.nh_connect_contacts(first_name,email,wants_callback,phone) values ('Test','test@example.invalid',true,'0612345678')"));
 await asRole('authenticated',admin);
 const rows=(await db.query('select * from public.nh_connect_contacts')).rows;
 assert.equal(rows.length,1);assert.equal(rows[0].id,lead);assert.equal(rows[0].status,'Nog bellen');assert.equal(rows[0].email_status,'pending');
 assert.equal(rows[0].created_by,kiosk);assert.equal(rows[0].consent_version,'2027-beurs-v1');
 await db.query("update public.nh_connect_contacts set note='Opvolgen',status='In gesprek',newsletter_revoked_at=now() where id=$1",[lead]);
 const changed=(await db.query('select note,newsletter_revoked_at from public.nh_connect_contacts')).rows[0];assert.equal(changed.note,'Opvolgen');assert.ok(changed.newsletter_revoked_at);
 await assert.rejects(db.query("update public.nh_connect_contacts set consent_text='{}'::jsonb where id=$1",[lead]));
 await assert.rejects(db.query("update public.nh_connect_contacts set email_status='sent' where id=$1",[lead]));
 const removed=await db.query('delete from public.nh_connect_contacts where id=$1',[lead]);assert.equal(removed.affectedRows,1);
});
