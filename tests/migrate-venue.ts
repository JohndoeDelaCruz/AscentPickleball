import { readdir, readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";

export async function migrateVenue(db: PGlite) {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    create schema extensions;
    set search_path = public, extensions;
    grant usage on schema public, auth, storage to anon, authenticated;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;$$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    grant select, insert, update on storage.objects to anon, authenticated;
    alter default privileges grant execute on functions to anon, authenticated;
    alter default privileges grant all on tables to anon, authenticated;
  `);
  for (const migration of (await readdir("supabase/migrations")).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
  }
}
