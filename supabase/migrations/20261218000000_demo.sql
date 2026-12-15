-- Agenda Local · Demostración pública
--
-- Para enseñar la plataforma sin registrarse:
--   · dos cuentas de demostración que comparte todo el mundo: una dueña de los
--     cuatro negocios de la demo y un cliente,
--   · que esas cuentas no puedan cambiar nada salvo reservar y cancelar,
--   · y que no vean datos de personas reales,
--   · clientes inventados con dos meses de reservas, para que la agenda, los
--     clientes y las estadísticas tengan vida,
--   · y un reinicio cada noche que lo deja todo como al principio.

-- ---------------------------------------------------------------------------
-- Las cuentas de demostración solo leen, reservan y cancelan.
-- Un trigger en cada tabla del negocio para la escritura de una cuenta demo,
-- venga de la web, de la API o de una función. Las reservas no lo llevan: se
-- hacen y se cancelan con sus funciones, que ya comprueban todo.
-- ---------------------------------------------------------------------------
create function public.bloquear_cuentas_demo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.perfiles p where p.id = (select auth.uid()) and p.demo) then
    -- Al reservar, la función apunta como cliente a quien reserva: eso sí.
    -- (Dos «if» porque «new.usuario_id» solo existe en miembros.)
    if tg_table_name = 'miembros' and tg_op = 'INSERT' then
      if new.usuario_id = (select auth.uid()) and new.rol = 'cliente' then
        return new;
      end if;
    end if;
    raise exception 'Las cuentas de demostración no pueden cambiar nada' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

revoke all on function public.bloquear_cuentas_demo() from public, anon, authenticated;

do $$
declare
  v_tabla text;
begin
  foreach v_tabla in array array['negocios', 'miembros', 'recursos', 'servicios', 'servicios_recursos', 'horario_apertura', 'horario_clases', 'sesiones']
  loop
    execute format(
      'create trigger bloquear_cuentas_demo before insert or update or delete on public.%I for each row execute function public.bloquear_cuentas_demo()',
      v_tabla);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quien entra con la cuenta demo de dueño ve los perfiles de los clientes de
-- los negocios de la demo. Si una persona real reserva en uno de ellos, su
-- email y su teléfono no se pueden enseñar a todo el que pruebe la demo: una
-- cuenta demo solo ve perfiles demo (los clientes inventados).
-- ---------------------------------------------------------------------------
create or replace function public.es_equipo_de(p_perfil uuid)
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
      join public.perfiles yo_perfil on yo_perfil.id = yo.usuario_id
      join public.perfiles otro_perfil on otro_perfil.id = otro.usuario_id
     where yo.usuario_id = (select auth.uid())
       and yo.activo
       and yo.rol in ('duenio', 'empleado')
       and otro.usuario_id = p_perfil
       and (not yo_perfil.demo or otro_perfil.demo)
  );
$$;

-- ---------------------------------------------------------------------------
-- Usuarios de la demo. Se crean directamente en auth.users (como haría
-- Supabase al registrarse) con el email ya confirmado. Sin clave, la cuenta
-- existe pero nadie puede entrar con ella (los clientes inventados).
-- Los campos de texto vacíos ('' y no null) son los que espera Supabase Auth.
-- ---------------------------------------------------------------------------
create function public.crear_usuario_demo(p_id uuid, p_email text, p_nombre text, p_clave text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    case when p_clave is null then null else extensions.crypt(p_clave, extensions.gen_salt('bf')) end, now(),
    '', '', '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nombre', p_nombre), now(), now()
  )
  on conflict (id) do nothing;

  if p_clave is not null then
    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    select p_id::text, p_id, jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true), 'email', now(), now()
     where not exists (select 1 from auth.identities i where i.user_id = p_id and i.provider = 'email');
  end if;

  -- El trigger de auth.users ya ha creado el perfil; se marca como demo.
  update public.perfiles set demo = true where id = p_id;
