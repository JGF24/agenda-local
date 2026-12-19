-- Agenda Local · Reservar a la vez un profesional y un puesto
--
-- En un taller, una cita necesita un mecánico y también un elevador libre todo
-- lo que dura el trabajo. A partir de aquí:
--
--   · Si un negocio tiene elevadores activos, cada cita ocupa uno (además del
--     profesional). Si el servicio tiene elevadores asignados en el panel, solo
--     esos; si no, cualquiera.
--   · Los negocios sin elevadores siguen igual que antes.
--   · La reserva guarda el puesto en reservas.puesto_id y la tabla impide dos
--     citas a la vez en el mismo puesto, igual que con los profesionales.
--
-- Además, reservar_cita apunta por dónde llegó la reserva (web, asistente,
-- whatsapp o simulador), y se corrige una respuesta de la demo de Lúa Estudio
-- que decía que nunca se paga al reservar.

-- ---------------------------------------------------------------------------
-- La reserva guarda su puesto
-- ---------------------------------------------------------------------------
alter table public.reservas
  add column puesto_id bigint references public.recursos (id) on delete set null,
  -- Solo las citas ocupan un puesto.
  add constraint reservas_puesto_solo_citas check (puesto_id is null or sesion_id is null),
  -- Un puesto no puede tener dos citas confirmadas que se solapen.
  add constraint reservas_puesto_sin_solapes exclude using gist (
    puesto_id with =,
    tstzrange(empieza, termina) with &&
  ) where (estado = 'confirmada' and puesto_id is not null);

create index reservas_puesto_idx on public.reservas (puesto_id) where puesto_id is not null;

comment on column public.reservas.puesto_id is
  'Cita: el puesto que ocupa además del profesional (p. ej. un elevador del taller). Null si el negocio no usa puestos.';

-- ---------------------------------------------------------------------------
-- Puestos que puede ocupar un servicio: los elevadores activos del negocio
-- asignados al servicio o, si no tiene ninguno asignado, todos.
-- ---------------------------------------------------------------------------
create function public.puestos_del_servicio(p_servicio bigint)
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
     and r.tipo = 'elevador'
     and (
       exists (select 1 from public.servicios_recursos sr where sr.servicio_id = s.id and sr.recurso_id = r.id)
       or not exists (
         select 1 from public.servicios_recursos sr
           join public.recursos asignado on asignado.id = sr.recurso_id and asignado.tipo = 'elevador' and asignado.activo
          where sr.servicio_id = s.id
       )
     );
$$;

