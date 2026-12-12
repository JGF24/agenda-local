-- Agenda Local · Base multi-negocio: perfiles, negocios, equipo, catálogo y horario
--
-- Una sola base de datos para muchos negocios. Cada fila de negocio cuelga de
-- un negocio_id y las reglas de seguridad por filas (RLS) deciden quién la ve:
--   · el público ve lo de los negocios publicados (su web),
--   · cada miembro ve lo de sus negocios,
--   · solo el dueño cambia el catálogo, el horario y el equipo.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
create type public.sector as enum ('peluqueria', 'fisioterapia', 'restaurante', 'gimnasio', 'otro');

-- Papel de una persona dentro de un negocio. La misma persona puede ser dueña
-- de uno y clienta de otro.
create type public.rol_negocio as enum ('duenio', 'empleado', 'cliente');

-- Cómo se reserva un servicio:
--   cita  → una persona con un profesional (peluquería, fisio)
--   clase → plazas en una sesión con aforo (gimnasio)
--   mesa  → comensales en una franja (restaurante)
create type public.tipo_reserva as enum ('cita', 'clase', 'mesa');

create type public.tipo_recurso as enum ('profesional', 'sala', 'mesa');

-- ---------------------------------------------------------------------------
-- Perfiles: una fila por cada usuario registrado (auth.users)
-- ---------------------------------------------------------------------------
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null default '' check (char_length(nombre) <= 80),
  email text not null default '',
  telefono text not null default '' check (char_length(telefono) <= 20),
  -- Cuenta de demostración: entra sin contraseña y no puede cambiar sus datos.
  demo boolean not null default false,
  creado timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Negocios