end;
$$;

revoke all on function public.crear_usuario_demo(uuid, text, text, text) from public, anon, authenticated;

-- Las dos cuentas para entrar. La clave es pública a propósito: el botón
-- «Probar la demo» de la web entra con ella. Lo que las protege son las
-- reglas de arriba y el reinicio de cada noche, no la clave.
select public.crear_usuario_demo('de000000-0000-4000-8000-000000000001', 'demo.duenio@agendalocal.demo', 'Marta (demo)', 'agenda-local-demo');
select public.crear_usuario_demo('de000000-0000-4000-8000-000000000002', 'demo.cliente@agendalocal.demo', 'Lucas (demo)', 'agenda-local-demo');

insert into public.miembros (negocio_id, usuario_id, rol)
select n.id, u.id, u.rol::public.rol_negocio
  from public.negocios n
 cross join (values ('de000000-0000-4000-8000-000000000001'::uuid, 'duenio'), ('de000000-0000-4000-8000-000000000002'::uuid, 'cliente')) as u (id, rol)
 where n.demo
on conflict (negocio_id, usuario_id) do nothing;

-- Clientes inventados (no pueden entrar: no tienen clave). 120 combinando nombres
-- y apellidos, para que nadie vaya a la peluquería dos veces por semana.
select public.crear_usuario_demo(
         ('de000000-0000-4000-8000-000001' || lpad(i::text, 6, '0'))::uuid,
         lower(translate(nombres[1 + (i - 1) % 30] || '.' || apellidos[1 + ((i - 1) * 7 + (i - 1) / 30) % 30] || i,
                         'áéíóúñÁÉÍÓÚÑ', 'aeiounAEIOUN')) || '@ejemplo.com',
         nombres[1 + (i - 1) % 30] || ' ' || apellidos[1 + ((i - 1) * 7 + (i - 1) / 30) % 30])
  from generate_series(1, 120) as i,
       (select array[
          'Antía', 'Xoán', 'Carmen', 'Iago', 'Lucía', 'Martín', 'Sara', 'Hugo', 'Noelia', 'Pablo',
          'Irene', 'Adrián', 'Paula', 'Diego', 'Alba', 'Óscar', 'María', 'Bruno', 'Nerea', 'Daniel',
          'Laura', 'Rubén', 'Elena', 'Marcos', 'Andrea', 'Javier', 'Cristina', 'Álex', 'Sofía', 'Breixo'
        ] as nombres,
        array[
          'Varela', 'Rivas', 'Losada', 'Seoane', 'Pazos', 'Barreiro', 'Otero', 'Castro', 'Fraga', 'Mosquera',
          'Vázquez', 'Lema', 'Rey', 'Calvo', 'Souto', 'Figueroa', 'Iglesias', 'Carballo', 'Pena', 'Gómez',
          'Méndez', 'Taboada', 'Sanmartín', 'Freire', 'Bouzas', 'Domínguez', 'Nogueira', 'Pereira', 'Rial', 'Dopico'
        ] as apellidos) as listas;

update public.perfiles p
   set telefono = '6' || lpad(((('x' || substr(md5(p.id::text), 1, 8))::bit(32)::bigint % 90000000) + 10000000)::text, 8, '0')
 where p.id::text like 'de000000-0000-4000-8000-000001%';

-- ---------------------------------------------------------------------------
-- Rellenar la demo: borra las reservas y sesiones de los negocios de la demo y
-- crea otras nuevas alrededor de hoy (60 días hacia atrás y 14 hacia delante).
-- Sin usuario (tarea programada o panel de Supabase): nadie más puede llamarla.
-- ---------------------------------------------------------------------------
create function public.rellenar_demo()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_negocio record;
  v_recurso record;
  v_tramo record;
  v_sesion record;
  v_dia date;
  v_t timestamptz;
  v_fin timestamptz;
  v_servicio record;
  v_cliente uuid;
  v_plazas integer;
  v_prob numeric;
  v_creadas integer := 0;
  v_demo_cliente constant uuid := 'de000000-0000-4000-8000-000000000002';
