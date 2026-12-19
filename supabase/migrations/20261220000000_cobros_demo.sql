-- ---------------------------------------------------------------------------
-- Cobros inventados en la demo.
--
-- Las citas pasadas de los servicios con señal o pago al reservar quedan como
-- pagadas (o devueltas, si se cancelaron), para que la pestaña «Cobros» del
-- dueño no esté vacía. Solo citas pasadas y nunca del cliente de la demo: así
-- nadie puede cancelar una de ellas y pedir a Stripe una devolución de un pago
-- que no existe. No llevan ids de Stripe.
-- ---------------------------------------------------------------------------
create function public.rellenar_pagos_demo()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_creados integer;
begin
  if (select auth.uid()) is not null then
    raise exception 'La demo solo se rellena desde el servidor' using errcode = '42501';
  end if;

  insert into public.pagos (reserva_id, negocio_id, cliente_id, concepto, importe_centimos, estado, creado, pagado_en, devuelto_en)
  select r.id, r.negocio_id, r.cliente_id, x.concepto, x.importe,
         case when r.estado = 'cancelada' then 'devuelto'::public.estado_pago else 'pagado' end,
         r.creada, r.creada + interval '2 minutes',
         case when r.estado = 'cancelada' then coalesce(r.cancelada_en, r.creada) + interval '1 minute' end
    from public.reservas r
    join public.negocios n on n.id = r.negocio_id and n.demo
    join public.servicios s on s.id = r.servicio_id
   cross join lateral (
     select case s.cobro when 'senal' then 'senal' else 'total' end as concepto,
            case s.cobro when 'senal' then s.senal_centimos else round(s.precio * 100)::integer end as importe
   ) x
   where s.cobro in ('senal', 'total')
     and x.importe >= 50
     and r.empieza < now()
     and r.cliente_id <> 'de000000-0000-4000-8000-000000000002'
  on conflict (reserva_id) do nothing;

  get diagnostics v_creados = row_count;
  return v_creados;
end;
$$;

revoke all on function public.rellenar_pagos_demo() from public, anon, authenticated;

select public.rellenar_pagos_demo();

-- El reinicio de cada noche también vuelve a poner los cobros.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('reiniciar-demo', '30 3 * * *', 'select public.rellenar_demo(); select public.rellenar_pagos_demo()');
  end if;
end;
$$;