-- ---------------------------------------------------------------------------
create table public.negocios (
  id uuid primary key default gen_random_uuid(),
  -- Parte de la dirección de su web: /n/lua-estudio
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  nombre text not null check (char_length(nombre) between 2 and 80),
  sector public.sector not null default 'otro',
  ciudad text not null default '' check (char_length(ciudad) <= 60),
  direccion text not null default '' check (char_length(direccion) <= 160),
  telefono text not null default '' check (char_length(telefono) <= 20),
  email text not null default '' check (char_length(email) <= 120),
  -- Para buscadores (meta description) y la tarjeta del directorio.
  descripcion text not null default '' check (char_length(descripcion) <= 300),
  zona_horaria text not null default 'Europe/Madrid',
  -- Colores y tipografía de su web: { primario, acento, fondo, superficie, texto, suave, borde, textoSobrePrimario, fuenteTitulos }
  tema jsonb not null default '{}'::jsonb check (jsonb_typeof(tema) = 'object'),
  -- Textos de su web: { hero, sobre, opiniones, faq, reserva }. Ver src/lib/tipos.ts.
  contenido jsonb not null default '{}'::jsonb check (jsonb_typeof(contenido) = 'object'),
  -- Solo los publicados tienen web pública.
  publicado boolean not null default false,
  -- Negocio de la demostración: datos inventados que se reinician.
  demo boolean not null default false,
  creado timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Miembros: quién pertenece a cada negocio y con qué papel
-- ---------------------------------------------------------------------------
create table public.miembros (
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  rol public.rol_negocio not null default 'cliente',
  activo boolean not null default true,
  creado timestamptz not null default now(),
  primary key (negocio_id, usuario_id)
);

create index miembros_usuario_idx on public.miembros (usuario_id);

-- ---------------------------------------------------------------------------
-- Recursos: lo que se reserva junto al servicio (un profesional, una sala, una mesa)
-- ---------------------------------------------------------------------------
create table public.recursos (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  tipo public.tipo_recurso not null default 'profesional',
  nombre text not null check (char_length(nombre) between 1 and 80),
  -- Lo que se enseña debajo del nombre: «Color y balayage», «Terraza»...
  descripcion text not null default '' check (char_length(descripcion) <= 160),
  -- Personas a la vez: 1 para un profesional, los comensales para una mesa.
  capacidad smallint not null default 1 check (capacidad between 1 and 100),
  -- Si el profesional tiene cuenta en la plataforma (para ver su agenda).
  perfil_id uuid references public.perfiles (id) on delete set null,
  orden smallint not null default 0,
  activo boolean not null default true
);

create index recursos_negocio_idx on public.recursos (negocio_id);

-- ---------------------------------------------------------------------------
-- Servicios: el catálogo (y la carta, en un restaurante)
-- ---------------------------------------------------------------------------
create table public.servicios (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  -- Pestaña en la que sale: «Corte», «Color», «Entrantes»...
  categoria text not null default '' check (char_length(categoria) <= 60),
  nombre text not null check (char_length(nombre) between 1 and 80),
  descripcion text not null default '' check (char_length(descripcion) <= 300),
  -- Precio para cobrar. Null si no tiene uno fijo.
  precio numeric(8, 2) check (precio >= 0),
  -- Cómo se enseña el precio: «desde 75 €», «60 €/mes». Vacío = se formatea `precio`.
  precio_texto text not null default '' check (char_length(precio_texto) <= 40),
  duracion_min smallint check (duracion_min between 5 and 600),
  -- false para lo que solo se muestra (los platos de la carta).
  reservable boolean not null default true,
  tipo public.tipo_reserva not null default 'cita',
  -- Plazas por sesión (clase) o comensales máximos por reserva (mesa). 1 en una cita.
  aforo smallint not null default 1 check (aforo between 1 and 100),
  orden smallint not null default 0,
  activo boolean not null default true
);

create index servicios_negocio_idx on public.servicios (negocio_id);

-- Qué recursos pueden hacer cada servicio (qué profesional hace qué).
-- Un servicio sin filas aquí lo puede hacer cualquier recurso del negocio.
create table public.servicios_recursos (
  servicio_id bigint not null references public.servicios (id) on delete cascade,
  recurso_id bigint not null references public.recursos (id) on delete cascade,
  primary key (servicio_id, recurso_id)
);

create index servicios_recursos_recurso_idx on public.servicios_recursos (recurso_id);

-- ---------------------------------------------------------------------------
-- Horario de apertura: varios tramos por día (jornada partida).
-- dia_semana: 1 = lunes ... 7 = domingo. Un día sin tramos está cerrado.
-- ---------------------------------------------------------------------------
create table public.horario_apertura (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  dia_semana smallint not null check (dia_semana between 1 and 7),
  abre time not null,
  cierra time not null,
  check (cierra > abre)
);

create index horario_apertura_negocio_idx on public.horario_apertura (negocio_id, dia_semana);

-- ---------------------------------------------------------------------------
-- Funciones de apoyo para las reglas.
-- "security definer" para poder leer miembros sin entrar en un bucle de RLS.
-- ---------------------------------------------------------------------------

-- Papel del usuario que consulta en un negocio, o null si no es miembro activo.
create function public.mi_rol_en(p_negocio uuid)
returns public.rol_negocio
language sql
stable
security definer
set search_path = ''
as $$
  select m.rol
    from public.miembros m
   where m.negocio_id = p_negocio
     and m.usuario_id = (select auth.uid())
     and m.activo;
$$;

-- Dueño o empleado del negocio.
create function public.es_equipo(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.mi_rol_en(p_negocio) in ('duenio', 'empleado'), false);
$$;

create function public.es_duenio(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.mi_rol_en(p_negocio) = 'duenio', false);
$$;

-- Se puede ver lo público del negocio: está publicado o eres de la casa.
create function public.negocio_visible(p_negocio uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.negocios n
     where n.id = p_negocio
       and (n.publicado or public.mi_rol_en(n.id) is not null)
  );
$$;

-- El usuario que consulta es del equipo de algún negocio del que `p_perfil` es miembro.
-- Así un negocio ve los datos de sus clientes, y no los de otros negocios.
create function public.es_equipo_de(p_perfil uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.miembros yo
      join public.miembros otro on otro.negocio_id = yo.negocio_id
     where yo.usuario_id = (select auth.uid())
       and yo.activo
       and yo.rol in ('duenio', 'empleado')
       and otro.usuario_id = p_perfil
  );
$$;

revoke all on function public.mi_rol_en(uuid) from public;
revoke all on function public.es_equipo(uuid) from public, anon;
revoke all on function public.es_duenio(uuid) from public, anon;
revoke all on function public.negocio_visible(uuid) from public;
revoke all on function public.es_equipo_de(uuid) from public, anon;
-- anon la necesita para la regla de negocios; sin sesión siempre devuelve null.
grant execute on function public.mi_rol_en(uuid) to anon, authenticated;
grant execute on function public.es_equipo(uuid) to authenticated;
grant execute on function public.es_duenio(uuid) to authenticated;
grant execute on function public.negocio_visible(uuid) to anon, authenticated;
grant execute on function public.es_equipo_de(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Al registrarse alguien, se crea su perfil.
-- ---------------------------------------------------------------------------
create function public.crear_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre, email)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'nombre', ''), 80), coalesce(new.email, ''));
  return new;