revoke all on function public.puestos_del_servicio(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Huecos libres: como antes, y si el negocio usa puestos, solo las horas en las
-- que además queda uno libre (se devuelve el primero que vale).
-- Cambia lo que devuelve, así que se borra y se vuelve a crear.
-- ---------------------------------------------------------------------------
drop function public.huecos_libres(bigint, date);

create function public.huecos_libres(p_servicio bigint, p_dia date)
returns table (empieza timestamptz, recurso_id bigint, recurso text, puesto_id bigint, puesto text)
language sql
stable
security definer
set search_path = ''
as $$
  with servicio as (
    select s.id, s.negocio_id, coalesce(s.duracion_min, 30) as duracion, n.zona_horaria,
           exists (select 1 from public.recursos e where e.negocio_id = s.negocio_id and e.tipo = 'elevador' and e.activo) as usa_puesto
      from public.servicios s
      join public.negocios n on n.id = s.negocio_id
     where s.id = p_servicio
       and s.activo and s.reservable and s.tipo = 'cita'
       and public.negocio_visible(n.id)
       -- Hasta 60 días vista.
       and p_dia between (now() at time zone n.zona_horaria)::date and (now() at time zone n.zona_horaria)::date + 60
  ),
  inicios as (
    select sv.id as servicio_id, sv.duracion, sv.usa_puesto,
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
  select i.empieza, r.id, r.nombre, p.id, p.nombre
    from inicios i
    cross join lateral public.recursos_del_servicio(i.servicio_id) r
    -- El primer puesto libre y cuántos quedan libres a esa hora.
    left join lateral (
      select e.id, e.nombre, count(*) over () as libres
        from public.puestos_del_servicio(i.servicio_id) e
       where not exists (
         select 1 from public.reservas x
          where x.puesto_id = e.id
            and x.estado = 'confirmada'
            and tstzrange(x.empieza, x.termina) && tstzrange(i.empieza, i.empieza + make_interval(mins => i.duracion))
       )
       order by e.orden, e.id
       limit 1
    ) p on true
    -- Citas de antes de usar puestos (o que no cupieron): no tienen puesto, pero
    -- ocupan uno igual, así que se descuentan de los libres.
    cross join lateral (
      select count(*) as n
        from public.reservas x
        join public.servicios sx on sx.id = i.servicio_id
       where i.usa_puesto
         and x.negocio_id = sx.negocio_id
         and x.puesto_id is null and x.recurso_id is not null
         and x.estado = 'confirmada'
         and tstzrange(x.empieza, x.termina) && tstzrange(i.empieza, i.empieza + make_interval(mins => i.duracion))
    ) sin_puesto
   where not exists (
     select 1 from public.reservas x
      where x.recurso_id = r.id
        and x.estado = 'confirmada'
        and tstzrange(x.empieza, x.termina) && tstzrange(i.empieza, i.empieza + make_interval(mins => i.duracion))
   )
     and (not i.usa_puesto or (p.id is not null and p.libres > sin_puesto.n))
   order by i.empieza, r.orden, r.id;
$$;

revoke all on function public.huecos_libres(bigint, date) from public;
grant execute on function public.huecos_libres(bigint, date) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reservar una cita: igual que antes, más el puesto y el origen.
-- Devuelve 'ok', 'pagar:<id>' o el motivo por el que no se puede:
--   sin_sesion, no_existe, hueco_no_valido, ocupado, limite
-- Un origen que no se conoce cuenta como 'web'.
-- ---------------------------------------------------------------------------
drop function public.reservar_cita(bigint, timestamptz, bigint);

create function public.reservar_cita(p_servicio bigint, p_empieza timestamptz, p_recurso bigint default null, p_origen text default 'web')
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_servicio record;
  v_hueco record;
  v_reserva bigint;
  v_intento integer;
  v_origen text := case when p_origen in ('web', 'asistente', 'whatsapp', 'simulador') then p_origen else 'web' end;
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

  if public.demasiadas_reservas(v_servicio.negocio_id, v_usuario) then
    -- Solo si el hueco existe: si no, se dice que no vale.
    if not exists (select 1 from public.huecos_libres(p_servicio, (p_empieza at time zone v_servicio.zona_horaria)::date) h
                    where h.empieza = p_empieza and (p_recurso is null or h.recurso_id = p_recurso)) then
      return 'hueco_no_valido';
    end if;
    return 'limite';
  end if;

  -- Si otra persona coge justo a la vez el mismo profesional o puesto, la tabla
  -- lo impide; se vuelve a mirar (ya con su reserva) por si queda otro puesto.
  for v_intento in 1..3 loop
    select h.recurso_id, h.puesto_id into v_hueco
      from public.huecos_libres(p_servicio, (p_empieza at time zone v_servicio.zona_horaria)::date) h
     where h.empieza = p_empieza and (p_recurso is null or h.recurso_id = p_recurso)
     limit 1;
    if not found then
      return case when v_intento = 1 then 'hueco_no_valido' else 'ocupado' end;
    end if;

    perform public.apuntar_cliente(v_servicio.negocio_id, v_usuario);
    begin
      insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, puesto_id, empieza, termina, origen)
      values (v_servicio.negocio_id, p_servicio, v_usuario, v_hueco.recurso_id, v_hueco.puesto_id,
              p_empieza, p_empieza + make_interval(mins => v_servicio.duracion), v_origen)
      returning id into v_reserva;
      return public.preparar_pago(v_reserva);
    exception when exclusion_violation then
      null;
    end;
  end loop;
  return 'ocupado';
end;
$$;

revoke all on function public.reservar_cita(bigint, timestamptz, bigint, text) from public, anon;
grant execute on function public.reservar_cita(bigint, timestamptz, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Demo: las citas inventadas del taller también ocupan un elevador.
-- Recorre las citas sin puesto de los negocios de demo con elevadores, de la
-- más antigua a la más nueva, y les da el primer elevador que vale y está
-- libre. Si no queda ninguno, la cita se queda sin puesto.
-- ---------------------------------------------------------------------------
create function public.asignar_puestos_demo()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cita record;
  v_puesto bigint;
  v_asignadas integer := 0;
begin
  for v_cita in
    select r.id, r.servicio_id, r.empieza, r.termina, r.estado
      from public.reservas r
      join public.negocios n on n.id = r.negocio_id and n.demo
     where r.recurso_id is not null and r.puesto_id is null
       and exists (select 1 from public.recursos e where e.negocio_id = r.negocio_id and e.tipo = 'elevador' and e.activo)
     order by r.empieza, r.id
  loop
    select e.id into v_puesto
      from public.puestos_del_servicio(v_cita.servicio_id) e
     where not exists (
       select 1 from public.reservas x
        where x.puesto_id = e.id
          and x.estado = 'confirmada'
          and tstzrange(x.empieza, x.termina) && tstzrange(v_cita.empieza, v_cita.termina)
     )
     order by e.orden, e.id
     limit 1;
    if v_puesto is not null then
      update public.reservas set puesto_id = v_puesto where id = v_cita.id;
      v_asignadas := v_asignadas + 1;
    end if;
  end loop;
  return v_asignadas;
end;
$$;

revoke all on function public.asignar_puestos_demo() from public, anon, authenticated;

select public.asignar_puestos_demo();

-- El reinicio de cada noche también asigna los elevadores.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('reiniciar-demo', '30 3 * * *',
      'select public.rellenar_demo(); select public.rellenar_pagos_demo(); select public.asignar_puestos_demo()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Demo: Lúa Estudio cobra señal en tres servicios, así que su web ya no puede
-- decir que nunca se paga al reservar.
-- ---------------------------------------------------------------------------
update public.negocios
   set contenido = jsonb_set(
     contenido, '{faq,0,respuesta}',
     to_jsonb('Solo en tres servicios: las mechas balayage, el alisado de keratina y el peinado o recogido piden una señal con tarjeta al reservar, y te la devolvemos si cancelas con 24 horas de antelación. Todo lo demás lo pagas en el salón con tarjeta, Bizum o efectivo.'::text))
 where slug = 'lua-estudio'
   and contenido #>> '{faq,0,pregunta}' = '¿Tengo que pagar algo al reservar?';
