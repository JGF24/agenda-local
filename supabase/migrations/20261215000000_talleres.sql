-- Agenda Local · Talleres mecánicos en lugar de restaurantes
--
-- La plataforma deja de ofrecer restaurantes y pasa a ofrecer talleres
-- mecánicos. Se renombran los valores de los tipos (así no hay que tocar las
-- columnas, las funciones ni los permisos que ya los usan) y el negocio de la
-- demo Casa Breogán pasa a ser un taller: Talleres Rodas.
--
--   sector        restaurante → taller
--   tipo_recurso  mesa        → elevador  (un puesto del taller para un coche)
--   tipo_reserva  se quita «mesa»: un taller reserva con «cita», ocupando un
--                 elevador (y, si hace falta, un mecánico) lo que dura el trabajo.

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
alter type public.sector rename value 'restaurante' to 'taller';
alter type public.tipo_recurso rename value 'mesa' to 'elevador';

-- PostgreSQL no deja quitar un valor de un enum: se crea el tipo de nuevo.
-- Solo lo usa servicios.tipo; el único servicio con «mesa» era la «Mesa» de
-- Casa Breogán, que se borra antes de cambiar la columna.
delete from public.servicios where tipo = 'mesa';

alter type public.tipo_reserva rename to tipo_reserva_antiguo;
create type public.tipo_reserva as enum ('cita', 'clase');
alter table public.servicios alter column tipo drop default;
alter table public.servicios
  alter column tipo type public.tipo_reserva using tipo::text::public.tipo_reserva;
alter table public.servicios alter column tipo set default 'cita';
drop type public.tipo_reserva_antiguo;

comment on type public.tipo_reserva is
  'cita: con un profesional o un recurso, lo que dura el servicio (peluquería, fisio, taller) · clase: plazas en una sesión con aforo (gimnasio)';
comment on type public.tipo_recurso is
  'profesional: una persona del equipo · sala: un espacio con aforo · elevador: un puesto del taller para un coche';

-- ---------------------------------------------------------------------------
-- Demo: Casa Breogán (restaurante) pasa a ser Talleres Rodas (taller).
-- Mismo id; se quitan su carta, sus mesas y su horario y se cargan los del taller.
-- ---------------------------------------------------------------------------
delete from public.servicios where negocio_id = 'a9e1c1a0-0000-4000-8000-000000000003';
delete from public.recursos where negocio_id = 'a9e1c1a0-0000-4000-8000-000000000003';
delete from public.horario_apertura where negocio_id = 'a9e1c1a0-0000-4000-8000-000000000003';

update public.negocios set
  slug = 'talleres-rodas',
  nombre = 'Talleres Rodas',
  sector = 'taller',
  ciudad = 'Lugo',
  direccion = 'Rúa do Exemplo 8, 27003 Lugo',
  telefono = '600 000 000',
  email = 'taller@ejemplo.com',
  descripcion = 'Taller mecánico en Lugo: revisiones, cambio de aceite, frenos, neumáticos, pre-ITV y diagnosis. Pide cita para tu coche online.',
  tema = '{"primario":"#1d4ed8","acento":"#f59e0b","fondo":"#f4f5f7","superficie":"#ffffff","texto":"#111827","suave":"#4b5563","borde":"#dfe3e8","textoSobrePrimario":"#ffffff","fuenteTitulos":"display"}'::jsonb,
  contenido = '{"hero":{"etiqueta":"Taller mecánico · Lugo","titulo":"Tu coche en buenas manos, sin sorpresas en la factura","subtitulo":"Revisiones, frenos, neumáticos y diagnosis para cualquier marca. Te damos el presupuesto antes de tocar nada y te avisamos por WhatsApp cuando el coche está listo.","cta":"Pedir cita","destacados":["Presupuesto sin compromiso","Garantía de 12 meses","Coche de sustitución"]},"sobre":{"titulo":"Un taller de confianza, de los de siempre","texto":["Talleres Rodas abrió en 1994 y sigue siendo un taller familiar. Trabajamos con todas las marcas y con recambios de primera calidad, y mantenemos la garantía oficial de tu coche aunque sea nuevo.","Antes de empezar te explicamos qué le pasa al coche y cuánto va a costar. Si al desmontar aparece algo más, te llamamos: nunca hacemos un trabajo que no hayas aprobado."],"datos":[{"valor":"1994","etiqueta":"desde"},{"valor":"3","etiqueta":"elevadores"},{"valor":"4,8★","etiqueta":"en reseñas"}]},"opiniones":[{"autor":"Ramón P.","texto":"Pedí cita por la web para el cambio de aceite y a la hora y media tenía el coche listo. Precio cerrado, sin sorpresas.","estrellas":5},{"autor":"Noelia C.","texto":"Me encendió un testigo en el viaje y Iria encontró la avería en diez minutos con la diagnosis. Muy honestos.","estrellas":5},{"autor":"Xurxo L.","texto":"Paso aquí la pre-ITV todos los años y nunca me han tirado en la ITV. Recomendables.","estrellas":4}],"faq":[{"pregunta":"¿Mantengo la garantía del fabricante si reviso el coche aquí?","respuesta":"Sí. Seguimos el plan de mantenimiento de tu marca con recambios de calidad equivalente y lo sellamos en el libro de revisiones."},{"pregunta":"¿Cuánto tiempo vais a tener mi coche?","respuesta":"Un cambio de aceite o una pre-ITV, alrededor de una hora. Para trabajos más largos te damos un plazo al dejar el coche y, si hace falta, un coche de sustitución."},{"pregunta":"¿Cómo pago?","respuesta":"Al recoger el coche, con tarjeta, Bizum o efectivo. Para reparaciones grandes podemos fraccionar el pago."}],"reserva":{"tipo":"cita","titulo":"Pide cita para tu coche","texto":"Dinos la matrícula, qué le pasa al coche y cuándo te viene bien traerlo. Te confirmamos la hora por WhatsApp.","etiquetaOpcion":"Qué necesitas","opciones":["Revisión o cambio de aceite","Pre-ITV","Frenos o neumáticos","Se ha encendido un testigo","Otra avería"]},"textosServicios":{"titulo":"Servicios y precios","subtitulo":"Precios con IVA y mano de obra para un turismo. Para furgonetas y SUV grandes, pídenos presupuesto.","nota":"Todas las reparaciones tienen 12 meses de garantía en piezas y mano de obra."}}'::jsonb
