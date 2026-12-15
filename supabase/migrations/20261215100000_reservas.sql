-- Agenda Local · Reservas
--
-- Dos formas de reservar con el mismo registro de reservas:
--   · cita  → una persona con un recurso (un profesional, un puesto) a una hora.
--             Que un recurso no tenga dos citas a la vez lo garantiza la propia
--             tabla (restricción «exclude»), aunque lleguen dos peticiones juntas.
--   · clase → una plaza en una sesión con aforo. La sesión se bloquea mientras
--             se cuentan las plazas, así que nunca se pasa del aforo.
--
-- Nadie escribe en las tablas directamente: se reserva y se cancela con las
-- funciones de abajo, que comprueban todas las reglas.

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Clases: horario semanal tipo y sesiones concretas
-- ---------------------------------------------------------------------------
create table public.horario_clases (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  servicio_id bigint not null references public.servicios (id) on delete cascade,
  -- Quién la da (opcional).
  recurso_id bigint references public.recursos (id) on delete set null,
  dia_semana smallint not null check (dia_semana between 1 and 7),
  hora time not null,
  unique (servicio_id, dia_semana, hora)
);

create index horario_clases_negocio_idx on public.horario_clases (negocio_id);

create table public.sesiones (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  servicio_id bigint not null references public.servicios (id) on delete cascade,
  recurso_id bigint references public.recursos (id) on delete set null,
  empieza timestamptz not null,
  duracion_min smallint not null check (duracion_min between 5 and 600),
  aforo smallint not null check (aforo between 1 and 100),
  cancelada boolean not null default false,
  unique (servicio_id, empieza)
);

create index sesiones_negocio_empieza_idx on public.sesiones (negocio_id, empieza);

-- ---------------------------------------------------------------------------
-- Reservas
-- ---------------------------------------------------------------------------
create type public.estado_reserva as enum ('confirmada', 'cancelada');

create table public.reservas (
  id bigint generated always as identity primary key,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  servicio_id bigint not null references public.servicios (id) on delete cascade,
  cliente_id uuid not null references public.perfiles (id) on delete cascade,
  -- Cita: el recurso que la atiende. Clase: null (la sesión ya dice quién la da).
  recurso_id bigint references public.recursos (id) on delete cascade,
  -- Clase: la sesión. Cita: null.
  sesion_id bigint references public.sesiones (id) on delete cascade,
  empieza timestamptz not null,
  termina timestamptz not null,
  estado public.estado_reserva not null default 'confirmada',
  -- Por dónde llegó: web, whatsapp, simulador...
  origen text not null default 'web' check (char_length(origen) <= 20),
  creada timestamptz not null default now(),
  cancelada_en timestamptz,
  check (termina > empieza),
  -- O es una cita (con recurso) o es una plaza en una clase (con sesión).
  check ((recurso_id is null) <> (sesion_id is null)),
  -- Un recurso no puede tener dos citas confirmadas que se solapen.
  constraint reservas_sin_solapes exclude using gist (
    recurso_id with =,
    tstzrange(empieza, termina) with &&
  ) where (estado = 'confirmada' and recurso_id is not null)
);

-- Una persona, una plaza por sesión (puede volver a reservar si canceló).
create unique index reservas_una_plaza_por_persona on public.reservas (sesion_id, cliente_id) where estado = 'confirmada';
create index reservas_negocio_empieza_idx on public.reservas (negocio_id, empieza);
create index reservas_cliente_idx on public.reservas (cliente_id, empieza);