end;
$$;

revoke all on function public.crear_perfil() from public, anon, authenticated;

create trigger al_crear_usuario
  after insert on auth.users
  for each row execute function public.crear_perfil();

-- Cada uno cambia su nombre y su teléfono, nada más. Las cuentas de demostración, nada.
create function public.proteger_perfil()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Sin usuario (panel de Supabase o clave de servicio): se permite todo.
  if (select auth.uid()) is null then
    return new;
  end if;
  if old.demo then
    raise exception 'Las cuentas de demostración no se pueden cambiar';
  end if;
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.demo is distinct from old.demo
     or new.creado is distinct from old.creado then
    raise exception 'Solo puedes cambiar tu nombre y tu teléfono';
  end if;
  return new;
end;
$$;

revoke all on function public.proteger_perfil() from public, anon, authenticated;

create trigger antes_de_actualizar_perfil
  before update on public.perfiles
  for each row execute function public.proteger_perfil();

-- ---------------------------------------------------------------------------
-- Crear un negocio: lo crea y deja a quien lo pide como dueño, todo de una vez.
-- Nace sin publicar. Devuelve el id.
-- ---------------------------------------------------------------------------
create function public.crear_negocio(p_nombre text, p_slug text, p_sector public.sector default 'otro')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_id uuid;
begin
  if v_usuario is null then
    raise exception 'Hace falta iniciar sesión';
  end if;
  if exists (select 1 from public.perfiles where id = v_usuario and demo) then
    raise exception 'Las cuentas de demostración no pueden crear negocios';
  end if;

  insert into public.negocios (nombre, slug, sector)
  values (trim(p_nombre), lower(trim(p_slug)), p_sector)
  returning id into v_id;

  insert into public.miembros (negocio_id, usuario_id, rol) values (v_id, v_usuario, 'duenio');
  return v_id;
end;
$$;

revoke all on function public.crear_negocio(text, text, public.sector) from public, anon;
grant execute on function public.crear_negocio(text, text, public.sector) to authenticated;

