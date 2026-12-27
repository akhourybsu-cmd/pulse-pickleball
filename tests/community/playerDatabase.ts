import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";

export const migration = (file: string) =>
  readFileSync(new URL(`../../supabase/migrations/${file}`, import.meta.url), "utf8");

export async function installPlayerGroups(db: PGlite) {
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE SCHEMA private;
    REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
    GRANT USAGE ON SCHEMA auth TO authenticated, anon;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    CREATE FUNCTION pulse_has_required_mfa() RETURNS boolean LANGUAGE sql STABLE AS $$
      SELECT current_setting('test.mfa', true) IS DISTINCT FROM 'unverified'
    $$;
    CREATE TABLE courts (id uuid PRIMARY KEY);
    CREATE TABLE venues (id uuid PRIMARY KEY, owner_id uuid);
    CREATE TABLE venue_staff (
      venue_id uuid REFERENCES venues(id), user_id uuid REFERENCES auth.users(id), role text,
      invited_by uuid, accepted_at timestamptz, is_active boolean, status text,
      PRIMARY KEY (venue_id, user_id)
    );
    CREATE PUBLICATION supabase_realtime;
  `);
  await db.exec(migration("20251228132633_d69499aa-db57-426f-ae22-ada2517268b1.sql"));
  await db.exec(migration("20260103012125_30acc405-80ff-4759-9cec-868686023255.sql"));
  await db.exec(migration("20260630000000_group_members_role_escalation_guard.sql"));
  const auditSql = migration("20260630135000_8706a84e-9408-46d7-87ec-8f7a79d88ab1.sql");
  await db.exec(auditSql.slice(auditSql.indexOf("CREATE TABLE IF NOT EXISTS public.group_audit_log")));
  const transferSql = migration("20260906100000_venue_ownership_and_premium_chat.sql");
  await db.exec(transferSql.slice(
    transferSql.indexOf("CREATE OR REPLACE FUNCTION public.transfer_group_ownership"),
    transferSql.indexOf("-- Chat read state is independent"),
  ));
  await db.exec(`
    GRANT SELECT ON groups, group_members TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON groups, group_members TO authenticated;
  `);
}
