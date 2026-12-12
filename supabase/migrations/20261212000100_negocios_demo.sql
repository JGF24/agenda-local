-- Agenda Local · Negocios de la demostración pública
-- Todos son ficticios. Salen de las demos de webs-negocio (Lúa Estudio, FisioMar
-- y Casa Breogán) y de Forja Gym (forja-gestion). Para cambiar un negocio de
-- la demo, crea una migración nueva: esta no se vuelve a tocar.

-- Lúa Estudio
insert into public.negocios (id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, tema, contenido, publicado, demo) values
  ('a9e1c1a0-0000-4000-8000-000000000001', 'lua-estudio', 'Lúa Estudio', 'peluqueria', 'A Coruña', 'Rúa do Exemplo 12, 15001 A Coruña', '600 000 000', 'hola@ejemplo.com', 'Peluquería en A Coruña: corte, color, mechas balayage y tratamientos. Reserva tu cita online en un minuto.',
   '{"primario":"#a84a62","acento":"#d9a35b","fondo":"#fbf6f3","superficie":"#ffffff","texto":"#2b2024","suave":"#76666b","borde":"#eadfdb","textoSobrePrimario":"#ffffff","fuenteTitulos":"fraunces"}'::jsonb,
   '{"hero":{"etiqueta":"Peluquería · A Coruña","titulo":"Tu pelo, como siempre lo imaginaste","subtitulo":"Corte, color y tratamientos con productos veganos y sin prisas. Te asesoramos antes de empezar para que salgas exactamente como querías.","cta":"Reservar cita","destacados":["Diagnóstico capilar gratis","Productos veganos","Cita en 1 minuto"]},"sobre":{"titulo":"Un estudio pequeño, a propósito","texto":["En Lúa trabajamos con pocas citas al día para dedicarte el tiempo que necesitas. Antes de cortar o teñir hablamos contigo, miramos tu pelo y te contamos qué va a funcionar y qué no.","Usamos productos veganos y sin amoniaco, y te enseñamos a peinarte en casa para que el resultado dure."],"datos":[{"valor":"12","etiqueta":"años de oficio"},{"valor":"4,9★","etiqueta":"en reseñas"},{"valor":"+3.000","etiqueta":"clientas y clientes"}]},"opiniones":[{"autor":"María P.","texto":"Llevaba años sin atreverme con el balayage y Uxía me lo explicó todo antes de empezar. Me encanta cómo ha quedado.","estrellas":5},{"autor":"Iago R.","texto":"Corte rápido y bien hecho, y reservar desde el móvil es comodísimo.","estrellas":5},{"autor":"Carmen L.","texto":"Trato cercano y nada de prisas. El tratamiento de hidratación me ha salvado el pelo.","estrellas":5}],"faq":[{"pregunta":"¿Tengo que pagar algo al reservar?","respuesta":"No. Reservas gratis y pagas en el salón con tarjeta, Bizum o efectivo."},{"pregunta":"¿Puedo cambiar o anular mi cita?","respuesta":"Sí, avísanos por WhatsApp con al menos 24 horas y la cambiamos sin problema."},{"pregunta":"¿Hacéis prueba de color?","respuesta":"Sí. Si es tu primera vez con nosotros te hacemos una prueba de alergia 48 horas antes de cualquier tinte."}],"reserva":{"tipo":"cita","titulo":"Reserva tu cita","texto":"Elige servicio, día y hora. Te confirmamos por WhatsApp en menos de una hora.","etiquetaOpcion":"Servicio","opciones":["Corte y peinado","Corte caballero","Tinte raíz","Mechas balayage","Tratamiento","No lo sé, quiero asesoramiento"]},"textosServicios":{"titulo":"Servicios y precios","subtitulo":"Precios orientativos. El precio final depende del largo y del estado de tu pelo; te lo confirmamos antes de empezar.","nota":""}}'::jsonb,
   true, true);

