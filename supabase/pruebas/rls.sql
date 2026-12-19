-- Pruebas de las reglas de seguridad (RLS) y de las funciones de la base de datos.
-- Se ejecutan con herramientas/probar-base.sh sobre una base de datos vacía.
-- Cada bloque cambia de usuario con «como(...)» y comprueba lo que puede ver y hacer.
-- Si algo falla, el script se para con el mensaje del bloque.

\set ON_ERROR_STOP on

-- Usuarios de prueba (el trigger les crea el perfil).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000a1', 'ana@ejemplo.com', '{"nombre":"Ana Dueña"}'),
  ('00000000-0000-4000-8000-0000000000b2', 'bea@ejemplo.com', '{"nombre":"Bea Empleada"}'),
  ('00000000-0000-4000-8000-0000000000c3', 'carla@ejemplo.com', '{"nombre":"Carla Clienta"}'),
  ('00000000-0000-4000-8000-0000000000d4', 'dani@ejemplo.com', '{"nombre":"Dani Otro"}');
update auth.users set email_confirmed_at = now();
-- Alguien que se ha registrado con el email de Bea... sin poder confirmarlo.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000e5', 'bea@ejemplo.com');

create function pg_temp.como(p_usuario text) returns void language plpgsql as $$
begin
  if p_usuario is null then
    perform set_config('request.jwt.claim.sub', '', false);
    execute 'set role anon';
  else
    perform set_config('request.jwt.claim.sub', p_usuario, false);
    execute 'set role authenticated';
  end if;
end $$;

create function pg_temp.comprobar(p_ok boolean, p_mensaje text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FALLA: %', p_mensaje; end if;
  raise notice 'ok: %', p_mensaje;
end $$;

-- Ana crea su negocio y queda como dueña.
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
select set_config('pruebas.negocio', public.crear_negocio('Barbería Ana', 'barberia-ana', 'peluqueria')::text, false);
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.negocio')::uuid) = 'duenio', 'quien crea un negocio queda como dueño');
select pg_temp.comprobar((select count(*) from public.negocios where slug = 'barberia-ana') = 1, 'el dueño ve su negocio aunque no esté publicado');

-- Ana añade a Bea como empleada (por su email) y un servicio.
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, ' Bea@Ejemplo.com ') = 'invitado', 'el dueño invita a alguien por su email');
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'nadie@ejemplo.com') = 'invitado', 'invitar a un email sin cuenta contesta lo mismo (no dice si existe)');
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'ana@ejemplo.com') = 'tu_mismo', 'el dueño no se añade a sí mismo');
select pg_temp.comprobar(not exists (select 1 from public.perfiles where id = '00000000-0000-4000-8000-0000000000b2'), 'mientras no acepta, el dueño no ve el perfil de la invitada');
select pg_temp.comprobar((select count(*) from public.invitaciones where negocio_id = current_setting('pruebas.negocio')::uuid) = 2, 'el dueño ve sus invitaciones pendientes');
do $$ begin
  insert into public.invitaciones (negocio_id, email) values (current_setting('pruebas.negocio')::uuid, 'otra@ejemplo.com');
  raise exception 'FALLA: se ha creado una invitación sin anadir_empleado';
exception when insufficient_privilege then
  raise notice 'ok: las invitaciones solo se crean con anadir_empleado';
end $$;
-- Dani no ve invitaciones ajenas ni puede aceptarlas.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar((select count(*) from public.invitaciones) = 0 and (select count(*) from public.mis_invitaciones()) = 0, 'nadie ve invitaciones que no son suyas');
select pg_temp.comprobar(public.aceptar_invitacion((select min(id) from public.invitaciones i)) = 'no_existe'
  and public.aceptar_invitacion(1) = 'no_existe', 'nadie acepta una invitación que no es suya');
-- Quien se registró con el email de Bea sin confirmarlo no ve ni acepta su invitación.
select pg_temp.como('00000000-0000-4000-8000-0000000000e5');
select pg_temp.comprobar(not exists (select 1 from public.mis_invitaciones()) and (select count(*) from public.invitaciones) = 0,
  'sin confirmar el email no se ven las invitaciones a ese email');
select pg_temp.comprobar(public.aceptar_invitacion(1) = 'no_existe', 'sin confirmar el email no se acepta la invitación');
-- Bea ve su invitación y la acepta.
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar((select negocio from public.mis_invitaciones()) = 'Barbería Ana', 'la invitada ve su invitación con el nombre del negocio');
select pg_temp.comprobar(public.aceptar_invitacion((select id from public.mis_invitaciones())) = 'ok', 'la invitada acepta la invitación');
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.negocio')::uuid) = 'empleado', 'al aceptar queda como empleada');
select pg_temp.comprobar(not exists (select 1 from public.mis_invitaciones()), 'la invitación aceptada desaparece');
select pg_temp.comprobar(current_setting('agenda.aceptando', true) is distinct from 'si', 'después de aceptar no queda abierta la puerta a cambiarse el papel');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'bea@ejemplo.com') = 'ya_es', 'invitar a alguien que ya es del equipo no la duplica');
select pg_temp.comprobar(exists (select 1 from public.perfiles where id = '00000000-0000-4000-8000-0000000000b2'), 'cuando acepta, el dueño ve su perfil');
delete from public.invitaciones where email = 'nadie@ejemplo.com';
select pg_temp.comprobar(not exists (select 1 from public.invitaciones where negocio_id = current_setting('pruebas.negocio')::uuid), 'el dueño retira una invitación');
do $$ begin
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (current_setting('pruebas.negocio')::uuid, '00000000-0000-4000-8000-0000000000d4', 'empleado');
  raise exception 'FALLA: el dueño ha metido a alguien en su negocio por su id';
exception when insufficient_privilege then
  raise notice 'ok: el dueño no mete a nadie en su negocio por su id (vería su perfil)';
end $$;
insert into public.servicios (negocio_id, nombre, precio, duracion_min)
values (current_setting('pruebas.negocio')::uuid, 'Corte', 15, 30);
select pg_temp.comprobar((select count(*) from public.servicios where negocio_id = current_setting('pruebas.negocio')::uuid) = 1, 'el dueño añade servicios');

-- Ana no puede quitarse a sí misma de dueña.
do $$ begin
  update public.miembros set rol = 'cliente' where usuario_id = '00000000-0000-4000-8000-0000000000a1';
  raise exception 'FALLA: el dueño ha podido cambiar su propio papel';
exception when raise_exception then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: el dueño no puede cambiar su propio papel';
end $$;

-- El público no ve un negocio sin publicar, ni sus servicios.
select pg_temp.como(null);
select pg_temp.comprobar((select count(*) from public.negocios where slug = 'barberia-ana') = 0, 'el público no ve negocios sin publicar');
select pg_temp.comprobar((select count(*) from public.servicios where negocio_id = current_setting('pruebas.negocio')::uuid) = 0, 'el público no ve servicios de negocios sin publicar');
select pg_temp.comprobar((select count(*) from public.negocios where demo) = 4, 'el público ve los 4 negocios de la demo');
select pg_temp.comprobar((select count(*) from public.servicios s join public.negocios n on n.id = s.negocio_id where n.slug = 'lua-estudio') = 10, 'el público ve el catálogo de un negocio publicado');
do $$ begin
  perform 1 from public.miembros;
  raise exception 'FALLA: el público puede leer miembros';
exception when insufficient_privilege then
  raise notice 'ok: el público no puede leer miembros';
end $$;
do $$ begin
  perform 1 from public.perfiles;
  raise exception 'FALLA: el público puede leer perfiles';
exception when insufficient_privilege then
  raise notice 'ok: el público no puede leer perfiles';
end $$;

-- Bea (empleada) ve el negocio y a los miembros, pero no puede cambiar el catálogo.
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar((select count(*) from public.miembros where negocio_id = current_setting('pruebas.negocio')::uuid) = 2, 'el empleado ve a los miembros de su negocio');
update public.servicios set precio = 1 where negocio_id = current_setting('pruebas.negocio')::uuid;
select pg_temp.comprobar((select precio from public.servicios where negocio_id = current_setting('pruebas.negocio')::uuid) = 15, 'el empleado no cambia precios');
update public.negocios set publicado = true where id = current_setting('pruebas.negocio')::uuid;
select pg_temp.comprobar((select not publicado from public.negocios where id = current_setting('pruebas.negocio')::uuid), 'el empleado no publica el negocio');

