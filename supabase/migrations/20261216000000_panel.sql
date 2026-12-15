-- Agenda Local · Panel del negocio
--
-- Lo que hace falta para que cada dueño gestione su negocio desde el panel:
--   · añadir a su equipo a alguien que ya tiene cuenta, por su email,
--   · no perder el historial de reservas al borrar un servicio o un recurso,
--   · que dos tramos del horario de un mismo día no se pisen,
--   · rehacer las próximas sesiones de clase cuando cambia el horario de clases.

-- ---------------------------------------------------------------------------
-- Equipo
-- ---------------------------------------------------------------------------

-- Hasta ahora el dueño podía insertar en miembros a cualquier usuario por su
-- id, y con eso leer su perfil (email, teléfono). Ya no: se añade gente con
-- anadir_empleado, que pide el email exacto, y con las funciones de siempre
-- (crear_negocio, hacerse_cliente, apuntar_cliente).
revoke insert on public.miembros from authenticated;
-- Del resto, el dueño solo cambia el papel y si está activo.
revoke update on public.miembros from authenticated;
grant update (rol, activo) on public.miembros to authenticated;

-- Añade al equipo de un negocio a una persona registrada. Devuelve 'ok' o:
--   sin_permiso (no eres el dueño), no_existe (nadie con ese email),
--   ya_es (ya es del equipo), tu_mismo
-- Si esa persona era clienta del negocio, pasa a ser del equipo.
create function public.anadir_empleado(p_negocio uuid, p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_perfil uuid;
  v_rol public.rol_negocio;
begin
  if v_usuario is null or not public.es_duenio(p_negocio) then
    return 'sin_permiso';
  end if;

  select p.id into v_perfil from public.perfiles p where lower(p.email) = lower(trim(p_email)) and not p.demo;
  if v_perfil is null then
    return 'no_existe';
  end if;
  if v_perfil = v_usuario then
    return 'tu_mismo';
  end if;

  select m.rol into v_rol from public.miembros m where m.negocio_id = p_negocio and m.usuario_id = v_perfil;
  if v_rol in ('duenio', 'empleado') then
    -- Si estaba dado de baja, se le vuelve a dar de alta.
    update public.miembros set activo = true where negocio_id = p_negocio and usuario_id = v_perfil and not activo;
    return case when found then 'ok' else 'ya_es' end;
  end if;

  insert into public.miembros (negocio_id, usuario_id, rol)
  values (p_negocio, v_perfil, 'empleado')
  on conflict (negocio_id, usuario_id) do update set rol = 'empleado', activo = true;
  return 'ok';
end;
$$;

revoke all on function public.anadir_empleado(uuid, text) from public, anon;
grant execute on function public.anadir_empleado(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Borrar un servicio o un recurso no borra las reservas que tuvo.
-- «no action» (y no «restrict») para que borrar un negocio entero siga
-- funcionando: la comprobación se hace al final, cuando ya se han ido también
-- sus reservas. Lo que tiene reservas se desactiva en lugar de borrarse.
-- ---------------------------------------------------------------------------
alter table public.reservas drop constraint reservas_servicio_id_fkey;
alter table public.reservas
  add constraint reservas_servicio_id_fkey foreign key (servicio_id) references public.servicios (id) on delete no action;
alter table public.reservas drop constraint reservas_recurso_id_fkey;
alter table public.reservas
  add constraint reservas_recurso_id_fkey foreign key (recurso_id) references public.recursos (id) on delete no action;
-- Una sesión con reservas tampoco se borra (al borrar su servicio, por ejemplo).
alter table public.reservas drop constraint reservas_sesion_id_fkey;
alter table public.reservas
  add constraint reservas_sesion_id_fkey foreign key (sesion_id) references public.sesiones (id) on delete no action;

-- ---------------------------------------------------------------------------
-- Horario: los tramos de un mismo día no se pueden solapar (si no, la web
-- ofrecería cada hueco dos veces).
-- ---------------------------------------------------------------------------
create function public.minutos_del_dia(p_hora time)
returns integer
language sql
immutable
parallel safe
set search_path = ''
as $$
  select (extract(hour from p_hora) * 60 + extract(minute from p_hora))::integer;
$$;

alter table public.horario_apertura
  add constraint horario_sin_solapes exclude using gist (
    negocio_id with =,
    dia_semana with =,
    int4range(public.minutos_del_dia(abre), public.minutos_del_dia(cierra)) with &&
  );

-- ---------------------------------------------------------------------------
-- Rehacer las próximas sesiones de clase de un negocio después de cambiar su
-- horario de clases o sus servicios:
--   · borra las sesiones futuras que ya no están en el horario y no tienen
--     ninguna reserva (las que tienen reservas se quedan: el dueño decide si
--     las cancela desde la agenda),
--   · pone al día la duración, el aforo y quién la da en las que se quedan
--     (el aforo nunca baja de las plazas ya reservadas),
--   · y crea las que falten para las dos próximas semanas.
-- Devuelve cuántas sesiones hay ahora por delante.
-- ---------------------------------------------------------------------------
create function public.rehacer_sesiones(p_negocio uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zona text;
  v_total integer;
begin
  if (select auth.uid()) is null or not public.es_duenio(p_negocio) then
    raise exception 'Solo el dueño puede cambiar las clases de su negocio';
  end if;
  select zona_horaria into v_zona from public.negocios where id = p_negocio;

  delete from public.sesiones s
   where s.negocio_id = p_negocio
     and s.empieza > now()
     and not exists (select 1 from public.reservas r where r.sesion_id = s.id)
     and not exists (
       select 1
         from public.horario_clases h
         join public.servicios sv on sv.id = h.servicio_id and sv.activo and sv.tipo = 'clase'
        where h.servicio_id = s.servicio_id
          and h.dia_semana = extract(isodow from s.empieza at time zone v_zona)
          and h.hora = (s.empieza at time zone v_zona)::time
     );

  update public.sesiones s
     set duracion_min = coalesce(sv.duracion_min, 60),
         aforo = greatest(sv.aforo, (select count(*) from public.reservas r where r.sesion_id = s.id and r.estado = 'confirmada')),
         recurso_id = h.recurso_id
    from public.servicios sv, public.horario_clases h
   where s.negocio_id = p_negocio
     and s.empieza > now()
     and sv.id = s.servicio_id
     and h.servicio_id = s.servicio_id
     and h.dia_semana = extract(isodow from s.empieza at time zone v_zona)
     and h.hora = (s.empieza at time zone v_zona)::time;

  perform public.generar_sesiones(14, p_negocio);

  select count(*) into v_total from public.sesiones where negocio_id = p_negocio and empieza > now() and not cancelada;
  return v_total;
end;
$$;

revoke all on function public.rehacer_sesiones(uuid) from public, anon;
grant execute on function public.rehacer_sesiones(uuid) to authenticated;

-- Las clases de un servicio desactivado ya no salen en la web.
create or replace function public.sesiones_con_plazas(p_negocio uuid, p_dias integer default 7)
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
    join public.servicios sv on sv.id = s.servicio_id and sv.activo
    left join public.recursos rc on rc.id = s.recurso_id
   where s.negocio_id = p_negocio
     and public.negocio_visible(p_negocio)
     and not s.cancelada
     and s.empieza > now()
     and s.empieza < now() + make_interval(days => least(greatest(p_dias, 1), 31))
   order by s.empieza, sv.nombre;
$$;