-- ---------------------------------------------------------------------------
-- Generar las sesiones de los próximos días a partir del horario de clases.
-- Sin usuario (tarea programada) genera las de todos los negocios; desde la
-- web, solo el dueño y solo las de su negocio. No duplica sesiones.
-- ---------------------------------------------------------------------------
create function public.generar_sesiones(p_dias integer default 14, p_negocio uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creadas integer;
begin
  if (select auth.uid()) is not null and (p_negocio is null or not public.es_duenio(p_negocio)) then
    raise exception 'Solo el dueño puede generar las sesiones de su negocio';
  end if;
  if p_dias < 1 or p_dias > 60 then
    raise exception 'El número de días tiene que estar entre 1 y 60';
  end if;

  with nuevas as (
    insert into public.sesiones (negocio_id, servicio_id, recurso_id, empieza, duracion_min, aforo)
    select h.negocio_id, h.servicio_id, h.recurso_id,
           (d.fecha + h.hora) at time zone n.zona_horaria,
           coalesce(s.duracion_min, 60), s.aforo
      from public.horario_clases h
      join public.servicios s on s.id = h.servicio_id and s.activo and s.tipo = 'clase'
      join public.negocios n on n.id = h.negocio_id
      cross join lateral (
        select ((now() at time zone n.zona_horaria)::date + g) as fecha
          from generate_series(0, p_dias - 1) as g
      ) d
     where (p_negocio is null or h.negocio_id = p_negocio)
       and extract(isodow from d.fecha) = h.dia_semana
       and (d.fecha + h.hora) at time zone n.zona_horaria > now()
    on conflict (servicio_id, empieza) do nothing
    returning 1
  )
  select count(*) into v_creadas from nuevas;
  return v_creadas;
end;
$$;

revoke all on function public.generar_sesiones(integer, uuid) from public, anon;
grant execute on function public.generar_sesiones(integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profesionales que pueden atender un servicio: los asignados en
-- servicios_recursos o, si no tiene ninguno asignado, todos los del negocio.
-- Una cita ocupa a un profesional. Los otros recursos (salas, elevadores) aún
-- no se reservan junto a la cita: eso queda para más adelante.
-- ---------------------------------------------------------------------------
create function public.recursos_del_servicio(p_servicio bigint)
returns setof public.recursos
language sql
stable
security definer
set search_path = ''
as $$
  select r.*
    from public.recursos r
    join public.servicios s on s.id = p_servicio and s.negocio_id = r.negocio_id
   where r.activo
     and r.tipo = 'profesional'
     and (
       exists (select 1 from public.servicios_recursos sr where sr.servicio_id = s.id and sr.recurso_id = r.id)
       or not exists (
         select 1 from public.servicios_recursos sr
           join public.recursos asignado on asignado.id = sr.recurso_id and asignado.tipo = 'profesional'
          where sr.servicio_id = s.id
       )
     );
$$;

revoke all on function public.recursos_del_servicio(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Huecos libres de un servicio de cita en un día: cada 15 minutos dentro del
-- horario de apertura, con sitio para la duración entera, en el futuro y con
-- un recurso libre. Lo puede consultar cualquiera (es la web de reservas),
-- pero no dice quién tiene las otras citas.
-- ---------------------------------------------------------------------------
create function public.huecos_libres(p_servicio bigint, p_dia date)
returns table (empieza timestamptz, recurso_id bigint, recurso text)
language sql
stable
security definer
set search_path = ''
as $$
  with servicio as (
    select s.id, s.negocio_id, coalesce(s.duracion_min, 30) as duracion, n.zona_horaria
      from public.servicios s
      join public.negocios n on n.id = s.negocio_id
     where s.id = p_servicio
       and s.activo and s.reservable and s.tipo = 'cita'
       and public.negocio_visible(n.id)
       -- Hasta 60 días vista.
       and p_dia between (now() at time zone n.zona_horaria)::date and (now() at time zone n.zona_horaria)::date + 60
  ),
  inicios as (
    select sv.id as servicio_id, sv.duracion,
           g as empieza
      from servicio sv
      join public.horario_apertura h on h.negocio_id = sv.negocio_id and h.dia_semana = extract(isodow from p_dia)
      cross join lateral generate_series(
        (p_dia + h.abre) at time zone sv.zona_horaria,
        (p_dia + h.cierra) at time zone sv.zona_horaria - make_interval(mins => sv.duracion),
        interval '15 minutes'
      ) as g
     where g > now()
  )
  select i.empieza, r.id, r.nombre
    from inicios i
    cross join lateral public.recursos_del_servicio(i.servicio_id) r
   where not exists (
     select 1 from public.reservas x
      where x.recurso_id = r.id
        and x.estado = 'confirmada'
        and tstzrange(x.empieza, x.termina) && tstzrange(i.empieza, i.empieza + make_interval(mins => i.duracion))
   )
   order by i.empieza, r.orden, r.id;
$$;

revoke all on function public.huecos_libres(bigint, date) from public;
grant execute on function public.huecos_libres(bigint, date) to anon, authenticated;

-- Para que nadie bloquee la agenda de un negocio reservando todos los huecos:
-- como mucho 5 reservas pendientes por persona en cada negocio.
create function public.demasiadas_reservas(p_negocio uuid, p_usuario uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) >= 5
    from public.reservas r
   where r.negocio_id = p_negocio and r.cliente_id = p_usuario
     and r.estado = 'confirmada' and r.empieza > now();
$$;

revoke all on function public.demasiadas_reservas(uuid, uuid) from public, anon, authenticated;

-- Apunta a quien reserva como cliente del negocio (si no lo era ya).
create function public.apuntar_cliente(p_negocio uuid, p_usuario uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (p_negocio, p_usuario, 'cliente')
  on conflict (negocio_id, usuario_id) do nothing;
$$;

revoke all on function public.apuntar_cliente(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reservar una cita. Devuelve 'ok' o el motivo por el que no se puede:
--   sin_sesion, no_existe, hueco_no_valido, ocupado, limite
-- Si no se elige recurso, se asigna el primero libre.
-- ---------------------------------------------------------------------------
create function public.reservar_cita(p_servicio bigint, p_empieza timestamptz, p_recurso bigint default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_servicio record;
  v_recurso bigint;
begin
  if v_usuario is null then
    return 'sin_sesion';
  end if;

  select s.id, s.negocio_id, coalesce(s.duracion_min, 30) as duracion, n.zona_horaria
    into v_servicio
    from public.servicios s
    join public.negocios n on n.id = s.negocio_id
   where s.id = p_servicio and s.activo and s.reservable and s.tipo = 'cita' and n.publicado;
  if not found then
    return 'no_existe';
  end if;

  -- El hueco tiene que ser uno de los que se ofrecen (dentro de horario, en el
  -- futuro, alineado a 15 minutos y con ese recurso libre).
  select h.recurso_id into v_recurso
    from public.huecos_libres(p_servicio, (p_empieza at time zone v_servicio.zona_horaria)::date) h
   where h.empieza = p_empieza and (p_recurso is null or h.recurso_id = p_recurso)
   limit 1;
  if v_recurso is null then
    return 'hueco_no_valido';
  end if;

  if public.demasiadas_reservas(v_servicio.negocio_id, v_usuario) then
    return 'limite';
  end if;
  perform public.apuntar_cliente(v_servicio.negocio_id, v_usuario);

  begin
    insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina)
    values (v_servicio.negocio_id, p_servicio, v_usuario, v_recurso, p_empieza, p_empieza + make_interval(mins => v_servicio.duracion));
  exception when exclusion_violation then
    -- Otra persona ha cogido ese hueco justo a la vez.
    return 'ocupado';
  end;
  return 'ok';
end;
$$;

revoke all on function public.reservar_cita(bigint, timestamptz, bigint) from public, anon;
grant execute on function public.reservar_cita(bigint, timestamptz, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Reservar una plaza en una clase. Devuelve 'ok' o:
--   sin_sesion, no_existe, cancelada, pasada, ya_reservada, completa, limite
--
-- El «for update» bloquea la sesión mientras se cuentan las plazas: si dos
-- personas piden la última a la vez, la segunda espera y la encuentra llena.
-- ---------------------------------------------------------------------------
create function public.reservar_plaza(p_sesion bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_sesion record;
  v_ocupadas integer;
begin
  if v_usuario is null then
    return 'sin_sesion';
  end if;

  select s.id, s.negocio_id, s.servicio_id, s.empieza, s.duracion_min, s.aforo, s.cancelada
    into v_sesion
    from public.sesiones s
    join public.negocios n on n.id = s.negocio_id and n.publicado
   where s.id = p_sesion
     for update of s;
  if not found then
    return 'no_existe';
  end if;
  if v_sesion.cancelada then
    return 'cancelada';
  end if;
  if v_sesion.empieza <= now() then
    return 'pasada';
  end if;
  if exists (
    select 1 from public.reservas r
     where r.sesion_id = p_sesion and r.cliente_id = v_usuario and r.estado = 'confirmada'
  ) then
    return 'ya_reservada';
  end if;

  select count(*) into v_ocupadas from public.reservas r where r.sesion_id = p_sesion and r.estado = 'confirmada';
  if v_ocupadas >= v_sesion.aforo then
    return 'completa';
  end if;
  if public.demasiadas_reservas(v_sesion.negocio_id, v_usuario) then
    return 'limite';
  end if;

  perform public.apuntar_cliente(v_sesion.negocio_id, v_usuario);
  insert into public.reservas (negocio_id, servicio_id, cliente_id, sesion_id, empieza, termina)
  values (v_sesion.negocio_id, v_sesion.servicio_id, v_usuario, p_sesion, v_sesion.empieza,
          v_sesion.empieza + make_interval(mins => v_sesion.duracion_min));
  return 'ok';
end;
$$;

revoke all on function public.reservar_plaza(bigint) from public, anon;
grant execute on function public.reservar_plaza(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Cancelar una reserva: la propia, o cualquiera del negocio si eres del
-- equipo. Solo antes de que empiece. Devuelve 'ok' o:
--   sin_sesion, no_existe, pasada
-- ---------------------------------------------------------------------------
create function public.cancelar_reserva(p_reserva bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_reserva record;
begin
  if v_usuario is null then
    return 'sin_sesion';
  end if;

  select r.id, r.negocio_id, r.cliente_id, r.empieza
    into v_reserva
    from public.reservas r
   where r.id = p_reserva and r.estado = 'confirmada'
     for update;
  -- Si no es tuya ni eres del equipo, se responde igual que si no existiera.
  if not found or (v_reserva.cliente_id <> v_usuario and not public.es_equipo(v_reserva.negocio_id)) then
    return 'no_existe';
  end if;
  if v_reserva.empieza <= now() then
    return 'pasada';
  end if;

  update public.reservas set estado = 'cancelada', cancelada_en = now() where id = p_reserva;
  return 'ok';
end;
$$;

revoke all on function public.cancelar_reserva(bigint) from public, anon;
grant execute on function public.cancelar_reserva(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Sesiones de clase de los próximos días con sus plazas libres, para la web.
-- Cualquiera puede ver cuántas plazas quedan; nadie ve quién ha reservado.
-- ---------------------------------------------------------------------------
create function public.sesiones_con_plazas(p_negocio uuid, p_dias integer default 7)
returns table (
  id bigint,
  empieza timestamptz,
  duracion_min smallint,
  aforo smallint,
  ocupadas integer,
  servicio_id bigint,
  servicio text,
  recurso text,
  reservada boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.empieza, s.duracion_min, s.aforo,
         (select count(*) from public.reservas r where r.sesion_id = s.id and r.estado = 'confirmada')::integer,
         s.servicio_id, sv.nombre, coalesce(rc.nombre, ''),
         exists (
           select 1 from public.reservas r
            where r.sesion_id = s.id and r.cliente_id = (select auth.uid()) and r.estado = 'confirmada'
         )
    from public.sesiones s
    join public.servicios sv on sv.id = s.servicio_id
    left join public.recursos rc on rc.id = s.recurso_id
   where s.negocio_id = p_negocio
     and public.negocio_visible(p_negocio)
     and not s.cancelada
     and s.empieza > now()
     and s.empieza < now() + make_interval(days => least(greatest(p_dias, 1), 31))
   order by s.empieza, sv.nombre;
$$;

revoke all on function public.sesiones_con_plazas(uuid, integer) from public;
grant execute on function public.sesiones_con_plazas(uuid, integer) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Seguridad por filas
-- ---------------------------------------------------------------------------
alter table public.horario_clases enable row level security;
alter table public.sesiones enable row level security;
alter table public.reservas enable row level security;

create policy "Se ve el horario de clases de los negocios visibles"
  on public.horario_clases for select
  to anon, authenticated
  using (public.negocio_visible(negocio_id));

create policy "El dueño gestiona el horario de clases"
  on public.horario_clases for all
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (
    public.es_duenio(negocio_id)
    and exists (select 1 from public.servicios s where s.id = servicio_id and s.negocio_id = horario_clases.negocio_id)
    and (recurso_id is null or exists (select 1 from public.recursos r where r.id = recurso_id and r.negocio_id = horario_clases.negocio_id))
  );

create policy "Se ven las sesiones de los negocios visibles"
  on public.sesiones for select
  to anon, authenticated
  using (public.negocio_visible(negocio_id));

-- El dueño puede cancelar o mover una sesión; las crea generar_sesiones.
create policy "El dueño cambia las sesiones"
  on public.sesiones for update
  to authenticated
  using (public.es_duenio(negocio_id))
  with check (public.es_duenio(negocio_id));

-- Reservas: cada uno ve las suyas; el equipo, todas las de su negocio.
-- Sin políticas de escritura: solo se reserva y se cancela con las funciones.
create policy "Cada uno ve sus reservas y el equipo las de su negocio"
  on public.reservas for select
  to authenticated
  using (cliente_id = (select auth.uid()) or public.es_equipo(negocio_id));

revoke all on public.horario_clases, public.sesiones, public.reservas from anon, authenticated;
grant select on public.horario_clases, public.sesiones to anon;
grant select, insert, update, delete on public.horario_clases to authenticated;
grant select on public.sesiones, public.reservas to authenticated;
-- Del dueño en una sesión solo se cambia si está cancelada.
grant update (cancelada) on public.sesiones to authenticated;

-- ---------------------------------------------------------------------------
-- Horario de clases de Forja Gym (demo) y sus dos primeras semanas
-- ---------------------------------------------------------------------------
insert into public.horario_clases (negocio_id, servicio_id, recurso_id, dia_semana, hora)
select s.negocio_id, s.id, r.id, h.dia, h.hora::time
  from (values
    ('HIIT Express', 'Dani', 1, '07:00'), ('Yoga Flow', 'Lucía', 1, '10:00'), ('Spinning', null, 1, '18:30'), ('Boxeo', 'Dani', 1, '20:00'),
    ('Fuerza total', 'Marta', 2, '07:30'), ('Pilates', 'Lucía', 2, '12:00'), ('Boxeo', 'Dani', 2, '19:00'),
    ('HIIT Express', 'Dani', 3, '07:00'), ('Pilates', 'Lucía', 3, '10:00'), ('Fuerza total', 'Marta', 3, '18:30'), ('Boxeo', 'Dani', 3, '20:00'),
    ('Fuerza total', 'Marta', 4, '07:30'), ('Spinning', null, 4, '18:00'), ('Yoga Flow', 'Lucía', 4, '19:30'),
    ('HIIT Express', 'Dani', 5, '07:00'), ('Boxeo', 'Dani', 5, '17:00'), ('Fuerza total', 'Marta', 5, '19:00'),
    ('Yoga Flow', 'Lucía', 6, '10:00'), ('Spinning', null, 6, '11:30')
  ) as h (clase, profe, dia, hora)
  join public.servicios s on s.negocio_id = 'a9e1c1a0-0000-4000-8000-000000000004' and s.nombre = h.clase
  left join public.recursos r on r.negocio_id = s.negocio_id and r.nombre = h.profe;

select public.generar_sesiones(14);

-- Cada noche (03:15 UTC) se crean las sesiones que falten para tener dos
-- semanas por delante. pg_cron es la extensión de Supabase para tareas
-- periódicas; donde no existe (pruebas en local) este paso se salta.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    execute 'create extension if not exists pg_cron with schema pg_catalog';
    perform cron.schedule('generar-sesiones', '15 3 * * *', 'select public.generar_sesiones(14)');
  end if;
end;
$$;