-- Agenda Local aprueba el negocio y Ana lo publica.
reset role;
update public.negocios set aprobado = true where id = current_setting('pruebas.negocio')::uuid;
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
update public.negocios set publicado = true where id = current_setting('pruebas.negocio')::uuid;
do $$ begin
  update public.negocios set demo = true where id = current_setting('pruebas.negocio')::uuid;
  raise exception 'FALLA: el dueño ha podido marcar su negocio como demo';
exception when insufficient_privilege then
  raise notice 'ok: el dueño no puede cambiar la marca de demo';
end $$;

-- Carla se hace clienta. Ve su fila, no la de los demás.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select public.hacerse_cliente(current_setting('pruebas.negocio')::uuid);
select public.hacerse_cliente(current_setting('pruebas.negocio')::uuid); -- dos veces no duplica
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.negocio')::uuid) = 'cliente', 'hacerse cliente da el papel de cliente');
select pg_temp.comprobar((select count(*) from public.miembros) = 1, 'un cliente solo ve su propia fila de miembro');
select pg_temp.comprobar((select count(*) from public.perfiles) = 1, 'un cliente solo ve su perfil');
do $$ begin
  insert into public.miembros (negocio_id, usuario_id, rol)
  values (current_setting('pruebas.negocio')::uuid, '00000000-0000-4000-8000-0000000000d4', 'empleado');
  raise exception 'FALLA: un cliente ha podido añadir miembros';
exception when others then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: un cliente no añade miembros';
end $$;
do $$ begin
  update public.perfiles set email = 'otro@ejemplo.com' where id = '00000000-0000-4000-8000-0000000000c3';
  raise exception 'FALLA: se ha podido cambiar el email del perfil';
exception when raise_exception then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: nadie cambia su email desde la web';
end $$;
update public.perfiles set telefono = '600111222' where id = '00000000-0000-4000-8000-0000000000c3';
select pg_temp.comprobar((select telefono from public.perfiles) = '600111222', 'cada uno cambia su teléfono');

-- El equipo de Ana ve el perfil de su clienta; Dani, de fuera, no ve nada.
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar((select count(*) from public.perfiles) = 3, 'el equipo ve los perfiles de los miembros de su negocio');
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar((select count(*) from public.perfiles) = 1, 'alguien de fuera solo ve su propio perfil');
select pg_temp.comprobar((select count(*) from public.miembros) = 0, 'alguien de fuera no ve miembros');
update public.servicios set precio = 0;
select pg_temp.comprobar((select count(*) from public.servicios where precio = 0) = 0, 'alguien de fuera no cambia servicios');

-- Dani no puede asignar un recurso de otro negocio a un servicio suyo.
select set_config('pruebas.otro', public.crear_negocio('Peluquería Dani', 'pelu-dani')::text, false);
insert into public.servicios (negocio_id, nombre) values (current_setting('pruebas.otro')::uuid, 'Corte');
do $$ begin
  insert into public.servicios_recursos (servicio_id, recurso_id)
  select s.id, r.id from public.servicios s, public.recursos r
   where s.negocio_id = current_setting('pruebas.otro')::uuid and r.nombre = 'Uxía' limit 1;
  raise exception 'FALLA: se ha asignado un recurso de otro negocio';
exception when insufficient_privilege then
  raise notice 'ok: no se mezclan recursos de negocios distintos';
end $$;

-- ===========================================================================
-- Reservas
-- ===========================================================================
reset role;
-- La demo viene con reservas inventadas; para probar las reglas con calma, se vacía.
delete from public.reservas r using public.negocios n where n.id = r.negocio_id and n.demo;
-- Un martes dentro de 1 a 2 semanas (Lúa Estudio abre los martes de 9:30 a 14:00 y de 16:00 a 20:00).
select set_config('pruebas.martes', (current_date + 7 + ((2 - extract(isodow from current_date)::int + 7) % 7))::text, false);
select set_config('pruebas.lua', 'a9e1c1a0-0000-4000-8000-000000000001', false);
create function pg_temp.servicio(p_negocio text, p_nombre text) returns bigint language sql as $$
  select id from public.servicios where negocio_id = p_negocio::uuid and nombre = p_nombre
$$;
create function pg_temp.recurso(p_negocio text, p_nombre text) returns bigint language sql as $$
  select id from public.recursos where negocio_id = p_negocio::uuid and nombre = p_nombre
$$;
create function pg_temp.a_las(p_hora text) returns timestamptz language sql as $$
  select (current_setting('pruebas.martes')::date + p_hora::time) at time zone 'Europe/Madrid'
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;
-- Bea pasa a ser del equipo de Lúa Estudio (la demo no tiene dueño: se hace sin usuario).
insert into public.miembros (negocio_id, usuario_id, rol)
values (current_setting('pruebas.lua')::uuid, '00000000-0000-4000-8000-0000000000b2', 'empleado');

-- Huecos: los ve cualquiera.
select pg_temp.como(null);
select pg_temp.comprobar(
  (select min(empieza) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)) = pg_temp.a_las('09:30'),
  'el primer hueco del martes es a la hora de abrir');
select pg_temp.comprobar(
  (select max(empieza) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)) = pg_temp.a_las('19:15'),
  'el último hueco deja sitio para los 45 minutos antes de cerrar');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)
               where empieza > pg_temp.a_las('13:15') and empieza < pg_temp.a_las('16:00')),
  'no hay huecos en el cierre de mediodía');
select pg_temp.comprobar(
  (select count(distinct recurso) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)) = 3,
  'un servicio sin profesionales asignados lo hace cualquiera del equipo');
select pg_temp.comprobar(
  (select array_agg(distinct recurso) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Mechas balayage'), current_setting('pruebas.martes')::date)) = array['Uxía'],
  'un servicio con profesional asignado solo lo hace ese profesional');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date - 1)),
  'un día cerrado no tiene huecos');

select pg_temp.comprobar(
  (select array_agg(distinct recurso) from public.huecos_libres(pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000003', 'Montaje de neumáticos'), current_setting('pruebas.martes')::date)) = array['Manuel'],
  'en el taller la cita la atiende el mecánico asignado, no el elevador');

-- Sin sesión no se reserva.
do $$ begin
  perform public.reservar_cita(1, now());
  raise exception 'FALLA: el público ha podido llamar a reservar_cita';
exception when insufficient_privilege then
  raise notice 'ok: sin sesión no se puede reservar';
end $$;

-- Carla reserva con Uxía a las 10:00.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), pg_temp.a_las('10:00'), pg_temp.recurso(current_setting('pruebas.lua'), 'Uxía')) = 'ok',
  'una clienta reserva una cita libre');
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.lua')::uuid) = 'cliente', 'al reservar se queda como clienta del negocio');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)
               where recurso = 'Uxía' and empieza > pg_temp.a_las('09:15') and empieza < pg_temp.a_las('10:45')),
  'los huecos de Uxía que se solapan con la cita desaparecen');

-- Dani intenta el mismo hueco con Uxía, y huecos que no valen.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), pg_temp.a_las('10:15'), pg_temp.recurso(current_setting('pruebas.lua'), 'Uxía')) = 'hueco_no_valido',
  'no se reserva un profesional que ya está ocupado');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), pg_temp.a_las('15:00')) = 'hueco_no_valido',
  'no se reserva con el negocio cerrado');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), pg_temp.a_las('10:05')) = 'hueco_no_valido',
  'no se reserva a una hora que no es de los huecos');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), now() - interval '1 day') = 'hueco_no_valido',
  'no se reserva en el pasado');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Bono 5 sesiones'), pg_temp.a_las('10:00')) = 'no_existe',
  'no se reserva un servicio que no es reservable');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), pg_temp.a_las('10:00')) = 'ok',
  'sin elegir profesional se asigna uno libre');
select pg_temp.comprobar(
  (select r.nombre from public.reservas x join public.recursos r on r.id = x.recurso_id) <> 'Uxía',
  'el profesional asignado no es el que ya estaba ocupado');
do $$ begin
  insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina)
  values (current_setting('pruebas.lua')::uuid, 1, '00000000-0000-4000-8000-0000000000d4', 1, now() + interval '1 day', now() + interval '25 hours');
  raise exception 'FALLA: se ha podido escribir una reserva sin pasar por las funciones';