where id = 'a9e1c1a0-0000-4000-8000-000000000003';

insert into public.recursos (negocio_id, tipo, nombre, descripcion, capacidad, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Antón', 'Mecánica general y motor', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Iria', 'Electricidad y diagnosis', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Manuel', 'Frenos, suspensión y neumáticos', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'elevador', 'Elevador 1', 'Mecánica general', 1, 10),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'elevador', 'Elevador 2', 'Mecánica general', 1, 11),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'elevador', 'Elevador 3', 'Neumáticos y alineado', 1, 12);

insert into public.servicios (negocio_id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Mantenimiento', 'Cambio de aceite y filtro', 'Aceite homologado para tu motor y revisión de niveles', 69, 'desde 69 €', 45, true, 'cita', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Mantenimiento', 'Revisión oficial', 'Según el plan de tu marca, sellada en el libro', 149, 'desde 149 €', 120, true, 'cita', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Mantenimiento', 'Pre-ITV', 'Repasamos todo lo que miran en la ITV', 35, '', 45, true, 'cita', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Mantenimiento', 'Carga de aire acondicionado', 'Comprobación de fugas y recarga de gas', 59, '', 60, true, 'cita', 1, 3),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Frenos y neumáticos', 'Cambio de pastillas de freno', 'Eje delantero o trasero, con revisión de discos', 89, 'desde 89 €', 60, true, 'cita', 1, 4),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Frenos y neumáticos', 'Montaje de neumáticos', 'Montaje, válvula y equilibrado', 15, '15 €/rueda', 45, true, 'cita', 1, 5),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Frenos y neumáticos', 'Alineado de dirección', 'Con informe antes y después', 45, '', 45, true, 'cita', 1, 6),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Diagnosis y averías', 'Diagnosis electrónica', 'Lectura de averías y testigos del cuadro', 39, '', 30, true, 'cita', 1, 7),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Diagnosis y averías', 'Reparación de averías', 'Te damos el presupuesto antes de empezar', null, 'Presupuesto gratis', null, false, 'cita', 1, 8),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Diagnosis y averías', 'Coche de sustitución', 'Para reparaciones de más de un día', null, 'Gratis', null, false, 'cita', 1, 9);

insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra)
select 'a9e1c1a0-0000-4000-8000-000000000003'::uuid, d, t.abre, t.cierra
  from generate_series(1, 5) as d
 cross join (values ('08:30'::time, '13:30'::time), ('15:30'::time, '19:30'::time)) as t (abre, cierra)
union all
select 'a9e1c1a0-0000-4000-8000-000000000003'::uuid, 6, '09:00'::time, '13:00'::time;

-- Quién hace cada servicio. Lo que no sale aquí lo puede hacer cualquiera del equipo.
insert into public.servicios_recursos (servicio_id, recurso_id)
select s.id, r.id
  from public.servicios s
  join public.recursos r on r.negocio_id = s.negocio_id
 where s.negocio_id = 'a9e1c1a0-0000-4000-8000-000000000003'
   and (s.nombre, r.nombre) in (
     ('Diagnosis electrónica', 'Iria'),
     ('Carga de aire acondicionado', 'Iria'),
     ('Cambio de pastillas de freno', 'Manuel'),
     ('Montaje de neumáticos', 'Manuel'),
     ('Alineado de dirección', 'Manuel'),
     ('Montaje de neumáticos', 'Elevador 3'),
     ('Alineado de dirección', 'Elevador 3')
   );