insert into public.recursos (negocio_id, tipo, nombre, descripcion, capacidad, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000001', 'profesional', 'Uxía', 'Color y balayage', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'profesional', 'Brais', 'Corte y barbería', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'profesional', 'Noa', 'Tratamientos y recogidos', 1, 2);

insert into public.servicios (negocio_id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Corte', 'Corte y peinado', 'Lavado, corte y secado', 28, '', 45, true, 'cita', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Corte', 'Corte caballero', 'Incluye lavado y acabado', 16, '', 30, true, 'cita', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Corte', 'Corte infantil', 'Hasta 12 años', 12, '', 20, true, 'cita', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Corte', 'Peinado / recogido', 'Para eventos y bodas', 35, 'desde 35 €', 60, true, 'cita', 1, 3),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Color', 'Tinte raíz', 'Color sin amoniaco', 32, '', 60, true, 'cita', 1, 4),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Color', 'Mechas balayage', 'Iluminación natural a mano alzada', 75, 'desde 75 €', 150, true, 'cita', 1, 5),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Color', 'Baño de color', 'Brillo y matiz', 25, '', 40, true, 'cita', 1, 6),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Tratamientos', 'Hidratación profunda', 'Para pelo seco o castigado', 20, '', 30, true, 'cita', 1, 7),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Tratamientos', 'Alisado de keratina', 'Hasta 4 meses de duración', 90, 'desde 90 €', 120, true, 'cita', 1, 8),
  ('a9e1c1a0-0000-4000-8000-000000000001', 'Tratamientos', 'Ritual anticaída', 'Masaje y ampollas', 24, '', 40, true, 'cita', 1, 9);

insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra) values
  ('a9e1c1a0-0000-4000-8000-000000000001', 2, '09:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 2, '16:00', '20:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 3, '09:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 3, '16:00', '20:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 4, '09:30', '20:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 5, '09:30', '20:00'),
  ('a9e1c1a0-0000-4000-8000-000000000001', 6, '09:00', '14:00');

-- FisioMar
insert into public.negocios (id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, tema, contenido, publicado, demo) values
  ('a9e1c1a0-0000-4000-8000-000000000002', 'fisiomar', 'FisioMar', 'fisioterapia', 'Santiago de Compostela', 'Rúa do Exemplo 45, 15701 Santiago de Compostela', '600 000 000', 'citas@ejemplo.com', 'Clínica de fisioterapia en Santiago: dolor de espalda, lesiones deportivas, suelo pélvico y rehabilitación. Pide cita online.',
   '{"primario":"#0f766e","acento":"#38bdf8","fondo":"#f3f8f8","superficie":"#ffffff","texto":"#0f2a2a","suave":"#557070","borde":"#d8e6e6","textoSobrePrimario":"#ffffff","fuenteTitulos":"display"}'::jsonb,
   '{"hero":{"etiqueta":"Fisioterapia · Santiago de Compostela","titulo":"Vuelve a moverte sin dolor","subtitulo":"Valoramos tu caso en la primera sesión y te damos un plan claro: cuántas sesiones necesitas, qué ejercicios hacer en casa y cuándo vas a notar la mejora.","cta":"Pedir cita","destacados":["Primera valoración incluida","Sesiones de 50 min","Fisios colegiados"]},"sobre":{"titulo":"Te explicamos qué te pasa y por qué","texto":["En FisioMar no hay máquinas que trabajen por nosotros: cada sesión es individual y con el mismo fisioterapeuta de principio a fin.","Al terminar cada sesión te llevas los ejercicios que debes hacer en casa, en vídeo, para que la mejora dure también fuera de la consulta."],"datos":[{"valor":"8","etiqueta":"años en Santiago"},{"valor":"50 min","etiqueta":"por sesión"},{"valor":"4,9★","etiqueta":"en reseñas"}]},"opiniones":[{"autor":"Andrés V.","texto":"Llegué con una lumbalgia de meses y en cuatro sesiones estaba entrenando otra vez. Explican todo muy bien.","estrellas":5},{"autor":"Elena G.","texto":"Sabela me ayudó muchísimo en el posparto. Trato cercano y profesional.","estrellas":5},{"autor":"Xoán B.","texto":"Pedir cita por la web es rapidísimo y siempre son puntuales.","estrellas":5}],"faq":[{"pregunta":"¿Necesito informe médico?","respuesta":"No es obligatorio. Si tienes pruebas (resonancia, radiografía…) tráelas a la primera visita."},{"pregunta":"¿Cuántas sesiones voy a necesitar?","respuesta":"Depende de cada caso. Tras la primera valoración te damos una estimación por escrito."},{"pregunta":"¿Qué ropa llevo?","respuesta":"Ropa cómoda. Si es por la rodilla o el tobillo, mejor pantalón corto."}],"reserva":{"tipo":"consulta","titulo":"Pide tu cita","texto":"Cuéntanos qué te pasa y cuándo te viene bien. Te llamamos o escribimos para confirmar.","etiquetaOpcion":"Motivo de la consulta","opciones":["Dolor de espalda o cuello","Lesión deportiva","Suelo pélvico","Rehabilitación tras operación","Otro motivo"]},"textosServicios":{"titulo":"Tratamientos","subtitulo":"Todas las sesiones son individuales y duran 50 minutos.","nota":"Trabajamos con las principales mutuas deportivas. Pregúntanos por la tuya."}}'::jsonb,
   true, true);

insert into public.recursos (negocio_id, tipo, nombre, descripcion, capacidad, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000002', 'profesional', 'Laura', 'Fisioterapia deportiva', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'profesional', 'Diego', 'Espalda y cuello', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'profesional', 'Sabela', 'Suelo pélvico', 1, 2);

insert into public.servicios (negocio_id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Sesiones', 'Primera visita y valoración', 'Exploración, diagnóstico y primer tratamiento', 45, '', 60, true, 'cita', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Sesiones', 'Fisioterapia general', 'Espalda, cuello, hombro, rodilla…', 40, '', 50, true, 'cita', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Sesiones', 'Fisioterapia deportiva', 'Lesiones, readaptación y prevención', 42, '', 50, true, 'cita', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Sesiones', 'Suelo pélvico', 'Embarazo, posparto e incontinencia', 45, '', 50, true, 'cita', 1, 3),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Sesiones', 'Punción seca', 'Para puntos gatillo y contracturas', null, '+10 €', null, false, 'cita', 1, 4),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Bonos', 'Bono 5 sesiones', 'Válido 3 meses', 185, '', null, false, 'cita', 1, 5),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Bonos', 'Bono 10 sesiones', 'Válido 6 meses', 350, '', null, false, 'cita', 1, 6),
  ('a9e1c1a0-0000-4000-8000-000000000002', 'Bonos', 'Ejercicio terapéutico en grupo', '4 sesiones al mes, máximo 6 personas', 60, '60 €/mes', null, false, 'cita', 1, 7);

insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra) values
  ('a9e1c1a0-0000-4000-8000-000000000002', 1, '08:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 1, '15:30', '21:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 2, '08:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 2, '15:30', '21:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 3, '08:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 3, '15:30', '21:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 4, '08:30', '14:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 4, '15:30', '21:00'),
  ('a9e1c1a0-0000-4000-8000-000000000002', 5, '08:30', '15:00');

-- Casa Breogán
insert into public.negocios (id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, tema, contenido, publicado, demo) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 'casa-breogan', 'Casa Breogán', 'restaurante', 'Ferrol', 'Praza do Exemplo 3, 15402 Ferrol', '600 000 000', 'reservas@ejemplo.com', 'Restaurante de cocina gallega en Ferrol: marisco, carnes a la brasa y menú del día. Reserva mesa online.',
   '{"primario":"#c8553d","acento":"#e3b25f","fondo":"#17120f","superficie":"#221b17","texto":"#f4ede4","suave":"#b5a89b","borde":"#3a302a","textoSobrePrimario":"#ffffff","fuenteTitulos":"serif"}'::jsonb,
   '{"hero":{"etiqueta":"Cocina gallega · Ferrol","titulo":"Producto de aquí, cocinado sin prisa","subtitulo":"Marisco de la lonja, carne a la brasa y los postres de la abuela. Menú del día de lunes a viernes por 15 €.","cta":"Reservar mesa","destacados":["Menú del día 15 €","Terraza","Opciones sin gluten"]},"sobre":{"titulo":"Tres generaciones en la misma cocina","texto":["Casa Breogán abrió como taberna de barrio y hoy la lleva la tercera generación de la familia. Seguimos comprando el pescado cada mañana en la lonja y la verdura a productores de la comarca.","Tenemos comedor para 60 personas, terraza en temporada y un reservado para comidas de empresa y celebraciones."],"datos":[{"valor":"1968","etiqueta":"desde"},{"valor":"60","etiqueta":"plazas en sala"},{"valor":"4,7★","etiqueta":"en reseñas"}]},"opiniones":[{"autor":"Pablo M.","texto":"El pulpo, de los mejores que he comido. Reservamos por la web para ocho y nos tenían la mesa lista.","estrellas":5},{"autor":"Lucía F.","texto":"Menú del día casero y abundante. Volveremos por el arroz de bogavante.","estrellas":5},{"autor":"Martín S.","texto":"Trato familiar y producto de calidad. La tarta de Santiago, imprescindible.","estrellas":4}],"faq":[{"pregunta":"¿Tenéis opciones sin gluten?","respuesta":"Sí, la mayoría de platos de la carta se pueden preparar sin gluten. Avísanos al reservar."},{"pregunta":"¿Se puede reservar para grupos?","respuesta":"Sí, hasta 25 personas en el reservado. Para grupos de más de 10 preparamos un menú cerrado."},{"pregunta":"¿Admitís mascotas?","respuesta":"En la terraza, siempre. Dentro del comedor, solo perros de asistencia."}],"reserva":{"tipo":"mesa","titulo":"Reserva tu mesa","texto":"Dinos cuántos sois y a qué hora venís. Te confirmamos por WhatsApp en menos de una hora.","etiquetaOpcion":"Zona","opciones":["Comedor","Terraza","Reservado (grupos)"]},"textosServicios":{"titulo":"Nuestra carta","subtitulo":"Cambiamos algunos platos según lo que llega cada día de la lonja y de la huerta.","nota":"Consulta con nosotros cualquier alergia o intolerancia: adaptamos los platos siempre que podemos."}}'::jsonb,
   true, true);