exception when insufficient_privilege then
  raise notice 'ok: las reservas solo se crean con las funciones';
end $$;

-- Aunque dos peticiones pasen la comprobación a la vez, la tabla no deja dos citas solapadas.
reset role;
do $$ begin
  insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina)
  select current_setting('pruebas.lua')::uuid, pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'),
         '00000000-0000-4000-8000-0000000000d4', pg_temp.recurso(current_setting('pruebas.lua'), 'Uxía'),
         pg_temp.a_las('10:30'), pg_temp.a_las('11:15');
  raise exception 'FALLA: la tabla ha aceptado dos citas solapadas';
exception when exclusion_violation then
  raise notice 'ok: la base de datos impide dos citas solapadas del mismo profesional';
end $$;

-- Quién ve qué.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar((select count(*) from public.reservas) = 1, 'una clienta solo ve sus reservas');
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar((select count(*) from public.reservas where negocio_id = current_setting('pruebas.lua')::uuid) = 2, 'el equipo ve todas las reservas de su negocio');
select pg_temp.comprobar((select count(*) from public.perfiles where id = '00000000-0000-4000-8000-0000000000d4') = 1, 'el equipo ve los datos de quien ha reservado');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
select pg_temp.comprobar((select count(*) from public.reservas) = 0, 'el dueño de otro negocio no ve estas reservas');
select pg_temp.como(null);
do $$ begin
  perform 1 from public.reservas;
  raise exception 'FALLA: el público puede leer reservas';
exception when insufficient_privilege then
  raise notice 'ok: el público no puede leer reservas';
end $$;

-- Cancelar.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select set_config('pruebas.cita_carla', (select id::text from public.reservas where estado = 'confirmada'), false);
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(public.cancelar_reserva(current_setting('pruebas.cita_carla')::bigint) = 'no_existe', 'nadie cancela la reserva de otra persona');
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar(
  public.cancelar_reserva((select id from public.reservas where cliente_id = '00000000-0000-4000-8000-0000000000d4' and estado = 'confirmada')) = 'ok',
  'el equipo cancela una reserva de su negocio');
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(public.cancelar_reserva(current_setting('pruebas.cita_carla')::bigint) = 'ok', 'cada uno cancela su propia reserva');
select pg_temp.comprobar(public.cancelar_reserva(current_setting('pruebas.cita_carla')::bigint) = 'no_existe', 'una reserva cancelada no se cancela dos veces');
select pg_temp.comprobar(
  exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date)
           where recurso = 'Uxía' and empieza = pg_temp.a_las('10:00')),
  'al cancelar, el hueco vuelve a estar libre');

-- Clases con aforo (Forja Gym).
select pg_temp.como(null);
select pg_temp.comprobar(
  (select count(*) from public.sesiones_con_plazas('a9e1c1a0-0000-4000-8000-000000000004', 7)) > 0,
  'el público ve las próximas clases con sus plazas');
reset role;
select set_config('pruebas.sesion', (select id::text from public.sesiones where empieza > now() + interval '1 day' order by empieza limit 1), false);
update public.sesiones set aforo = 1 where id = current_setting('pruebas.sesion')::bigint;
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(public.reservar_plaza(current_setting('pruebas.sesion')::bigint) = 'ok', 'se reserva una plaza libre');
select pg_temp.comprobar(public.reservar_plaza(current_setting('pruebas.sesion')::bigint) = 'ya_reservada', 'no se reserva dos veces la misma clase');
select pg_temp.comprobar(
  (select reservada and ocupadas = 1 from public.sesiones_con_plazas('a9e1c1a0-0000-4000-8000-000000000004', 31) where id = current_setting('pruebas.sesion')::bigint),
  'la clase sale como reservada y con la plaza ocupada');
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(public.reservar_plaza(current_setting('pruebas.sesion')::bigint) = 'completa', 'no se pasa del aforo');
reset role;
update public.sesiones set cancelada = true where id = current_setting('pruebas.sesion')::bigint;
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(public.reservar_plaza(current_setting('pruebas.sesion')::bigint) = 'cancelada', 'no se reserva una clase cancelada');

-- Límite de 5 reservas pendientes por persona y negocio.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(
  (select array_agg(public.reservar_cita(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte caballero'), pg_temp.a_las(h)) order by h)
     from unnest(array['16:00', '16:30', '17:00', '17:30', '18:00', '18:30']) as h)
  = array['ok', 'ok', 'ok', 'ok', 'ok', 'limite'],
  'nadie acapara la agenda: como mucho 5 reservas pendientes por negocio');

-- Generar sesiones: solo el dueño y solo en su negocio.
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
do $$ begin
  perform public.generar_sesiones(14, 'a9e1c1a0-0000-4000-8000-000000000004');
  raise exception 'FALLA: se han generado sesiones de un negocio ajeno';
exception when raise_exception then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: nadie genera sesiones de un negocio que no es suyo';
end $$;

-- ---------------------------------------------------------------------------
-- Panel del negocio
-- ---------------------------------------------------------------------------

-- Equipo: solo el dueño añade gente, y solo cambia el papel o si está activo.
select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'dani@ejemplo.com') = 'sin_permiso', 'un empleado no añade gente al equipo');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
update public.miembros set activo = false where negocio_id = current_setting('pruebas.negocio')::uuid and usuario_id = '00000000-0000-4000-8000-0000000000b2';
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'bea@ejemplo.com') = 'ok', 'volver a añadir a alguien dado de baja lo reactiva');
do $$ begin
  update public.miembros set rol = 'empleado'
   where negocio_id = current_setting('pruebas.negocio')::uuid and usuario_id = '00000000-0000-4000-8000-0000000000c3';
  raise exception 'FALLA: el dueño ha pasado a una clienta al equipo sin invitarla';
exception when raise_exception then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: una clienta solo entra en el equipo aceptando una invitación';
end $$;
select pg_temp.comprobar(public.anadir_empleado(current_setting('pruebas.negocio')::uuid, 'carla@ejemplo.com') = 'invitado', 'se invita a una clienta al equipo');
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(public.aceptar_invitacion((select id from public.mis_invitaciones())) = 'ok', 'la clienta acepta la invitación');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.negocio')::uuid) = 'duenio' and
  (select rol from public.miembros where negocio_id = current_setting('pruebas.negocio')::uuid and usuario_id = '00000000-0000-4000-8000-0000000000c3') = 'empleado',
  'la clienta queda como empleada');
do $$ begin
  update public.miembros set usuario_id = '00000000-0000-4000-8000-0000000000d4'
   where negocio_id = current_setting('pruebas.negocio')::uuid and usuario_id = '00000000-0000-4000-8000-0000000000c3';
  raise exception 'FALLA: el dueño ha cambiado a quién pertenece una fila de miembro';
exception when insufficient_privilege then
  raise notice 'ok: el dueño solo cambia el papel y el alta de sus miembros';
end $$;

-- Horario: los tramos de un día no se solapan.
insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra)
values (current_setting('pruebas.negocio')::uuid, 1, '09:00', '14:00'), (current_setting('pruebas.negocio')::uuid, 1, '16:00', '20:00');
do $$ begin
  insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra)
  values (current_setting('pruebas.negocio')::uuid, 1, '13:00', '17:00');
  raise exception 'FALLA: se han guardado dos tramos que se pisan';
exception when exclusion_violation then
  raise notice 'ok: dos tramos del mismo día no se pisan';
end $$;
insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra)
values (current_setting('pruebas.negocio')::uuid, 1, '14:00', '15:00');
select pg_temp.comprobar((select count(*) from public.horario_apertura where negocio_id = current_setting('pruebas.negocio')::uuid) = 3,
  'un tramo puede empezar justo cuando acaba otro');

-- Lo que tiene reservas no se borra (se desactiva); lo que no, sí.
reset role;
do $$ begin
  delete from public.servicios where id = pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado');
  raise exception 'FALLA: se ha borrado un servicio con reservas';
exception when foreign_key_violation then
  raise notice 'ok: un servicio con reservas no se borra';
end $$;
do $$ begin
  delete from public.recursos where id = pg_temp.recurso(current_setting('pruebas.lua'), 'Uxía');
  raise exception 'FALLA: se ha borrado un profesional con reservas';
exception when foreign_key_violation then
  raise notice 'ok: un profesional con reservas no se borra';
