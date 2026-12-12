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

-- Ana añade a Bea como empleada y un servicio.
insert into public.miembros (negocio_id, usuario_id, rol)
values (current_setting('pruebas.negocio')::uuid, '00000000-0000-4000-8000-0000000000b2', 'empleado');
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

-- Ana lo publica.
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

reset role;
\warn 'Todas las pruebas de la base de datos han pasado.'
