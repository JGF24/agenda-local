-- ===========================================================================
-- Cobros con Stripe (modo prueba): pago o señal al reservar.
--
-- Cada servicio dice cómo se cobra:
--   local  · se paga en el negocio (como hasta ahora)
--   senal  · al reservar se paga una señal fija con tarjeta
--   total  · al reservar se paga el precio entero con tarjeta
--
-- Cómo va una reserva con pago:
--   1. reservar_cita / reservar_plaza guardan la reserva y la dejan «pendiente
--      de pago» 35 minutos (pago_pendiente_hasta). Mientras, el hueco o la
--      plaza quedan apartados. Devuelven 'pagar:<id del pago>'.
--   2. La web crea la sesión de Stripe Checkout (caduca a los 31 minutos) y la
--      apunta con la clave secreta (vincular_sesion_pago).
--   3. Cuando Stripe confirma el pago (aviso firmado o vuelta de Checkout, que
--      la web vuelve a comprobar con Stripe), confirmar_pago deja la reserva
--      normal. Lo que decide que un pago es válido es Stripe, nunca el navegador.
--   4. Si nadie paga, la reserva se borra (caducar_reservas_sin_pagar, cada 5
--      minutos) y el hueco vuelve a quedar libre.
--
-- Cancelar una reserva pagada con al menos horas_cancelacion de antelación (o
-- que la cancele el negocio) deja el pago «por devolver» y la web pide la
-- devolución a Stripe. Los importes van siempre en céntimos (enteros).
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Cómo se cobra cada servicio y el plazo para cancelar con devolución
-- ---------------------------------------------------------------------------
alter table public.servicios
  add column cobro text not null default 'local' check (cobro in ('local', 'senal', 'total')),
  -- Señal en céntimos. Stripe no acepta cobros de menos de 50 céntimos.
  add column senal_centimos integer check (senal_centimos between 50 and 99999900),
  add constraint servicios_cobro_valido check (
    cobro = 'local'
    or (cobro = 'total' and precio is not null and precio >= 0.5)
    or (cobro = 'senal' and senal_centimos is not null and (precio is null or senal_centimos <= round(precio * 100)))
  );

alter table public.negocios
  add column horas_cancelacion integer not null default 24 check (horas_cancelacion between 0 and 168);

grant update (horas_cancelacion) on public.negocios to authenticated;

alter table public.reservas
  -- Mientras no es null, la reserva espera el pago y aparta el hueco hasta esa hora.
  add column pago_pendiente_hasta timestamptz;

create index reservas_pendientes_idx on public.reservas (pago_pendiente_hasta) where pago_pendiente_hasta is not null;

-- ---------------------------------------------------------------------------
-- Pagos
-- ---------------------------------------------------------------------------
create type public.estado_pago as enum ('pendiente', 'pagado', 'por_devolver', 'devuelto');

create table public.pagos (
  id bigint generated always as identity primary key,
  -- Si la reserva se borra (no se pagó a tiempo, o el reinicio de la demo), el pago se va con ella.
  reserva_id bigint not null unique references public.reservas (id) on delete cascade,
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  cliente_id uuid not null references public.perfiles (id) on delete cascade,
  concepto text not null check (concepto in ('senal', 'total')),
  importe_centimos integer not null check (importe_centimos >= 50),
  moneda text not null default 'eur' check (moneda = 'eur'),
  estado public.estado_pago not null default 'pendiente',
  -- Sesión de Stripe Checkout (cs_test_...) y su dirección para terminar de pagar.
  stripe_sesion text unique,
  stripe_url text,
  -- Pago de Stripe (pi_...), para devolverlo.
  stripe_pago text,
  creado timestamptz not null default now(),
  pagado_en timestamptz,
  devuelto_en timestamptz
);

create index pagos_negocio_creado_idx on public.pagos (negocio_id, creado desc);
create index pagos_cliente_idx on public.pagos (cliente_id);
create index pagos_stripe_pago_idx on public.pagos (stripe_pago);

alter table public.pagos enable row level security;