insert into public.recursos (negocio_id, tipo, nombre, descripcion, capacidad, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Rosa', 'Cocina', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Antón', 'Sala y bodega', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'profesional', 'Lois', 'Brasa', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (1)', 'Comedor', 2, 10),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (2)', 'Comedor', 2, 11),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (3)', 'Comedor', 2, 12),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (4)', 'Comedor', 2, 13),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (5)', 'Comedor', 2, 14),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 2 (6)', 'Comedor', 2, 15),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (1)', 'Comedor', 4, 16),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (2)', 'Comedor', 4, 17),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (3)', 'Comedor', 4, 18),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (4)', 'Comedor', 4, 19),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (5)', 'Comedor', 4, 20),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Comedor · mesa para 4 (6)', 'Comedor', 4, 21),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Terraza · mesa para 4 (1)', 'Terraza', 4, 22),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Terraza · mesa para 4 (2)', 'Terraza', 4, 23),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Terraza · mesa para 4 (3)', 'Terraza', 4, 24),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Terraza · mesa para 4 (4)', 'Terraza', 4, 25),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'mesa', 'Reservado', 'Grupos de hasta 25', 25, 26);

insert into public.servicios (negocio_id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Para compartir', 'Pulpo á feira', 'Con cachelos y pimentón de la Vera', 16, '', null, false, 'cita', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Para compartir', 'Pimientos de Padrón', 'Unos pican y otros no', 7, '', null, false, 'cita', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Para compartir', 'Croquetas caseras de lacón', '8 unidades', 10, '', null, false, 'cita', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Para compartir', 'Empanada de zamburiñas', 'Masa de maíz hecha en casa', 12, '', null, false, 'cita', 1, 3),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Del mar', 'Merluza a la gallega', 'Con ajada y patata', 19, '', null, false, 'cita', 1, 4),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Del mar', 'Arroz meloso de bogavante', 'Mínimo 2 personas, precio por persona', 24, '', null, false, 'cita', 1, 5),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Del mar', 'Zamburiñas a la plancha', 'Docena', 15, '', null, false, 'cita', 1, 6),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'De la tierra', 'Chuletón de vaca gallega', '1 kg a la brasa, para compartir', 48, '', null, false, 'cita', 1, 7),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'De la tierra', 'Raxo con patatas', 'Lomo de cerdo adobado', 13, '', null, false, 'cita', 1, 8),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'De la tierra', 'Secreto ibérico', 'Con pimientos asados', 17, '', null, false, 'cita', 1, 9),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Postres', 'Tarta de Santiago', 'Receta de la casa', 6, '', null, false, 'cita', 1, 10),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Postres', 'Filloas rellenas', 'Con crema y miel', 6, '', null, false, 'cita', 1, 11),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Postres', 'Queso de tetilla con membrillo', '', 7, '', null, false, 'cita', 1, 12),
  ('a9e1c1a0-0000-4000-8000-000000000003', 'Reservas', 'Mesa', 'Comida o cena', null, '', 90, true, 'mesa', 25, 13);

insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra) values
  ('a9e1c1a0-0000-4000-8000-000000000003', 1, '13:00', '16:00'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 3, '13:00', '16:00'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 3, '20:30', '23:30'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 4, '13:00', '16:00'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 4, '20:30', '23:30'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 5, '13:00', '16:00'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 5, '20:30', '23:59'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 6, '13:00', '16:30'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 6, '20:30', '23:59'),
  ('a9e1c1a0-0000-4000-8000-000000000003', 7, '13:00', '16:30');

-- Forja Gym (el gimnasio de forja-gestion)
insert into public.negocios (id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, tema, contenido, publicado, demo) values
  ('a9e1c1a0-0000-4000-8000-000000000004', 'forja-gym', 'Forja Gym', 'gimnasio', 'Ferrol', 'Rúa do Exemplo 40, 15402 Ferrol', '600 000 000', 'hola@ejemplo.com',
   'Gimnasio en Ferrol con sala 24/7, clases colectivas y entrenamiento personal. Reserva tu plaza en las clases desde el móvil.',
   '{"primario":"#ff5a1f","acento":"#fbbf24","fondo":"#0d0d0f","superficie":"#17171b","texto":"#f3f1ec","suave":"#a4a4ad","borde":"#2c2c34","textoSobrePrimario":"#ffffff","fuenteTitulos":"display"}'::jsonb,
   '{"hero":{"etiqueta":"Gimnasio · Ferrol","titulo":"Entrena a tu ritmo, con quien sabe","subtitulo":"Sala abierta 24/7 y diez clases colectivas a la semana. Reserva tu plaza en un clic y entrena con el aforo justo.","cta":"Reservar clase","destacados":["Sala 24/7","10 clases distintas","Primera clase gratis"]},"sobre":{"titulo":"Un gimnasio de barrio, con método","texto":["En Forja no hay colas en las máquinas: el aforo de cada clase está pensado para que el entrenador te corrija de verdad.","Tanto si empiezas como si vienes a competir, te hacemos un plan y lo revisamos contigo cada mes."],"datos":[{"valor":"24/7","etiqueta":"sala abierta"},{"valor":"10","etiqueta":"clases distintas"},{"valor":"4,8★","etiqueta":"en reseñas"}]},"opiniones":[{"autor":"Laura M.","texto":"Las clases de boxeo son lo mejor de mi semana. Grupos pequeños y muy bien llevados.","estrellas":5},{"autor":"Pablo S.","texto":"Reservar desde el móvil y saber que tengo plaza me ha hecho no faltar nunca.","estrellas":5},{"autor":"Sara T.","texto":"Empecé sin saber nada y en tres meses levanto el doble. Gracias, Marta.","estrellas":5}],"faq":[{"pregunta":"¿Puedo probar antes de apuntarme?","respuesta":"Sí, la primera clase es gratis. Resérvala desde la web y ven 10 minutos antes."},{"pregunta":"¿Qué planes incluyen las clases?","respuesta":"Premium y Élite. El plan Básico da acceso a la sala."},{"pregunta":"¿Hay permanencia?","respuesta":"No. Pagas mes a mes y puedes cancelar cuando quieras."}],"reserva":{"tipo":"clase","titulo":"Reserva tu plaza","texto":"Elige clase y hora. Si ya no quedan plazas, te avisamos cuando se libere una.","etiquetaOpcion":"Clase","opciones":[]},"textosServicios":{"titulo":"Clases y planes","subtitulo":"Todas las clases tienen aforo limitado para que el entrenador pueda corregirte.","nota":""}}'::jsonb,
   true, true);