end $$;
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
delete from public.servicios where negocio_id = current_setting('pruebas.negocio')::uuid;
select pg_temp.comprobar((select count(*) from public.servicios where negocio_id = current_setting('pruebas.negocio')::uuid) = 0,
  'el dueño borra un servicio sin reservas');

-- Clases: Ana pasa a ser dueña de Forja Gym para probar rehacer_sesiones.
reset role;
insert into public.miembros (negocio_id, usuario_id, rol)
values ('a9e1c1a0-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000a1', 'duenio');
create function pg_temp.sesiones_de(p_clase text) returns bigint language sql as $$
  select count(*) from public.sesiones s join public.servicios sv on sv.id = s.servicio_id
   where sv.negocio_id = 'a9e1c1a0-0000-4000-8000-000000000004' and sv.nombre = p_clase and s.empieza > now()
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
do $$ begin
  perform public.rehacer_sesiones('a9e1c1a0-0000-4000-8000-000000000004');
  raise exception 'FALLA: alguien de fuera ha rehecho las clases de un negocio';
exception when raise_exception then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: solo el dueño rehace las clases de su negocio';
end $$;

select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
-- Carla tiene plaza en una sesión de Boxeo; se quita el Boxeo del horario.
reset role;
select set_config('pruebas.boxeo', (
  select s.id::text from public.sesiones s join public.servicios sv on sv.id = s.servicio_id
   where sv.nombre = 'Boxeo' and s.empieza > now() + interval '1 hour' order by s.empieza limit 1), false);
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(public.reservar_plaza(current_setting('pruebas.boxeo')::bigint) = 'ok', 'se reserva una plaza de Boxeo');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
delete from public.horario_clases where servicio_id = pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000004', 'Boxeo');
select public.rehacer_sesiones('a9e1c1a0-0000-4000-8000-000000000004');
select pg_temp.comprobar(pg_temp.sesiones_de('Boxeo') = 1, 'al quitar una clase del horario se borran sus sesiones vacías y se queda la que tiene reservas');

-- Una clase nueva en el horario crea sus sesiones; cambiar el aforo lo cambia en las próximas.
insert into public.horario_clases (negocio_id, servicio_id, dia_semana, hora)
select 'a9e1c1a0-0000-4000-8000-000000000004', pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000004', 'Pilates'), d, '21:00'
  from generate_series(1, 7) d;
update public.servicios set aforo = 7 where id = pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000004', 'Pilates');
select public.rehacer_sesiones('a9e1c1a0-0000-4000-8000-000000000004');
select pg_temp.comprobar(pg_temp.sesiones_de('Pilates') >= 14, 'una clase nueva en el horario crea sus sesiones de las dos próximas semanas');
select pg_temp.comprobar(
  (select bool_and(s.aforo = 7) from public.sesiones s where s.servicio_id = pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000004', 'Pilates') and s.empieza > now()),
  'el aforo nuevo llega a las próximas sesiones');

-- Un servicio de clase desactivado deja de salir en la web.
update public.servicios set activo = false where id = pg_temp.servicio('a9e1c1a0-0000-4000-8000-000000000004', 'Pilates');
select pg_temp.como(null);
select pg_temp.comprobar(
  not exists (select 1 from public.sesiones_con_plazas('a9e1c1a0-0000-4000-8000-000000000004', 31) where servicio = 'Pilates'),
  'las clases de un servicio desactivado no salen en la web');

-- ---------------------------------------------------------------------------
-- Clientes y estadísticas
-- ---------------------------------------------------------------------------
-- Carla vino ayer a Lúa Estudio (28 €) y canceló otra de anteayer. Las reservas
-- pasadas no se pueden hacer desde la web, así que se meten directamente.
reset role;
insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina, estado)
select current_setting('pruebas.lua')::uuid, pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'),
       '00000000-0000-4000-8000-0000000000c3', pg_temp.recurso(current_setting('pruebas.lua'), 'Uxía'),
       date_trunc('hour', now()) - interval '1 day' + o, date_trunc('hour', now()) - interval '1 day' + o + interval '45 minutes', e::public.estado_reserva
  from (values (interval '0', 'confirmada'), (interval '-1 day', 'cancelada')) as v (o, e);

select pg_temp.como('00000000-0000-4000-8000-0000000000b2');
select pg_temp.comprobar(
  (select visitas = 1 and proximas >= 1 and canceladas >= 1 and facturado = 28 and email = 'carla@ejemplo.com' and ultima_visita < now()
     from public.clientes_negocio(current_setting('pruebas.lua')::uuid) where nombre = 'Carla Clienta'),
  'el equipo ve a cada cliente con sus visitas, próximas citas y lo facturado');
select pg_temp.comprobar(
  not exists (select 1 from public.clientes_negocio(current_setting('pruebas.lua')::uuid) where nombre = 'Bea Empleada'),
  'en la lista de clientes no sale el equipo');
do $$ begin
  perform public.estadisticas_negocio(current_setting('pruebas.lua')::uuid, 30);
  raise exception 'FALLA: un empleado ha visto las estadísticas';
exception when insufficient_privilege then
  raise notice 'ok: las estadísticas (con lo facturado) solo las ve el dueño';
end $$;

select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
do $$ begin
  perform public.clientes_negocio(current_setting('pruebas.lua')::uuid);
  raise exception 'FALLA: alguien de fuera ha visto los clientes de un negocio';
exception when insufficient_privilege then
  raise notice 'ok: nadie de fuera ve los clientes de un negocio';
end $$;

reset role;
insert into public.miembros (negocio_id, usuario_id, rol)
values (current_setting('pruebas.lua')::uuid, '00000000-0000-4000-8000-0000000000a1', 'duenio');
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
select set_config('pruebas.estadisticas', public.estadisticas_negocio(current_setting('pruebas.lua')::uuid, 30)::text, false);
select pg_temp.comprobar(
  (select (e ->> 'reservas')::int >= 1 and (e ->> 'canceladas')::int = 1 and (e ->> 'facturado')::numeric = 28
          and (e ->> 'clientes_activos')::int = 1 and (e ->> 'reservas')::int = 1
     from (select current_setting('pruebas.estadisticas')::jsonb as e) x),
  'las estadísticas cuentan reservas, cancelaciones, lo facturado y los clientes');
select pg_temp.comprobar(
  (select jsonb_array_length(e -> 'por_dia') = 30 and jsonb_array_length(e -> 'por_dia_semana') = 7
          and (e -> 'por_servicio' -> 0 ->> 'nombre') is not null and (e -> 'por_profesional' -> 0 ->> 'nombre') is not null
     from (select current_setting('pruebas.estadisticas')::jsonb as e) x),
  'las estadísticas traen la serie diaria completa y el reparto por servicio, profesional y día');
select pg_temp.comprobar(
  jsonb_array_length(public.estadisticas_negocio(current_setting('pruebas.lua')::uuid, 9999) -> 'por_dia') = 365,
  'el periodo de las estadísticas se limita a un año');

-- ---------------------------------------------------------------------------
-- Demostración pública
-- ---------------------------------------------------------------------------
-- Como la tarea programada: sin usuario.
reset role;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.comprobar(public.rellenar_demo() > 100, 'la demo se rellena con citas inventadas');
select pg_temp.comprobar(
  (select count(*) from public.reservas r where r.negocio_id = current_setting('pruebas.lua')::uuid and r.empieza < now() and r.estado = 'confirmada') > 50,
  'Lúa Estudio tiene un historial de citas pasadas');
select pg_temp.comprobar(public.rellenar_pagos_demo() > 10, 'la demo tiene cobros inventados');
select pg_temp.comprobar(
  not exists (select 1 from public.pagos p join public.reservas r on r.id = p.reserva_id
               where r.empieza >= now() or p.cliente_id = 'de000000-0000-4000-8000-000000000002'
                  or p.estado not in ('pagado', 'devuelto') or p.stripe_pago is not null),
  'los cobros inventados son solo de citas pasadas, sin Stripe ni del cliente de la demo');
select pg_temp.comprobar(
  exists (select 1 from public.pagos p join public.reservas r on r.id = p.reserva_id where r.estado = 'cancelada' and p.estado = 'devuelto'),
  'las citas canceladas de la demo salen como devueltas');
