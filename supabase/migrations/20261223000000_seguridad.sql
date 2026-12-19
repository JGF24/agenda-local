-- Agenda Local · Arreglos de la auditoría de seguridad (19/12/2026)
--
--   1. Añadir a alguien al equipo ya no le mete en el negocio sin preguntarle:
--      se le invita por su email y entra cuando acepta. Antes, cualquiera que
--      creara un negocio podía saber si un email tenía cuenta y leer el nombre
--      y el teléfono de esa persona.
--   2. Las cuentas de demostración no pueden cambiar su contraseña ni su email
--      (su clave es pública; si alguien la cambiaba, la demo dejaba de funcionar).
--   3. Una web nueva no se publica hasta que la aprueba Agenda Local, para que
--      nadie use el dominio para páginas falsas.

-- ---------------------------------------------------------------------------
-- 1. Invitaciones al equipo
-- ---------------------------------------------------------------------------

create table public.invitaciones (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  -- El email tal como lo escribió el dueño, en minúsculas. Puede que nadie
  -- tenga cuenta con él: así la invitación no dice si existe o no.
  email text not null check (char_length(email) between 3 and 120 and email = lower(email)),
  creada timestamptz not null default now(),
  unique (negocio_id, email)
);

create index invitaciones_email on public.invitaciones (email);

alter table public.invitaciones enable row level security;

-- El email de la cuenta con la que se ha entrado, solo si está confirmado.
-- Se lee de auth.users y no de perfiles: perfiles guarda el email con el que se
-- registró, aunque no lo confirmara o lo cambiara después.
create function public.mi_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email) from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

revoke all on function public.mi_email() from public, anon;
grant execute on function public.mi_email() to authenticated;

create policy "El dueño ve sus invitaciones y cada uno las que le han hecho"
  on public.invitaciones for select
  to authenticated
  using (public.es_duenio(negocio_id) or email = public.mi_email());

-- El dueño la retira; el invitado la rechaza.
create policy "El dueño retira sus invitaciones y cada uno rechaza las suyas"
  on public.invitaciones for delete
  to authenticated
  using (public.es_duenio(negocio_id) or email = public.mi_email());

-- Se crean con anadir_empleado y se aceptan con aceptar_invitacion.
revoke all on public.invitaciones from public, anon, authenticated;
grant select, delete on public.invitaciones to authenticated;

create trigger bloquear_cuentas_demo
  before insert or update or delete on public.invitaciones
  for each row execute function public.bloquear_cuentas_demo();