begin
  if (select auth.uid()) is not null then
    raise exception 'La demo solo se rellena desde el servidor' using errcode = '42501';
  end if;

  delete from public.reservas r using public.negocios n where n.id = r.negocio_id and n.demo;
  delete from public.sesiones s using public.negocios n where n.id = s.negocio_id and n.demo;

  -- Clientes inventados de cada negocio: dos tercios de ellos (unos 80), con fecha de alta en los últimos 90 días.
  for v_negocio in select id, zona_horaria, row_number() over (order by id) as orden from public.negocios where demo loop
    insert into public.miembros (negocio_id, usuario_id, rol, creado)
    select v_negocio.id, p.id, 'cliente', now() - make_interval(days => (random() * 90)::integer)
      from public.perfiles p
     where p.id::text like 'de000000-0000-4000-8000-000001%'
       and (right(p.id::text, 3)::integer + v_negocio.orden) % 3 <> 0
    on conflict (negocio_id, usuario_id) do nothing;
  end loop;

  -- Sesiones de clase de los últimos 60 días (las de los próximos 14 las crea generar_sesiones).
  insert into public.sesiones (negocio_id, servicio_id, recurso_id, empieza, duracion_min, aforo)
  select h.negocio_id, h.servicio_id, h.recurso_id, (d.fecha + h.hora) at time zone n.zona_horaria, coalesce(s.duracion_min, 60), s.aforo
    from public.horario_clases h
    join public.servicios s on s.id = h.servicio_id and s.activo and s.tipo = 'clase'
    join public.negocios n on n.id = h.negocio_id and n.demo
   cross join lateral (select ((now() at time zone n.zona_horaria)::date - g) as fecha from generate_series(1, 60) g) d
   where extract(isodow from d.fecha) = h.dia_semana
  on conflict (servicio_id, empieza) do nothing;
  perform public.generar_sesiones(14);

  -- Plazas ocupadas: las pasadas, entre el 35 y el 95 %; las futuras, menos cuanto más lejos.
  for v_sesion in
    select s.id, s.negocio_id, s.servicio_id, s.empieza, s.duracion_min, s.aforo
      from public.sesiones s join public.negocios n on n.id = s.negocio_id and n.demo
  loop
    v_prob := case when v_sesion.empieza < now() then 0.35 + random() * 0.6
                   else greatest(0.05, 0.8 - extract(epoch from v_sesion.empieza - now()) / 86400 * 0.06) * random() end;
    v_plazas := floor(v_sesion.aforo * v_prob);
    insert into public.reservas (negocio_id, servicio_id, cliente_id, sesion_id, empieza, termina, estado, cancelada_en, origen, creada)
    select v_sesion.negocio_id, v_sesion.servicio_id, m.usuario_id, v_sesion.id, v_sesion.empieza,
           v_sesion.empieza + make_interval(mins => v_sesion.duracion_min),
           case when random() < 0.06 then 'cancelada'::public.estado_reserva else 'confirmada' end, null, 'web',
           v_sesion.empieza - make_interval(hours => 2 + (random() * 120)::integer)
      from public.miembros m
      join public.perfiles p on p.id = m.usuario_id and p.demo and p.id <> v_demo_cliente
     where m.negocio_id = v_sesion.negocio_id and m.rol = 'cliente'
     order by random()
     limit v_plazas;
  end loop;

  -- Citas: se recorre el día de cada profesional y se van llenando huecos.
  for v_negocio in select id, zona_horaria from public.negocios where demo loop
    for v_recurso in select r.id from public.recursos r where r.negocio_id = v_negocio.id and r.activo and r.tipo = 'profesional' loop
      for v_dia in select ((now() at time zone v_negocio.zona_horaria)::date + g) from generate_series(-60, 13) g loop
        -- Más llenos los días pasados; los próximos se van llenando según se acercan.
        v_prob := case when v_dia < (now() at time zone v_negocio.zona_horaria)::date then 0.55
                       else greatest(0.08, 0.5 - (v_dia - (now() at time zone v_negocio.zona_horaria)::date) * 0.035) end;
        for v_tramo in select h.abre, h.cierra from public.horario_apertura h where h.negocio_id = v_negocio.id and h.dia_semana = extract(isodow from v_dia) loop
          v_t := (v_dia + v_tramo.abre) at time zone v_negocio.zona_horaria;
          v_fin := (v_dia + v_tramo.cierra) at time zone v_negocio.zona_horaria;
          while v_t < v_fin loop
            select s.id, coalesce(s.duracion_min, 30) as duracion into v_servicio
              from public.servicios s
             where s.negocio_id = v_negocio.id and s.activo and s.reservable and s.tipo = 'cita'
               and (exists (select 1 from public.servicios_recursos sr where sr.servicio_id = s.id and sr.recurso_id = v_recurso.id)
                    or not exists (select 1 from public.servicios_recursos sr join public.recursos a on a.id = sr.recurso_id and a.tipo = 'profesional' where sr.servicio_id = s.id))
             order by random() limit 1;
            exit when v_servicio.id is null;
            if random() < v_prob and v_t + make_interval(mins => v_servicio.duracion) <= v_fin then
              select m.usuario_id into v_cliente
                from public.miembros m join public.perfiles p on p.id = m.usuario_id and p.demo and p.id <> v_demo_cliente
               where m.negocio_id = v_negocio.id and m.rol = 'cliente'
               order by random() limit 1;
              insert into public.reservas (negocio_id, servicio_id, cliente_id, recurso_id, empieza, termina, estado, cancelada_en, origen, creada)
              values (v_negocio.id, v_servicio.id, v_cliente, v_recurso.id, v_t, v_t + make_interval(mins => v_servicio.duracion),
                      case when random() < 0.07 then 'cancelada'::public.estado_reserva else 'confirmada' end, null, 'web',
                      v_t - make_interval(hours => 3 + (random() * 300)::integer));
              v_creadas := v_creadas + 1;
              v_t := v_t + make_interval(mins => v_servicio.duracion);
              -- Las citas se alinean a 15 minutos, como las que se reservan desde la web.
              v_t := to_timestamp(ceil(extract(epoch from v_t) / 900) * 900);
            else
              v_t := v_t + interval '30 minutes';
            end if;
          end loop;
        end loop;
      end loop;
    end loop;
  end loop;

  update public.reservas set cancelada_en = creada + (empieza - creada) / 2 where estado = 'cancelada' and cancelada_en is null;

  -- El cliente de la demo tiene ya algunas reservas pasadas y alguna próxima, para que
  -- «Mis reservas» no esté vacío: se le pasan unas cuantas de clientes inventados.
  update public.reservas r set cliente_id = v_demo_cliente
   where r.id in (
     select distinct on (x.negocio_id, x.empieza > now()) x.id
       from public.reservas x join public.negocios n on n.id = x.negocio_id and n.demo
      where x.estado = 'confirmada' and x.recurso_id is not null
        and x.empieza between now() - interval '30 days' and now() + interval '6 days'
        and abs(extract(epoch from x.empieza - now())) > 86400
      order by x.negocio_id, x.empieza > now(), random()
   );

  return v_creadas;
end;
$$;

revoke all on function public.rellenar_demo() from public, anon, authenticated;

select public.rellenar_demo();

-- Cada noche (03:30 UTC) la demo vuelve a empezar, después de generar las sesiones.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('reiniciar-demo', '30 3 * * *', 'select public.rellenar_demo()');
  end if;
end;
$$;
