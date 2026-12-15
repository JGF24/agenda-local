-- Agenda Local · Clientes y estadísticas del panel
--
-- Dos funciones de solo lectura para el panel de cada negocio:
--   · clientes_negocio: la ficha de cada cliente con sus visitas (para el equipo),
--   · estadisticas_negocio: las cifras de un periodo (solo para el dueño, porque
--     incluye lo facturado).
-- Son «security invoker»: leen con los permisos de quien llama, así que las
-- reglas de seguridad de cada tabla se siguen aplicando. Además comprueban el
-- papel al principio para responder con un error claro.

-- ---------------------------------------------------------------------------
-- Clientes de un negocio con el resumen de sus reservas.
-- «Facturado» suma el precio actual de los servicios de las visitas ya pasadas:
-- es una estimación (los cobros de verdad llegarán con Stripe).
-- ---------------------------------------------------------------------------
create function public.clientes_negocio(p_negocio uuid)
returns table (
  usuario_id uuid,
  nombre text,
  email text,
  telefono text,
  cliente_desde timestamptz,
  visitas integer,
  proximas integer,
  canceladas integer,
  ultima_visita timestamptz,
  proxima_cita timestamptz,
  facturado numeric
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.es_equipo(p_negocio) then
    raise exception 'Solo el equipo del negocio ve sus clientes' using errcode = '42501';
  end if;

  return query
  select m.usuario_id, p.nombre, p.email, p.telefono, m.creado,
         count(*) filter (where r.estado = 'confirmada' and r.empieza <= now())::integer,
         count(*) filter (where r.estado = 'confirmada' and r.empieza > now())::integer,
         count(*) filter (where r.estado = 'cancelada')::integer,
         max(r.empieza) filter (where r.estado = 'confirmada' and r.empieza <= now()),
         min(r.empieza) filter (where r.estado = 'confirmada' and r.empieza > now()),
         coalesce(sum(s.precio) filter (where r.estado = 'confirmada' and r.empieza <= now()), 0)
    from public.miembros m
    join public.perfiles p on p.id = m.usuario_id
    left join public.reservas r on r.negocio_id = m.negocio_id and r.cliente_id = m.usuario_id
    left join public.servicios s on s.id = r.servicio_id
   where m.negocio_id = p_negocio
     and m.rol = 'cliente'
   group by m.usuario_id, p.nombre, p.email, p.telefono, m.creado
   order by min(r.empieza) filter (where r.estado = 'confirmada' and r.empieza > now()) nulls last,
            max(r.empieza) filter (where r.estado = 'confirmada' and r.empieza <= now()) desc nulls last,
            p.nombre;
end;
$$;

revoke all on function public.clientes_negocio(uuid) from public, anon;
grant execute on function public.clientes_negocio(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Estadísticas de los últimos p_dias días (7 a 365) en la zona del negocio.
-- Devuelve un objeto JSON:
--   reservas, canceladas, facturado, clientes_activos, clientes_nuevos, proximas,
--   ocupacion { sesiones, plazas, ocupadas },
--   por_dia [{ fecha, reservas }]          (todos los días del periodo, también los de 0)
--   por_servicio [{ nombre, reservas, facturado }]
--   por_profesional [{ nombre, reservas }]
--   por_dia_semana [{ dia, reservas }]     (1 = lunes ... 7 = domingo)
-- Cuentan las reservas que empiezan dentro del periodo; las canceladas, aparte.
-- ---------------------------------------------------------------------------
create function public.estadisticas_negocio(p_negocio uuid, p_dias integer default 30)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_zona text;
  v_dias integer := least(greatest(coalesce(p_dias, 30), 7), 365);
  v_hoy date;
  v_desde timestamptz;
  v_hasta timestamptz;
  v_resultado jsonb;
begin
  if not public.es_duenio(p_negocio) then
    raise exception 'Solo el dueño ve las estadísticas del negocio' using errcode = '42501';
  end if;

  select n.zona_horaria into v_zona from public.negocios n where n.id = p_negocio;
  v_hoy := (now() at time zone v_zona)::date;
  -- Del primer día del periodo a las 00:00 hasta el final de hoy, en la hora del negocio.
  v_desde := (v_hoy - (v_dias - 1)) at time zone v_zona;
  v_hasta := (v_hoy + 1) at time zone v_zona;

  with periodo as (
    select r.*, s.nombre as servicio, s.precio,
           coalesce(rc.nombre, rs.nombre) as profesional,
           (r.empieza at time zone v_zona)::date as fecha
      from public.reservas r
      join public.servicios s on s.id = r.servicio_id
      left join public.recursos rc on rc.id = r.recurso_id
      left join public.sesiones se on se.id = r.sesion_id
      left join public.recursos rs on rs.id = se.recurso_id
     where r.negocio_id = p_negocio
       and r.empieza >= v_desde and r.empieza < v_hasta
  ),
  confirmadas as (
    select * from periodo where estado = 'confirmada'
  )
  select jsonb_build_object(
    'dias', v_dias,
    'desde', v_hoy - (v_dias - 1),
    'hasta', v_hoy,
    'reservas', (select count(*) from confirmadas),
    'canceladas', (select count(*) from periodo where estado = 'cancelada'),
    -- Solo lo ya pasado cuenta como facturado.
    'facturado', (select coalesce(sum(precio), 0) from confirmadas where empieza <= now()),
    'clientes_activos', (select count(distinct cliente_id) from confirmadas),
    'clientes_nuevos', (
      select count(*) from public.miembros m
       where m.negocio_id = p_negocio and m.rol = 'cliente' and m.creado >= v_desde and m.creado < v_hasta
    ),
    'proximas', (
      select count(*) from public.reservas r
       where r.negocio_id = p_negocio and r.estado = 'confirmada'
         and r.empieza > now() and r.empieza < now() + interval '7 days'
    ),
    'ocupacion', (
      select jsonb_build_object(
        'sesiones', count(*),
        'plazas', coalesce(sum(se.aforo), 0),
        'ocupadas', coalesce(sum((select count(*) from public.reservas r where r.sesion_id = se.id and r.estado = 'confirmada')), 0)
      )
        from public.sesiones se
       where se.negocio_id = p_negocio and not se.cancelada
         and se.empieza >= v_desde and se.empieza < v_hasta
    ),
    'por_dia', (
      select coalesce(jsonb_agg(jsonb_build_object('fecha', d.fecha, 'reservas', (select count(*) from confirmadas c where c.fecha = d.fecha)) order by d.fecha), '[]'::jsonb)
        from (select (v_hoy - g)::date as fecha from generate_series(0, v_dias - 1) g) d
    ),
    'por_servicio', (
      select coalesce(jsonb_agg(x order by (x ->> 'reservas')::integer desc, x ->> 'nombre'), '[]'::jsonb)
        from (
          select jsonb_build_object('nombre', servicio, 'reservas', count(*),
                                    'facturado', coalesce(sum(precio) filter (where empieza <= now()), 0)) as x
            from confirmadas group by servicio
        ) t
    ),
    'por_profesional', (
      select coalesce(jsonb_agg(x order by (x ->> 'reservas')::integer desc, x ->> 'nombre'), '[]'::jsonb)
        from (
          select jsonb_build_object('nombre', profesional, 'reservas', count(*)) as x
            from confirmadas where profesional is not null group by profesional
        ) t
    ),
    'por_dia_semana', (
      select jsonb_agg(jsonb_build_object('dia', d, 'reservas', (select count(*) from confirmadas c where extract(isodow from c.fecha) = d)) order by d)
        from generate_series(1, 7) d
    )
  ) into v_resultado;

  return v_resultado;
end;
$$;

revoke all on function public.estadisticas_negocio(uuid, integer) from public, anon;
grant execute on function public.estadisticas_negocio(uuid, integer) to authenticated;
