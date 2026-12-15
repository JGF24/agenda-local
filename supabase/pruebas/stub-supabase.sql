-- Lo mínimo de Supabase para probar las migraciones en un PostgreSQL normal:
-- los roles anon y authenticated, la tabla auth.users y auth.uid().
-- auth.uid() lee el usuario de «request.jwt.claim.sub», como hace Supabase.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;

create schema auth;
create table auth.users (
  instance_id uuid,
  id uuid primary key default gen_random_uuid(),
  aud text,
  role text,
  email text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  confirmation_token text,
  recovery_token text,
  email_change_token_new text,
  email_change text,
  email_change_token_current text,
  reauthentication_token text,
  raw_app_meta_data jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz,
  updated_at timestamptz
);
-- Con qué se puede entrar en cada cuenta (en Supabase, una fila por proveedor).
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  identity_data jsonb not null,
  provider text not null,
  last_sign_in_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;

-- Como en Supabase: las tablas nuevas de public nacen con todos los permisos
-- para anon y authenticated (las migraciones deben quitarlos si no los quieren).
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- Supabase instala las extensiones en el esquema «extensions» y lo deja en el search_path.
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated;
create extension if not exists pgcrypto with schema extensions;