insert into public.recursos (negocio_id, tipo, nombre, descripcion, capacidad, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000004', 'profesional', 'Marta', 'Fuerza y powerlifting', 1, 0),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'profesional', 'Dani', 'Boxeo y HIIT', 1, 1),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'profesional', 'Lucía', 'Yoga, pilates y movilidad', 1, 2),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'sala', 'Sala de clases', 'Planta baja', 16, 10),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'sala', 'Box de ciclo', 'Primera planta', 15, 11);

insert into public.servicios (negocio_id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden) values
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'HIIT Express', 'Intervalos de alta intensidad para empezar el día.', null, 'Incluida en Premium', 30, true, 'clase', 16, 0),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'Yoga Flow', 'Movilidad, respiración y fuerza suave.', null, 'Incluida en Premium', 60, true, 'clase', 12, 1),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'Spinning', 'Ciclismo indoor con música.', null, 'Incluida en Premium', 45, true, 'clase', 15, 2),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'Boxeo', 'Técnica y saco, para todos los niveles.', null, 'Incluida en Premium', 60, true, 'clase', 10, 3),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'Fuerza total', 'Trabajo de fuerza con barra y mancuernas.', null, 'Incluida en Premium', 50, true, 'clase', 12, 4),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Clases', 'Pilates', 'Control postural y core.', null, 'Incluida en Premium', 50, true, 'clase', 12, 5),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Planes', 'Básico', 'Sala de 6:00 a 23:00', 29, '29 €/mes', null, false, 'cita', 1, 10),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Planes', 'Premium', 'Acceso 24/7, clases colectivas y wellness', 45, '45 €/mes', null, false, 'cita', 1, 11),
  ('a9e1c1a0-0000-4000-8000-000000000004', 'Planes', 'Élite', 'Todo lo de Premium, entrenador personal y nutrición', 79, '79 €/mes', null, false, 'cita', 1, 12);

insert into public.horario_apertura (negocio_id, dia_semana, abre, cierra)
select 'a9e1c1a0-0000-4000-8000-000000000004'::uuid, d, '06:00'::time, '23:00'::time from generate_series(1, 5) as d
union all
select 'a9e1c1a0-0000-4000-8000-000000000004'::uuid, d, '08:00'::time, '21:00'::time from generate_series(6, 7) as d;

-- Qué profesional hace cada servicio. Lo que no sale aquí lo puede hacer cualquiera del equipo.
insert into public.servicios_recursos (servicio_id, recurso_id)
select s.id, r.id
  from public.servicios s
  join public.recursos r on r.negocio_id = s.negocio_id
 where (s.negocio_id, s.nombre, r.nombre) in (
   ('a9e1c1a0-0000-4000-8000-000000000001'::uuid, 'Mechas balayage', 'Uxía'),
   ('a9e1c1a0-0000-4000-8000-000000000001'::uuid, 'Tinte raíz', 'Uxía'),
   ('a9e1c1a0-0000-4000-8000-000000000001'::uuid, 'Baño de color', 'Uxía'),
   ('a9e1c1a0-0000-4000-8000-000000000001'::uuid, 'Corte caballero', 'Brais'),
   ('a9e1c1a0-0000-4000-8000-000000000001'::uuid, 'Peinado / recogido', 'Noa'),
   ('a9e1c1a0-0000-4000-8000-000000000004'::uuid, 'HIIT Express', 'Dani'),
   ('a9e1c1a0-0000-4000-8000-000000000004'::uuid, 'Boxeo', 'Dani'),
   ('a9e1c1a0-0000-4000-8000-000000000004'::uuid, 'Fuerza total', 'Marta'),
   ('a9e1c1a0-0000-4000-8000-000000000004'::uuid, 'Yoga Flow', 'Lucía'),
   ('a9e1c1a0-0000-4000-8000-000000000004'::uuid, 'Pilates', 'Lucía')
 );
