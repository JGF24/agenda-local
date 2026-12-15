-- Lo mínimo de Supabase para probar las migraciones en un PostgreSQL normal:
-- los roles anon y authenticated, la tabla auth.users y auth.uid().
-- auth.uid() lee el usuario de «request.jwt.claim.sub», como hace Supabase.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}'::jsonb
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Como en Supabase: las tablas nuevas de public nacen con todos los permisos
-- para anon y authenticated (las migraciones deben quitarlos si no los quieren).
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- Supabase instala las extensiones en el esquema «extensions» y lo deja en el search_path.
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated;