-- ---------------------------------------------------------------------------
-- Hacerse cliente de un negocio publicado (al reservar por primera vez).
-- Si ya era miembro no cambia nada.
-- ---------------------------------------------------------------------------
create function public.hacerse_cliente(p_negocio uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
begin
  if v_usuario is null then
    raise exception 'Hace falta iniciar sesión';
  end if;
  if not exists (select 1 from public.negocios where id = p_negocio and publicado) then
    raise exception 'Ese negocio no existe';
  end if;
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (p_negocio, v_usuario, 'cliente')
  on conflict (negocio_id, usuario_id) do nothing;
end;
$$;

revoke all on function public.hacerse_cliente(uuid) from public, anon;
grant execute on function public.hacerse_cliente(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Un dueño no puede cambiar ni quitar su propia fila: así cada negocio
-- conserva siempre al menos un dueño. (Añadirse a uno mismo no se puede por
-- las reglas de abajo; eso solo lo hacen crear_negocio y hacerse_cliente.)
-- ---------------------------------------------------------------------------
create function public.proteger_miembro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.miembros := coalesce(old, new);
begin
  if (select auth.uid()) is null then
    return coalesce(new, old);
  end if;
  if v_fila.usuario_id = (select auth.uid()) then
    raise exception 'No puedes cambiar tu propio papel en el negocio';
  end if;
  if tg_op = 'UPDATE' and (new.negocio_id is distinct from old.negocio_id or new.usuario_id is distinct from old.usuario_id) then
    raise exception 'No se puede mover a un miembro de negocio';
  end if;
  return coalesce(new, old);
end;
$$;

revoke all on function public.proteger_miembro() from public, anon, authenticated;

create trigger antes_de_cambiar_miembro
  before update or delete on public.miembros
  for each row execute function public.proteger_miembro();

-- ---------------------------------------------------------------------------
-- Seguridad por filas (RLS)
-- ---------------------------------------------------------------------------
alter table public.perfiles enable row level security;
alter table public.negocios enable row level security;
alter table public.miembros enable row level security;
alter table public.recursos enable row level security;
alter table public.servicios enable row level security;
alter table public.servicios_recursos enable row level security;
alter table public.horario_apertura enable row level security;

-- Perfiles: cada uno ve el suyo, y el equipo de un negocio ve los de sus miembros.
create policy "Cada uno ve su perfil y el equipo los de su negocio"
  on public.perfiles for select
  to authenticated
  using (id = (select auth.uid()) or public.es_equipo_de(id));

create policy "Cada uno edita su perfil"
  on public.perfiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Negocios: el público ve los publicados; cada miembro, los suyos.
create policy "Se ven los negocios publicados y los propios"
  on public.negocios for select
  to anon, authenticated
  using (publicado or public.mi_rol_en(id) is not null);

create policy "El dueño edita su negocio"
  on public.negocios for update
  to authenticated
  using (public.es_duenio(id))
  with check (public.es_duenio(id));

-- Miembros: cada uno ve sus filas; el equipo ve todas las de su negocio.
create policy "Cada uno ve sus negocios y el equipo a todos sus miembros"
  on public.miembros for select
  to authenticated
  using (usuario_id = (select auth.uid()) or public.es_equipo(negocio_id));

create policy "El dueño gestiona los miembros"
  on public.miembros for all
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (public.es_duenio(negocio_id));

-- Catálogo, equipo y horario: se ven si el negocio se ve; solo el dueño los cambia.
create policy "Se ven los recursos de los negocios visibles"
  on public.recursos for select
  to anon, authenticated
  using (public.negocio_visible(negocio_id));

create policy "El dueño gestiona los recursos"
  on public.recursos for all
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (public.es_duenio(negocio_id));

create policy "Se ven los servicios de los negocios visibles"
  on public.servicios for select
  to anon, authenticated
  using (public.negocio_visible(negocio_id));

create policy "El dueño gestiona los servicios"
  on public.servicios for all
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (public.es_duenio(negocio_id));

create policy "Se ve qué recurso hace cada servicio"
  on public.servicios_recursos for select
  to anon, authenticated
  using (exists (select 1 from public.servicios s where s.id = servicio_id and public.negocio_visible(s.negocio_id)));

-- El servicio y el recurso tienen que ser del mismo negocio, y de uno tuyo.
create policy "El dueño asigna recursos a sus servicios"
  on public.servicios_recursos for all
  to authenticated
  using (exists (select 1 from public.servicios s where s.id = servicio_id and public.es_duenio(s.negocio_id)))
  with check (
    exists (
      select 1
        from public.servicios s
        join public.recursos r on r.negocio_id = s.negocio_id
       where s.id = servicio_id and r.id = recurso_id and public.es_duenio(s.negocio_id)
    )
  );

create policy "Se ve el horario de los negocios visibles"
  on public.horario_apertura for select
  to anon, authenticated
  using (public.negocio_visible(negocio_id));

create policy "El dueño gestiona el horario"
  on public.horario_apertura for all
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (public.es_duenio(negocio_id));

-- No hay política de insert en negocios (se crean con crear_negocio) ni de
-- insert o delete en perfiles (los crea el trigger y se borran con el usuario).

-- Supabase da por defecto todos los permisos de las tablas nuevas a anon y
-- authenticated. Se quitan y se dan solo los que hacen falta: así, por ejemplo,
-- el dueño solo puede cambiar las columnas de su negocio que se listan abajo.
revoke all on public.perfiles, public.negocios, public.miembros, public.recursos,
  public.servicios, public.servicios_recursos, public.horario_apertura from anon, authenticated;

grant select, update on public.perfiles to authenticated;
grant select on public.negocios to anon, authenticated;
-- Columnas que el dueño puede cambiar: ni el id, ni «demo», ni la fecha de alta.
grant update (slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, zona_horaria, tema, contenido, publicado)
  on public.negocios to authenticated;
grant select, insert, update, delete on public.miembros to authenticated;
grant select on public.recursos, public.servicios, public.servicios_recursos, public.horario_apertura to anon;
grant select, insert, update, delete on public.recursos, public.servicios, public.servicios_recursos, public.horario_apertura to authenticated;