select pg_temp.comprobar(
  (select count(distinct r.sesion_id) from public.reservas r join public.sesiones s on s.id = r.sesion_id
    where s.negocio_id = 'a9e1c1a0-0000-4000-8000-000000000004' and s.empieza < now()) > 10,
  'Forja Gym tiene clases pasadas con gente apuntada');
select pg_temp.comprobar(
  not exists (
    select 1 from public.reservas a join public.reservas b
      on a.recurso_id = b.recurso_id and a.id < b.id and a.estado = 'confirmada' and b.estado = 'confirmada'
     and tstzrange(a.empieza, a.termina) && tstzrange(b.empieza, b.termina)),
  'las citas inventadas no se pisan');
select pg_temp.comprobar(
  (select count(*) from public.reservas where cliente_id = 'de000000-0000-4000-8000-000000000002') between 1 and 8,
  'el cliente de la demo ya tiene algunas reservas');
select pg_temp.comprobar((select bool_and(demo) from public.perfiles where id::text like 'de000000-%'), 'las cuentas de la demo están marcadas como demo');

-- La dueña de la demo ve, pero no cambia nada.
select pg_temp.como('de000000-0000-4000-8000-000000000001');
select pg_temp.comprobar(public.mi_rol_en(current_setting('pruebas.lua')::uuid) = 'duenio', 'la cuenta demo es dueña de los negocios de la demo');
do $$ begin
  update public.servicios set precio = 1 where negocio_id = current_setting('pruebas.lua')::uuid;
  raise exception 'FALLA: la cuenta demo ha cambiado precios';
exception when insufficient_privilege then
  raise notice 'ok: la cuenta demo no cambia el catálogo';
end $$;
do $$ begin
  delete from public.horario_apertura where negocio_id = current_setting('pruebas.lua')::uuid;
  raise exception 'FALLA: la cuenta demo ha borrado el horario';
exception when insufficient_privilege then
  raise notice 'ok: la cuenta demo no borra el horario';
end $$;
do $$ begin
  perform public.anadir_empleado(current_setting('pruebas.lua')::uuid, 'dani@ejemplo.com');
  raise exception 'FALLA: la cuenta demo ha añadido a alguien al equipo';
exception when insufficient_privilege then
  raise notice 'ok: la cuenta demo no añade gente al equipo';
end $$;
do $$ begin
  perform public.crear_negocio('Negocio demo', 'negocio-demo');
  raise exception 'FALLA: la cuenta demo ha creado un negocio';
exception when others then
  if sqlerrm like 'FALLA%' then raise; end if;
  raise notice 'ok: la cuenta demo no crea negocios';
end $$;
select pg_temp.comprobar(
  (select count(*) from public.clientes_negocio(current_setting('pruebas.lua')::uuid)) > 10
  and not exists (select 1 from public.clientes_negocio(current_setting('pruebas.lua')::uuid) where nombre = 'Carla Clienta'),
  'la cuenta demo ve a los clientes inventados, pero no a las personas reales que reservaron');
select pg_temp.comprobar(not exists (select 1 from public.perfiles where not demo), 'la cuenta demo no ve ningún perfil real');
select pg_temp.comprobar(
  (public.estadisticas_negocio(current_setting('pruebas.lua')::uuid, 30) ->> 'reservas')::int > 20,
  'las estadísticas de la demo tienen datos');

-- El cliente de la demo puede reservar y cancelar, como cualquiera.
select pg_temp.como('de000000-0000-4000-8000-000000000002');
select set_config('pruebas.reserva_demo', (
  select public.reservar_cita(h_servicio, h.empieza, h.recurso_id)
    from (select pg_temp.servicio(current_setting('pruebas.lua'), 'Corte caballero') as h_servicio) x
   cross join lateral public.huecos_libres(x.h_servicio, current_setting('pruebas.martes')::date) h
   order by h.empieza desc limit 1), false);
select pg_temp.comprobar(current_setting('pruebas.reserva_demo') = 'ok', 'el cliente de la demo reserva una cita');
select pg_temp.comprobar(
  public.cancelar_reserva((select max(id) from public.reservas where cliente_id = 'de000000-0000-4000-8000-000000000002')) = 'ok',
  'el cliente de la demo cancela su cita');
do $$ begin
  perform public.rellenar_demo();
  raise exception 'FALLA: alguien con sesión ha reiniciado la demo';
exception when insufficient_privilege then
  raise notice 'ok: la demo solo la reinicia el servidor';
end $$;
do $$ begin
  perform public.rellenar_pagos_demo();
  raise exception 'FALLA: alguien con sesión ha rellenado los cobros de la demo';
exception when insufficient_privilege then
  raise notice 'ok: los cobros de la demo solo los rellena el servidor';
end $$;

-- ---------------------------------------------------------------------------
-- Cobros: pago o señal al reservar
-- ---------------------------------------------------------------------------
reset role;
select set_config('request.jwt.claim.sub', '', false);

-- Un servicio que se cobra al reservar tiene que tener importe.
select pg_temp.como('00000000-0000-4000-8000-0000000000a1');
insert into public.servicios (negocio_id, nombre, precio, duracion_min) values (current_setting('pruebas.negocio')::uuid, 'Corte', 15, 30);
do $$ begin
  update public.servicios set cobro = 'senal' where nombre = 'Corte' and negocio_id = current_setting('pruebas.negocio')::uuid;
  raise exception 'FALLA: un servicio pide señal sin decir cuánto';
exception when check_violation then
  raise notice 'ok: pedir señal obliga a poner el importe';
end $$;
do $$ begin
  update public.servicios set cobro = 'senal', senal_centimos = 9900 where nombre = 'Corte' and negocio_id = current_setting('pruebas.negocio')::uuid;
  raise exception 'FALLA: la señal es mayor que el precio';
exception when check_violation then
  raise notice 'ok: la señal no puede ser mayor que el precio';
end $$;
update public.servicios set cobro = 'senal', senal_centimos = 500 where nombre = 'Corte' and negocio_id = current_setting('pruebas.negocio')::uuid;
select pg_temp.comprobar((select cobro from public.servicios where nombre = 'Corte' and negocio_id = current_setting('pruebas.negocio')::uuid) = 'senal', 'el dueño pide una señal en un servicio');
update public.negocios set horas_cancelacion = 48 where id = current_setting('pruebas.negocio')::uuid;
select pg_temp.comprobar((select horas_cancelacion from public.negocios where id = current_setting('pruebas.negocio')::uuid) = 48, 'el dueño cambia el plazo para cancelar con devolución');

-- Primer hueco libre a partir de pasado mañana (más de 24 h por delante).
create function pg_temp.reservar_pronto(p_negocio text, p_servicio text) returns text language sql as $$
  select public.reservar_cita(x.servicio, h.empieza, h.recurso_id)
    from (select pg_temp.servicio(p_negocio, p_servicio) as servicio) x
   cross join lateral generate_series(current_date + 2, current_date + 40, interval '1 day') d
   cross join lateral public.huecos_libres(x.servicio, d::date) h
   order by h.empieza limit 1;
$$;
create function pg_temp.pago(p_resultado text) returns bigint language sql as $$
  select case when p_resultado like 'pagar:%' then split_part(p_resultado, ':', 2)::bigint end;
$$;
create function pg_temp.servidor() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', false);
  execute 'set role service_role';
end $$;
-- 03:00 de esta noche (o de mañana): dentro de menos de 24 h y sin nadie más en la agenda.
create function pg_temp.esta_noche() returns timestamptz language sql as $$
  select case when x > now() then x else x + interval '1 day' end
    from (select (current_date + time '03:00') at time zone 'Europe/Madrid' as x) t;
$$;
select set_config('pruebas.fisio', (select id::text from public.negocios where slug = 'fisiomar'), false);

-- Carla reserva unas mechas (señal de 20 €): la reserva queda pendiente de pago.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select set_config('pruebas.pago1', pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.lua'), 'Mechas balayage'))::text, false);
select pg_temp.comprobar(current_setting('pruebas.pago1') <> '', 'reservar un servicio con señal pide pagar');
select pg_temp.comprobar(
  (select p.estado = 'pendiente' and p.concepto = 'senal' and p.importe_centimos = 2000 and r.pago_pendiente_hasta > now()
     from public.pagos p join public.reservas r on r.id = p.reserva_id where p.id = current_setting('pruebas.pago1')::bigint),
  'el pago queda pendiente con el importe de la señal y la reserva aparta el hueco');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Mechas balayage'), (select (r.empieza at time zone 'Europe/Madrid')::date from public.pagos p join public.reservas r on r.id = p.reserva_id where p.id = current_setting('pruebas.pago1')::bigint)) h
               join public.reservas r on r.recurso_id = h.recurso_id and r.empieza = h.empieza
               join public.pagos p on p.reserva_id = r.id and p.id = current_setting('pruebas.pago1')::bigint),
  'mientras se paga, nadie más puede coger ese hueco');