-- Invita a alguien al equipo por su email. Devuelve:
--   invitado (se ha guardado la invitación, haya o no cuenta con ese email),
--   ok (era del equipo y estaba dado de baja: se le vuelve a dar de alta),
--   ya_es (ya es del equipo), tu_mismo, sin_permiso, demasiadas.
create or replace function public.anadir_empleado(p_negocio uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_email text := lower(trim(p_email));
  v_perfil uuid;
  v_rol public.rol_negocio;
  v_activo boolean;
begin
  if v_usuario is null or not public.es_duenio(p_negocio) then
    return 'sin_permiso';
  end if;
  if v_email = public.mi_email() then
    return 'tu_mismo';
  end if;

  -- Solo se mira quién es si ya pertenece al equipo, cosa que el dueño ya ve.
  select m.rol, m.activo into v_rol, v_activo
    from public.miembros m
    join public.perfiles p on p.id = m.usuario_id
   where m.negocio_id = p_negocio and lower(p.email) = v_email and m.rol in ('duenio', 'empleado');
  if found then
    if v_activo then
      return 'ya_es';
    end if;
    update public.miembros m set activo = true
      from public.perfiles p
     where p.id = m.usuario_id and m.negocio_id = p_negocio and lower(p.email) = v_email;
    return 'ok';
  end if;

  if (select count(*) from public.invitaciones i where i.negocio_id = p_negocio) >= 50 then
    return 'demasiadas';
  end if;
  insert into public.invitaciones (negocio_id, email)
  values (p_negocio, v_email)
  on conflict (negocio_id, email) do update set creada = now();
  return 'invitado';
end;
$$;

-- Las invitaciones que tiene pendientes quien ha entrado, con el nombre del
-- negocio (que puede no estar publicado y no verse de otra forma).
create function public.mis_invitaciones()
returns table (id bigint, negocio text, creada timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, n.nombre, i.creada
    from public.invitaciones i
    join public.negocios n on n.id = i.negocio_id
   where i.email = public.mi_email()
   order by i.creada;
$$;

revoke all on function public.mis_invitaciones() from public, anon;
grant execute on function public.mis_invitaciones() to authenticated;

-- Quien ha entrado no puede cambiar su propio papel (ver proteger_miembro),
-- salvo al aceptar una invitación: aceptar_invitacion lo marca para esa
-- transacción. Nadie puede marcarlo desde fuera: la API no deja ejecutar SET.
create or replace function public.proteger_miembro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.miembros := coalesce(old, new);
begin
  if (select auth.uid()) is null or current_setting('agenda.aceptando', true) = 'si' then
    return coalesce(new, old);
  end if;
  if v_fila.usuario_id = (select auth.uid()) then
    raise exception 'No puedes cambiar tu propio papel en el negocio';
  end if;
  if tg_op = 'UPDATE' and (new.negocio_id is distinct from old.negocio_id or new.usuario_id is distinct from old.usuario_id) then
    raise exception 'No se puede mover a un miembro de negocio';
  end if;
  -- Una clienta solo entra en el equipo aceptando una invitación.
  if tg_op = 'UPDATE' and old.rol = 'cliente' and new.rol <> 'cliente' then
    raise exception 'Para que un cliente entre en el equipo, invítale por su email';
  end if;
  return coalesce(new, old);
end;
$$;

-- Acepta una invitación: quien ha entrado pasa a ser del equipo de ese negocio
-- (si era clienta, deja de serlo). Devuelve 'ok', 'no_existe' o 'demo'.
create function public.aceptar_invitacion(p_invitacion bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_negocio uuid;
begin
  if v_usuario is null then
    return 'no_existe';
  end if;
  if exists (select 1 from public.perfiles where id = v_usuario and demo) then
    return 'demo';
  end if;
  delete from public.invitaciones i
   where i.id = p_invitacion and i.email = public.mi_email()
  returning i.negocio_id into v_negocio;
  if v_negocio is null then
    return 'no_existe';
  end if;

  perform set_config('agenda.aceptando', 'si', true);
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (v_negocio, v_usuario, 'empleado')
  on conflict (negocio_id, usuario_id) do update
    set rol = case when public.miembros.rol = 'duenio' then 'duenio'::public.rol_negocio else 'empleado'::public.rol_negocio end,
        activo = true;
  perform set_config('agenda.aceptando', '', true);
  return 'ok';
end;
$$;

revoke all on function public.aceptar_invitacion(bigint) from public, anon;
grant execute on function public.aceptar_invitacion(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Las cuentas de demostración no cambian su contraseña ni su email
--
-- Supabase Auth deja a cualquier usuario cambiar su contraseña con su sesión.
-- La clave de la demo es pública, así que cualquiera podía cambiarla y dejar
-- sin demo a todo el mundo. Este trigger deja esos campos como estaban; el
-- resto (última entrada, etc.) Supabase lo sigue actualizando.
-- Va por id y no por perfiles.demo porque lo ejecuta el usuario interno de
-- Supabase Auth, que no lee las tablas de public.
-- ---------------------------------------------------------------------------
create function public.fijar_cuentas_demo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.id in ('de000000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-000000000002') then
    new.encrypted_password := old.encrypted_password;
    new.email := old.email;
    new.email_change := old.email_change;
    new.email_change_token_new := old.email_change_token_new;
    new.email_change_token_current := old.email_change_token_current;
    new.recovery_token := old.recovery_token;
  end if;
  return new;
end;
$$;

revoke all on function public.fijar_cuentas_demo() from public, anon, authenticated;

-- Ojo: también frena los cambios hechos desde el panel de Supabase. Para cambiar
-- la clave de la demo: alter table auth.users disable trigger fijar_cuentas_demo,
-- cambiarla y volver a activarlo.
create trigger fijar_cuentas_demo
  before update on auth.users
  for each row execute function public.fijar_cuentas_demo();

-- ---------------------------------------------------------------------------
-- 3. Publicar una web necesita la aprobación de Agenda Local
--
-- El dueño marca «Web publicada» como siempre. Si su negocio aún no está
-- aprobado, se queda sin publicar y con la petición apuntada; al aprobarlo
-- (desde Supabase: update negocios set aprobado = true, publicado = true ...)
-- ya puede publicar y despublicar cuando quiera. El dueño no puede cambiar
-- aprobado; pide_publicar solo lo puede quitar (retirar la petición).
-- La aprobación revisa la primera publicación; lo que cambie el dueño después
-- (nombre, textos) no se vuelve a revisar.
-- ---------------------------------------------------------------------------
alter table public.negocios
  add column aprobado boolean not null default false,
  add column pide_publicar boolean not null default false;

-- Los que ya están publicados (la demo) siguen como estaban.
update public.negocios set aprobado = true where demo or publicado;

create function public.publicar_con_aprobacion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Sin usuario (panel de Supabase, tareas, clave de servicio) no se frena nada.
  if (select auth.uid()) is not null then
    if new.publicado and not old.publicado and not new.aprobado then
      new.publicado := false;
      new.pide_publicar := true;
    elsif new.pide_publicar and not old.pide_publicar then
      new.pide_publicar := false; -- la petición solo la apunta este trigger
    end if;
  end if;
  if new.publicado then
    new.pide_publicar := false;
  end if;
  return new;
end;
$$;

grant update (pide_publicar) on public.negocios to authenticated;

revoke all on function public.publicar_con_aprobacion() from public, anon, authenticated;

create trigger publicar_con_aprobacion
  before update on public.negocios
  for each row execute function public.publicar_con_aprobacion();