create policy "Cada uno ve sus pagos y el equipo los de su negocio"
  on public.pagos for select to authenticated
  using (cliente_id = (select auth.uid()) or public.es_equipo(negocio_id));

-- Nadie escribe pagos directamente: solo estas funciones.
revoke all on public.pagos from anon, authenticated;
grant select on public.pagos to authenticated;

-- ---------------------------------------------------------------------------
-- Después de crear una reserva: si el servicio se cobra al reservar, la deja
-- pendiente de pago y crea el pago. Devuelve 'ok' o 'pagar:<id del pago>'.
-- ---------------------------------------------------------------------------
create function public.preparar_pago(p_reserva bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_importe integer;
  v_pago bigint;
begin
  select r.id, r.negocio_id, r.cliente_id, s.cobro, s.senal_centimos, s.precio
    into v
    from public.reservas r
    join public.servicios s on s.id = r.servicio_id
   where r.id = p_reserva;
  if v.cobro is null or v.cobro = 'local' then
    return 'ok';
  end if;

  v_importe := case v.cobro when 'total' then round(v.precio * 100)::integer else v.senal_centimos end;
  update public.reservas set pago_pendiente_hasta = now() + interval '35 minutes' where id = p_reserva;
  insert into public.pagos (reserva_id, negocio_id, cliente_id, concepto, importe_centimos)
  values (p_reserva, v.negocio_id, v.cliente_id, case v.cobro when 'total' then 'total' else 'senal' end, v_importe)
  returning id into v_pago;
  return 'pagar:' || v_pago;
end;
$$;

revoke all on function public.preparar_pago(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reservar una cita (igual que antes, más el paso del pago).
-- Devuelve 'ok', 'pagar:<id>' o el motivo por el que no se puede:
--   sin_sesion, no_existe, hueco_no_valido, ocupado, limite
-- ---------------------------------------------------------------------------
create or replace function public.reservar_cita(p_servicio bigint, p_empieza timestamptz, p_recurso bigint default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_servicio record;
  v_recurso bigint;
  v_reserva bigint;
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
    values (v_servicio.negocio_id, p_servicio, v_usuario, v_recurso, p_empieza, p_empieza + make_interval(mins => v_servicio.duracion))
    returning id into v_reserva;
  exception when exclusion_violation then
    return 'ocupado';
  end;
  return public.preparar_pago(v_reserva);
end;
$$;

-- ---------------------------------------------------------------------------
-- Reservar una plaza en una clase (igual que antes, más el paso del pago).
-- ---------------------------------------------------------------------------
create or replace function public.reservar_plaza(p_sesion bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_sesion record;
  v_ocupadas integer;
  v_reserva bigint;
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
          v_sesion.empieza + make_interval(mins => v_sesion.duracion_min))
  returning id into v_reserva;
  return public.preparar_pago(v_reserva);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancelar una reserva: la propia, o cualquiera del negocio si eres del equipo.
-- Devuelve 'ok', 'devolver:<id del pago>' (la web pide la devolución a Stripe),
-- 'sin_devolucion' (pagada y cancelada fuera de plazo por el cliente) o:
--   sin_sesion, no_existe, pasada
-- ---------------------------------------------------------------------------
create or replace function public.cancelar_reserva(p_reserva bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_usuario uuid := (select auth.uid());
  v_reserva record;
  v_pago record;
  v_es_equipo boolean;
begin
  if v_usuario is null then
    return 'sin_sesion';
  end if;

  -- Siempre se bloquea primero el pago y después la reserva (igual que
  -- confirmar_pago), para que dos llamadas a la vez no se esperen la una a la otra.
  select p.id, p.estado into v_pago from public.pagos p where p.reserva_id = p_reserva for update;

  select r.id, r.negocio_id, r.cliente_id, r.empieza, n.horas_cancelacion
    into v_reserva
    from public.reservas r
    join public.negocios n on n.id = r.negocio_id
   where r.id = p_reserva and r.estado = 'confirmada'
     for update of r;
  v_es_equipo := found and public.es_equipo(v_reserva.negocio_id);
  if not found or (v_reserva.cliente_id <> v_usuario and not v_es_equipo) then
    return 'no_existe';
  end if;
  if v_reserva.empieza <= now() then
    return 'pasada';
  end if;

  -- Si se estaba pagando, pago_pendiente_hasta se deja: la tarea de cada 5
  -- minutos la borra cuando caduque (y un pago que llegue tarde se devuelve).
  update public.reservas set estado = 'cancelada', cancelada_en = now() where id = p_reserva;

  if v_pago.id is null or v_pago.estado <> 'pagado' then
    -- Sin pago, o con el pago a medias: la web caduca la sesión de Stripe.
    return 'ok';
  end if;
  -- Si cancela el negocio se devuelve siempre; si cancela el cliente, solo con antelación.
  if (v_es_equipo and v_reserva.cliente_id <> v_usuario)
     or v_reserva.empieza - now() >= make_interval(hours => v_reserva.horas_cancelacion) then
    update public.pagos set estado = 'por_devolver' where id = v_pago.id;
    return 'devolver:' || v_pago.id;
  end if;
  return 'sin_devolucion';
end;
$$;

-- ---------------------------------------------------------------------------
-- Lo que hace la web con la clave secreta (rol service_role): nadie con
-- sesión normal puede llamar a estas funciones.
-- ---------------------------------------------------------------------------

-- Apunta la sesión de Stripe Checkout creada para un pago pendiente.
create function public.vincular_sesion_pago(p_pago bigint, p_sesion text, p_url text)
returns text
language sql
security definer
set search_path = ''
as $$
  with cambiado as (
    update public.pagos set stripe_sesion = p_sesion, stripe_url = p_url
     where id = p_pago and estado = 'pendiente' and stripe_sesion is null
    returning 1
  )
  select case when exists (select 1 from cambiado) then 'ok' else 'no_existe' end;
$$;

-- Stripe confirma que se ha pagado. Se puede llamar varias veces (el aviso y la
-- vuelta de Checkout llegan los dos). Devuelve:
--   ok, ya (ya estaba pagado), devuelto (ya se devolvió),
--   importe (no cuadra: no se confirma y hay que devolverlo),
--   no_existe (la reserva caducó o no es de esa sesión: hay que devolverlo),
--   devolver (la reserva se canceló mientras se pagaba, o la devolución está
--   pendiente de un intento anterior: hay que devolverlo)
create function public.confirmar_pago(p_pago bigint, p_sesion text, p_stripe_pago text, p_importe integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pago record;
  v_estado_reserva public.estado_reserva;
begin
  select p.id, p.reserva_id, p.estado, p.importe_centimos
    into v_pago
    from public.pagos p
   where p.id = p_pago and p.stripe_sesion = p_sesion
     for update;
  if not found then
    return 'no_existe';
  end if;
  if v_pago.estado = 'pagado' then
    return 'ya';
  elsif v_pago.estado = 'devuelto' then
    return 'devuelto';
  elsif v_pago.estado = 'por_devolver' then
    return 'devolver';
  end if;
  if p_importe is distinct from v_pago.importe_centimos then
    return 'importe';
  end if;

  select r.estado into v_estado_reserva from public.reservas r where r.id = v_pago.reserva_id for update;
  if v_estado_reserva = 'cancelada' then
    update public.pagos set estado = 'por_devolver', stripe_pago = p_stripe_pago, pagado_en = now() where id = p_pago;
    return 'devolver';
  end if;

  update public.pagos set estado = 'pagado', stripe_pago = p_stripe_pago, pagado_en = now() where id = p_pago;
  update public.reservas set pago_pendiente_hasta = null where id = v_pago.reserva_id;
  return 'ok';
end;
$$;

-- La sesión de Stripe caducó sin pagar: se suelta el hueco (si seguía pendiente).
create function public.caducar_pago(p_sesion text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserva bigint;
begin
  select p.reserva_id into v_reserva from public.pagos p where p.stripe_sesion = p_sesion and p.estado = 'pendiente' for update;
  if v_reserva is null then
    return 'no_existe';
  end if;
  -- Borrar la reserva borra también el pago pendiente.
  delete from public.reservas where id = v_reserva;
  return 'ok';
end;
$$;

-- Stripe ha hecho la devolución.
create function public.marcar_devuelto(p_stripe_pago text)
returns text
language sql
security definer
set search_path = ''
as $$
  with cambiado as (
    update public.pagos set estado = 'devuelto', devuelto_en = now()
     where stripe_pago = p_stripe_pago and estado in ('pagado', 'por_devolver')
    returning 1
  )
  select case when exists (select 1 from cambiado) then 'ok' else 'no_existe' end;
$$;

revoke all on function public.vincular_sesion_pago(bigint, text, text) from public, anon, authenticated;
revoke all on function public.confirmar_pago(bigint, text, text, integer) from public, anon, authenticated;
revoke all on function public.caducar_pago(text) from public, anon, authenticated;
revoke all on function public.marcar_devuelto(text) from public, anon, authenticated;
grant execute on function public.vincular_sesion_pago(bigint, text, text) to service_role;
grant execute on function public.confirmar_pago(bigint, text, text, integer) to service_role;
grant execute on function public.caducar_pago(text) to service_role;
grant execute on function public.marcar_devuelto(text) to service_role;

-- ---------------------------------------------------------------------------
-- El cliente vuelve de Checkout sin pagar: suelta su reserva pendiente.
-- La web caduca antes la sesión de Stripe, para que ya no se pueda pagar.
-- ---------------------------------------------------------------------------
create function public.soltar_reserva_sin_pagar(p_pago bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserva bigint;
begin
  -- Con el pago bloqueado: si Stripe lo confirma a la vez, una de las dos espera
  -- y la otra ya no lo encuentra pendiente.
  select p.reserva_id into v_reserva
    from public.pagos p
   where p.id = p_pago and p.estado = 'pendiente' and p.cliente_id = (select auth.uid())
     for update;
  if v_reserva is null then
    return 'no_existe';
  end if;
  delete from public.reservas where id = v_reserva;
  return 'ok';
end;
$$;

revoke all on function public.soltar_reserva_sin_pagar(bigint) from public, anon;
grant execute on function public.soltar_reserva_sin_pagar(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- Cada 5 minutos: las reservas que nadie pagó a tiempo se borran y el hueco
-- queda libre. La sesión de Stripe caduca antes (31 min) que la reserva (35).
-- ---------------------------------------------------------------------------
create function public.caducar_reservas_sin_pagar()
returns integer
language sql
security definer
set search_path = ''
as $$
  with caducados as (
    -- Primero los pagos (mismo orden de bloqueo que confirmar_pago); los que se
    -- estén confirmando justo ahora se saltan y se miran en la siguiente vuelta.
    select p.reserva_id
      from public.pagos p
      join public.reservas r on r.id = p.reserva_id
     where p.estado = 'pendiente' and r.pago_pendiente_hasta < now()
       for update of p skip locked
  ),
  borradas as (
    delete from public.reservas where id in (select reserva_id from caducados)
    returning 1
  )
  select count(*)::integer from borradas;
$$;

revoke all on function public.caducar_reservas_sin_pagar() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('caducar-reservas-sin-pagar', '*/5 * * * *', 'select public.caducar_reservas_sin_pagar()');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Demo: algunos servicios se cobran al reservar, para probarlo con la tarjeta
-- de prueba de Stripe (4242 4242 4242 4242).
-- ---------------------------------------------------------------------------
update public.servicios s set cobro = 'senal', senal_centimos = x.senal
  from public.negocios n,
       (values ('lua-estudio', 'Mechas balayage', 2000),
               ('lua-estudio', 'Alisado de keratina', 3000),
               ('lua-estudio', 'Peinado / recogido', 1000),
               ('talleres-rodas', 'Revisión oficial', 3000)) as x (negocio, servicio, senal)
 where n.id = s.negocio_id and n.slug = x.negocio and s.nombre = x.servicio;

update public.servicios s set cobro = 'total'
  from public.negocios n
 where n.id = s.negocio_id and n.slug = 'fisiomar' and s.nombre = 'Primera visita y valoración';