-- Nadie con sesión confirma pagos ni los toca.
do $$ begin
  perform public.confirmar_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_1', 'pi_test_1', 2000);
  raise exception 'FALLA: un cliente ha confirmado su propio pago';
exception when insufficient_privilege then
  raise notice 'ok: un cliente no puede confirmar su pago';
end $$;
do $$ begin
  update public.pagos set estado = 'pagado' where id = current_setting('pruebas.pago1')::bigint;
  raise exception 'FALLA: un cliente ha cambiado su pago';
exception when insufficient_privilege then
  raise notice 'ok: un cliente no puede cambiar su pago';
end $$;
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(not exists (select 1 from public.pagos where id = current_setting('pruebas.pago1')::bigint), 'nadie ve los pagos de otra persona');

-- El servidor apunta la sesión de Stripe y confirma el pago cuando Stripe lo dice.
select pg_temp.servidor();
select pg_temp.comprobar(
  (select p.importe_centimos = 2000 and r.id is not null and s.nombre = 'Mechas balayage' and n.slug = 'lua-estudio'
     from public.pagos p join public.reservas r on r.id = p.reserva_id join public.servicios s on s.id = r.servicio_id join public.negocios n on n.id = r.negocio_id
    where p.id = current_setting('pruebas.pago1')::bigint),
  'el servidor lee el pago con su reserva, su servicio y su negocio para crear la sesión de Stripe');
do $$ begin
  update public.pagos set estado = 'pagado' where id = current_setting('pruebas.pago1')::bigint;
  raise exception 'FALLA: el servidor ha cambiado un pago sin pasar por las funciones';
exception when insufficient_privilege then
  raise notice 'ok: el servidor solo cambia pagos con las funciones';
