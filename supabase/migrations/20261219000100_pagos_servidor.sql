-- ===========================================================================
-- Permisos de lectura para el servidor (rol service_role, clave secreta).
--
-- En este proyecto de Supabase las tablas nuevas no dan permisos al rol
-- service_role por defecto, así que se dan aquí, solo los que hacen falta:
-- la web lee el pago con su reserva, su servicio y su negocio para crear la
-- sesión de Stripe Checkout. Todo lo que escribe va por las funciones de
-- 20261219000000_pagos.sql, que ya tienen su permiso de ejecución.
-- ===========================================================================
grant select on public.pagos, public.reservas, public.servicios, public.negocios to service_role;