end $$;
select pg_temp.comprobar(public.vincular_sesion_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_1', 'https://checkout.stripe.com/x') = 'ok', 'el servidor apunta la sesión de Stripe');
select pg_temp.comprobar(public.vincular_sesion_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_otra', 'https://checkout.stripe.com/y') = 'no_existe', 'un pago no se vincula a dos sesiones');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_otra', 'pi_test_1', 2000) = 'no_existe', 'no se confirma un pago con otra sesión');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_1', 'pi_test_1', 1000) = 'importe', 'no se confirma un pago si el importe no cuadra');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_1', 'pi_test_1', 2000) = 'ok', 'el servidor confirma el pago');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago1')::bigint, 'cs_test_1', 'pi_test_1', 2000) = 'ya', 'confirmar dos veces el mismo pago no cambia nada');

select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(
  (select p.estado = 'pagado' and r.pago_pendiente_hasta is null
     from public.pagos p join public.reservas r on r.id = p.reserva_id where p.id = current_setting('pruebas.pago1')::bigint),
  'pagada, la reserva queda normal');

-- Cancelar con antelación devuelve la señal.
select pg_temp.comprobar(
  public.cancelar_reserva((select reserva_id from public.pagos where id = current_setting('pruebas.pago1')::bigint)) = 'devolver:' || current_setting('pruebas.pago1'),
  'cancelar a tiempo una reserva pagada pide la devolución');
select pg_temp.servidor();
select pg_temp.comprobar(public.marcar_devuelto('pi_test_1') = 'ok', 'el servidor apunta la devolución');
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar((select estado = 'devuelto' from public.pagos where id = current_setting('pruebas.pago1')::bigint), 'el cliente ve su pago devuelto');

-- Fisioterapia con pago completo; Carla vuelve de Stripe sin pagar y suelta el hueco.
select set_config('pruebas.pago2', pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.fisio'), 'Primera visita y valoración'))::text, false);
select pg_temp.comprobar(
  (select concepto = 'total' and importe_centimos = 4500 from public.pagos where id = current_setting('pruebas.pago2')::bigint),
  'un servicio con pago completo cobra el precio entero');
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(public.soltar_reserva_sin_pagar(current_setting('pruebas.pago2')::bigint) = 'no_existe', 'nadie suelta la reserva pendiente de otra persona');
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(public.soltar_reserva_sin_pagar(current_setting('pruebas.pago2')::bigint) = 'ok', 'quien no paga suelta su reserva pendiente');
select pg_temp.comprobar(not exists (select 1 from public.pagos where id = current_setting('pruebas.pago2')::bigint), 'la reserva sin pagar desaparece');

-- Si nadie paga a tiempo, la reserva caduca; un pago que llegue tarde no la revive.
select set_config('pruebas.pago3', pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.lua'), 'Mechas balayage'))::text, false);
select pg_temp.servidor();
select public.vincular_sesion_pago(current_setting('pruebas.pago3')::bigint, 'cs_test_3', 'https://checkout.stripe.com/3');
reset role;
update public.reservas set pago_pendiente_hasta = now() - interval '1 minute'
 where id = (select reserva_id from public.pagos where id = current_setting('pruebas.pago3')::bigint);
select pg_temp.comprobar(public.caducar_reservas_sin_pagar() >= 1, 'las reservas sin pagar caducan');
select pg_temp.servidor();
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago3')::bigint, 'cs_test_3', 'pi_test_3', 2000) = 'no_existe', 'un pago que llega tarde no revive la reserva (hay que devolverlo)');

-- Caduca la sesión de Stripe: se suelta el hueco.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select set_config('pruebas.pago4', pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.lua'), 'Mechas balayage'))::text, false);
select pg_temp.servidor();
select public.vincular_sesion_pago(current_setting('pruebas.pago4')::bigint, 'cs_test_4', 'https://checkout.stripe.com/4');
select pg_temp.comprobar(public.caducar_pago('cs_test_4') = 'ok', 'cuando caduca la sesión de Stripe se suelta el hueco');
select pg_temp.comprobar(not exists (select 1 from public.pagos where id = current_setting('pruebas.pago4')::bigint), 'el pago caducado desaparece con su reserva');

-- Cancelar mientras se paga: si el pago llega después, se devuelve.
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select set_config('pruebas.pago5', pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.lua'), 'Mechas balayage'))::text, false);
select pg_temp.comprobar(public.cancelar_reserva((select reserva_id from public.pagos where id = current_setting('pruebas.pago5')::bigint)) = 'ok', 'se puede cancelar una reserva pendiente de pago');
select pg_temp.servidor();
select public.vincular_sesion_pago(current_setting('pruebas.pago5')::bigint, 'cs_test_5', 'https://checkout.stripe.com/5');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago5')::bigint, 'cs_test_5', 'pi_test_5', 2000) = 'devolver', 'un pago de una reserva ya cancelada queda para devolver');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago5')::bigint, 'cs_test_5', 'pi_test_5', 2000) = 'devolver', 'si Stripe repite el aviso, se vuelve a pedir la devolución pendiente');
select public.marcar_devuelto('pi_test_5');
select pg_temp.comprobar(public.confirmar_pago(current_setting('pruebas.pago5')::bigint, 'cs_test_5', 'pi_test_5', 2000) = 'devuelto', 'un pago ya devuelto no se vuelve a confirmar');
reset role;
select pg_temp.comprobar(public.caducar_reservas_sin_pagar() >= 0, 'la limpieza de reservas sin pagar funciona sin pagos pendientes caducados');

-- Cancelar tarde (menos de 24 h): el cliente pierde la señal; si cancela el negocio, se devuelve.
create function pg_temp.pagada_esta_noche(p_sesion text) returns bigint language plpgsql as $$
declare v_pago bigint;
begin
  perform pg_temp.como('00000000-0000-4000-8000-0000000000c3');
  v_pago := pg_temp.pago(pg_temp.reservar_pronto(current_setting('pruebas.lua'), 'Mechas balayage'));
  perform pg_temp.servidor();
  perform public.vincular_sesion_pago(v_pago, p_sesion, 'https://checkout.stripe.com/n');
  perform public.confirmar_pago(v_pago, p_sesion, 'pi_' || p_sesion, 2000);
  execute 'reset role';
  update public.reservas set empieza = pg_temp.esta_noche(), termina = pg_temp.esta_noche() + interval '150 minutes'
   where id = (select reserva_id from public.pagos where id = v_pago);
  return v_pago;
end $$;
select set_config('pruebas.pago6', pg_temp.pagada_esta_noche('cs_test_6')::text, false);
select pg_temp.como('00000000-0000-4000-8000-0000000000c3');
select pg_temp.comprobar(public.cancelar_reserva((select reserva_id from public.pagos where id = current_setting('pruebas.pago6')::bigint)) = 'sin_devolucion', 'cancelar fuera de plazo no devuelve la señal');
select pg_temp.comprobar((select estado = 'pagado' from public.pagos where id = current_setting('pruebas.pago6')::bigint), 'la señal se queda cobrada');
select set_config('pruebas.pago7', pg_temp.pagada_esta_noche('cs_test_7')::text, false);
select pg_temp.como('de000000-0000-4000-8000-000000000001');
select pg_temp.comprobar((select count(*) = 1 from public.pagos where id = current_setting('pruebas.pago7')::bigint), 'el dueño ve los pagos de su negocio');
select pg_temp.comprobar(public.cancelar_reserva((select reserva_id from public.pagos where id = current_setting('pruebas.pago7')::bigint)) = 'devolver:' || current_setting('pruebas.pago7'), 'si cancela el negocio, se devuelve siempre');

-- ---------------------------------------------------------------------------
-- Asistente con IA: las conversaciones solo las toca el servidor
-- ---------------------------------------------------------------------------
select pg_temp.servidor();
-- Límites pequeños para probar: 2 por conversación, 3 por navegador, 4 por IP, 100 en total.
select set_config('pruebas.conv1', (select conversacion::text from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-1', 'ip-1', null, 2, 3, 4, 100)), false);
select pg_temp.comprobar(
  (select estado = 'ocupado' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, current_setting('pruebas.conv1')::uuid, 'visitante-de-prueba-1', 'ip-1', null, 2, 3, 4, 100)),
  'una conversación con una respuesta en curso no acepta otra pregunta');
update public.conversaciones_asistente set en_curso_desde = null where id = current_setting('pruebas.conv1')::uuid;
select pg_temp.comprobar(
  (select estado = 'ok' and conversacion = current_setting('pruebas.conv1')::uuid
     from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, current_setting('pruebas.conv1')::uuid, 'visitante-de-prueba-1', 'ip-1', null, 2, 3, 4, 100)),
  'la segunda pregunta sigue en la misma conversación');
update public.conversaciones_asistente set en_curso_desde = null where id = current_setting('pruebas.conv1')::uuid;
select pg_temp.comprobar(
  (select estado = 'limite_conversacion' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, current_setting('pruebas.conv1')::uuid, 'visitante-de-prueba-1', 'ip-1', null, 2, 3, 4, 100)),
  'una conversación tiene un máximo de preguntas');
select pg_temp.comprobar(
  (select estado = 'ok' and conversacion <> current_setting('pruebas.conv1')::uuid
     from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, current_setting('pruebas.conv1')::uuid, 'visitante-de-prueba-2', 'ip-1', null, 2, 3, 4, 100)),
  'otro navegador no puede seguir una conversación ajena: empieza otra');
select pg_temp.comprobar(
  (select estado = 'ok' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-1', 'ip-2', null, 2, 3, 4, 100)),
  'un navegador puede abrir otra conversación');
select pg_temp.comprobar(
  (select estado = 'limite_diario' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-1', 'ip-3', null, 2, 3, 4, 100)),
  'cada navegador tiene un máximo de preguntas al día');
select pg_temp.comprobar(
  (select estado = 'ok' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-5', 'ip-1', null, 2, 3, 4, 100)),
  'otro navegador desde la misma IP también pregunta');
select pg_temp.comprobar(
  (select estado = 'limite_diario' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-3', 'ip-1', null, 2, 3, 4, 100)),
  'cada IP tiene un máximo de preguntas al día');
select pg_temp.comprobar(
  (select estado = 'limite_diario' from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-4', 'ip-4', null, 2, 3, 4, 4)),
  'hay un máximo de preguntas al día entre todos');
select pg_temp.como('de000000-0000-4000-8000-000000000002');
do $$ begin
  perform count(*) from public.conversaciones_asistente;
  raise exception 'FALLA: un cliente lee conversaciones del asistente';
exception when insufficient_privilege then
  raise notice 'ok: nadie con sesión lee las conversaciones del asistente';
end $$;
do $$ begin
  perform * from public.apartar_pregunta(current_setting('pruebas.lua')::uuid, null, 'visitante-de-prueba-9', '', null, 99, 99, 99, 999);
  raise exception 'FALLA: un cliente aparta preguntas del asistente';
exception when insufficient_privilege then
  raise notice 'ok: solo el servidor aparta preguntas del asistente';
end $$;
select pg_temp.como(null);
do $$ begin
  insert into public.conversaciones_asistente (negocio_id, visitante) values (current_setting('pruebas.lua')::uuid, 'visitante-anonimo-01');
  raise exception 'FALLA: alguien sin sesión crea conversaciones';
exception when insufficient_privilege then
  raise notice 'ok: nadie sin sesión crea conversaciones del asistente';
end $$;

-- ===========================================================================
-- Taller: cada cita ocupa un mecánico y un elevador
-- ===========================================================================
reset role;
select set_config('pruebas.taller', 'a9e1c1a0-0000-4000-8000-000000000003', false);
delete from public.reservas where negocio_id = current_setting('pruebas.taller')::uuid;
-- El taller abre el martes de 8:30 a 13:30. Se dejan solo los elevadores 3 (el de neumáticos) y 1.
update public.recursos set activo = false
 where negocio_id = current_setting('pruebas.taller')::uuid and nombre = 'Elevador 2';

select pg_temp.como(null);
select pg_temp.comprobar(
  (select bool_and(puesto is not null) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), current_setting('pruebas.martes')::date)),
  'en el taller cada hueco trae un elevador libre');
select pg_temp.comprobar(
  (select array_agg(distinct puesto) from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.taller'), 'Montaje de neumáticos'), current_setting('pruebas.martes')::date)) = array['Elevador 3'],
  'un servicio con elevador asignado solo usa ese elevador');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.lua'), 'Corte y peinado'), current_setting('pruebas.martes')::date) where puesto is not null),
  'un negocio sin elevadores no usa puestos');

-- Dani ocupa los dos elevadores a las 9:00 con dos cambios de aceite.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), pg_temp.a_las('09:00'), pg_temp.recurso(current_setting('pruebas.taller'), 'Antón'), 'simulador') = 'ok',
  'se reserva un mecánico y un elevador a la vez');
select pg_temp.comprobar(
  (select origen = 'simulador' and puesto_id = pg_temp.recurso(current_setting('pruebas.taller'), 'Elevador 1') from public.reservas
    where negocio_id = current_setting('pruebas.taller')::uuid and recurso_id = pg_temp.recurso(current_setting('pruebas.taller'), 'Antón')),
  'la reserva guarda el elevador y por dónde llegó');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), pg_temp.a_las('09:00'), pg_temp.recurso(current_setting('pruebas.taller'), 'Iria'), 'inventado') = 'ok',
  'con otro mecánico se usa el otro elevador');
select pg_temp.comprobar(
  (select origen = 'web' and puesto_id = pg_temp.recurso(current_setting('pruebas.taller'), 'Elevador 3') from public.reservas
    where negocio_id = current_setting('pruebas.taller')::uuid and recurso_id = pg_temp.recurso(current_setting('pruebas.taller'), 'Iria')),
  'un origen desconocido cuenta como web');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), current_setting('pruebas.martes')::date)
               where empieza = pg_temp.a_las('09:00')),
  'sin elevador libre no hay hueco aunque quede un mecánico libre');
select pg_temp.comprobar(
  public.reservar_cita(pg_temp.servicio(current_setting('pruebas.taller'), 'Montaje de neumáticos'), pg_temp.a_las('09:00'), pg_temp.recurso(current_setting('pruebas.taller'), 'Manuel')) = 'hueco_no_valido',
  'no se reserva con el mecánico libre y su elevador ocupado');

reset role;
do $$ begin
  insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, puesto_id, empieza, termina)
  select current_setting('pruebas.taller')::uuid, pg_temp.servicio(current_setting('pruebas.taller'), 'Montaje de neumáticos'),
         '00000000-0000-4000-8000-0000000000d4', pg_temp.recurso(current_setting('pruebas.taller'), 'Manuel'),
         pg_temp.recurso(current_setting('pruebas.taller'), 'Elevador 3'), pg_temp.a_las('09:15'), pg_temp.a_las('10:00');
  raise exception 'FALLA: la tabla ha aceptado dos citas en el mismo elevador';
exception when exclusion_violation then
  raise notice 'ok: la base de datos impide dos citas solapadas en el mismo elevador';
end $$;
-- Citas sin elevador (de antes de tenerlos): también ocupan uno.
insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina)
select current_setting('pruebas.taller')::uuid, pg_temp.servicio(current_setting('pruebas.taller'), 'Pre-ITV'),
       '00000000-0000-4000-8000-0000000000c3', pg_temp.recurso(current_setting('pruebas.taller'), 'Manuel'),
       pg_temp.a_las('11:00'), pg_temp.a_las('11:45');
select pg_temp.comprobar(
  exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), current_setting('pruebas.martes')::date)
           where empieza = pg_temp.a_las('11:00')),
  'con dos elevadores libres y una cita sin elevador, aún queda hueco');
insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina)
select current_setting('pruebas.taller')::uuid, pg_temp.servicio(current_setting('pruebas.taller'), 'Pre-ITV'),
       '00000000-0000-4000-8000-0000000000c3', pg_temp.recurso(current_setting('pruebas.taller'), 'Iria'),
       pg_temp.a_las('11:00'), pg_temp.a_las('11:45');
select pg_temp.comprobar(
  not exists (select 1 from public.huecos_libres(pg_temp.servicio(current_setting('pruebas.taller'), 'Cambio de aceite y filtro'), current_setting('pruebas.martes')::date)
               where empieza = pg_temp.a_las('11:00')),
  'las citas sin elevador cuentan como elevadores ocupados');
update public.recursos set activo = true
 where negocio_id = current_setting('pruebas.taller')::uuid and nombre = 'Elevador 2';
select pg_temp.comprobar(public.asignar_puestos_demo() >= 0, 'asignar_puestos_demo se puede volver a ejecutar');
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
do $$ begin
  perform public.asignar_puestos_demo();
  raise exception 'FALLA: un cliente ha podido asignar puestos de la demo';
exception when insufficient_privilege then
  raise notice 'ok: solo la tarea de la demo asigna puestos';
end $$;
select pg_temp.como(null);
select pg_temp.comprobar(
  (select contenido #>> '{faq,0,respuesta}' like 'Solo en tres servicios%' from public.negocios where slug = 'lua-estudio'),
  'la FAQ de Lúa Estudio ya avisa de la señal');

-- ---------------------------------------------------------------------------
-- Arreglos de la auditoría de seguridad
-- ---------------------------------------------------------------------------

-- La contraseña y el email de las cuentas demo no cambian (ni con Supabase Auth).
reset role;
select set_config('pruebas.clave_demo', (select encrypted_password from auth.users where id = 'de000000-0000-4000-8000-000000000001'), false);
update auth.users set encrypted_password = 'otra', email = 'robada@ejemplo.com', updated_at = now()
 where id = 'de000000-0000-4000-8000-000000000001';
select pg_temp.comprobar(
  (select encrypted_password = current_setting('pruebas.clave_demo') and email = 'demo.duenio@agendalocal.demo' and updated_at is not null
     from auth.users where id = 'de000000-0000-4000-8000-000000000001'),
  'la cuenta demo conserva su contraseña y su email');
update auth.users set encrypted_password = 'nueva' where id = '00000000-0000-4000-8000-0000000000d4';
select pg_temp.comprobar((select encrypted_password from auth.users where id = '00000000-0000-4000-8000-0000000000d4') = 'nueva', 'las demás cuentas sí cambian su contraseña');

-- Publicar necesita aprobación.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
select set_config('pruebas.nuevo', public.crear_negocio('Negocio Nuevo', 'negocio-nuevo', 'otro')::text, false);
update public.negocios set publicado = true where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select not publicado and pide_publicar from public.negocios where id = current_setting('pruebas.nuevo')::uuid),
  'un negocio sin aprobar no se publica: queda pedido');
update public.negocios set pide_publicar = false where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select not pide_publicar from public.negocios where id = current_setting('pruebas.nuevo')::uuid), 'el dueño retira su petición de publicar');
update public.negocios set pide_publicar = true where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select not pide_publicar from public.negocios where id = current_setting('pruebas.nuevo')::uuid), 'la petición no se apunta a mano');
update public.negocios set publicado = true where id = current_setting('pruebas.nuevo')::uuid;
do $$ begin
  update public.negocios set aprobado = true where id = current_setting('pruebas.nuevo')::uuid;
  raise exception 'FALLA: el dueño se ha aprobado a sí mismo';
exception when insufficient_privilege then
  raise notice 'ok: el dueño no se aprueba a sí mismo';
end $$;
select pg_temp.como(null);
select pg_temp.comprobar(not exists (select 1 from public.negocios where slug = 'negocio-nuevo'), 'el público no ve el negocio sin aprobar');
reset role;
update public.negocios set aprobado = true where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
update public.negocios set publicado = true where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select publicado and not pide_publicar from public.negocios where id = current_setting('pruebas.nuevo')::uuid),
  'una vez aprobado, el dueño publica cuando quiere');
update public.negocios set publicado = false where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select not publicado from public.negocios where id = current_setting('pruebas.nuevo')::uuid), 'y despublica cuando quiere');
select pg_temp.comprobar((select count(*) from public.negocios where demo and aprobado) = (select count(*) from public.negocios where demo),
  'los negocios de la demo ya están aprobados');

-- El tema y los textos se validan también en la base de datos.
select pg_temp.como('00000000-0000-4000-8000-0000000000d4');
update public.negocios set tema = '{"primario":"#123abc","fuenteTitulos":"serif"}' where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select tema ->> 'primario' = '#123abc' from public.negocios where id = current_setting('pruebas.nuevo')::uuid), 'un tema con colores normales se guarda');
do $$ begin
  update public.negocios set tema = '{"primario":"red; background:url(https://otra.web/x)"}' where id = current_setting('pruebas.nuevo')::uuid;
  raise exception 'FALLA: se ha guardado un color con url()';
exception when check_violation then
  raise notice 'ok: un color que no es un color no se guarda';
end $$;
do $$ begin
  update public.negocios set tema = '{"otra":"#fff"}' where id = current_setting('pruebas.nuevo')::uuid;
  raise exception 'FALLA: se ha guardado una clave de tema desconocida';
exception when check_violation then
  raise notice 'ok: el tema solo admite sus claves';
end $$;
update public.negocios set contenido = '{"google":{"perfil":"https://maps.app.goo.gl/abc123","placeId":"ChIJabcdefghij"}}' where id = current_setting('pruebas.nuevo')::uuid;
select pg_temp.comprobar((select contenido #>> '{google,perfil}' = 'https://maps.app.goo.gl/abc123' from public.negocios where id = current_setting('pruebas.nuevo')::uuid), 'un perfil de Google válido se guarda');
do $$ begin
  update public.negocios set contenido = '{"google":{"perfil":"javascript:alert(1)"}}' where id = current_setting('pruebas.nuevo')::uuid;
  raise exception 'FALLA: se ha guardado un perfil de Google que no es de Google';
exception when check_violation then
  raise notice 'ok: el perfil de Google tiene que ser de Google';
end $$;
do $$ begin
  update public.negocios set contenido = jsonb_build_object('faq', jsonb_build_array(jsonb_build_object('pregunta', repeat('x', 70000), 'respuesta', 'y')))
   where id = current_setting('pruebas.nuevo')::uuid;
  raise exception 'FALLA: se ha guardado un contenido enorme';
exception when check_violation then
  raise notice 'ok: el contenido tiene un tamaño máximo';
end $$;
select pg_temp.comprobar((select count(*) from public.negocios where not public.tema_valido(tema) or not public.contenido_valido(contenido)) = 0,
  'los negocios de la demo cumplen las reglas del tema y los textos');

reset role;
\warn 'Todas las pruebas de la base de datos han pasado.'
