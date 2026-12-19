-- Agenda Local · Validar el tema y los textos de cada negocio en la base de datos
--
-- La web valida con Zod lo que guarda el panel, pero un dueño puede escribir
-- en «tema» y «contenido» directamente con la API de Supabase. Aquí se exige
-- lo mismo en la base de datos:
--   · tema: solo las claves conocidas, colores #rgb/#rrggbb(aa) y una de las tres fuentes,
--   · contenido: solo las secciones conocidas, como mucho 64 KB, y el perfil de
--     Google (si lo hay) con una dirección de Google y el Place ID con su formato.
-- Así nada de lo que un dueño escriba puede acabar como url(...) en el CSS ni
-- como un enlace a otra web.

create function public.tema_valido(p_tema jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select jsonb_typeof(p_tema) = 'object'
     and not exists (
       select 1
         from jsonb_each(p_tema) as t (clave, valor)
        where not (
          (t.clave in ('primario', 'acento', 'fondo', 'superficie', 'texto', 'suave', 'borde', 'textoSobrePrimario')
             and jsonb_typeof(t.valor) = 'string'
             and (t.valor #>> '{}') ~ '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$')
          or (t.clave = 'fuenteTitulos' and (t.valor #>> '{}') in ('serif', 'fraunces', 'display'))
        )
     );
$$;

create function public.contenido_valido(p_contenido jsonb)
returns boolean
language sql
immutable
parallel safe
set search_path = ''
as $$
  select jsonb_typeof(p_contenido) = 'object'
     and octet_length(p_contenido::text) <= 65536
     and not exists (
       select 1 from jsonb_object_keys(p_contenido) as k (clave)
        where k.clave not in ('hero', 'sobre', 'opiniones', 'faq', 'reserva', 'textosServicios', 'google')
     )
     and (
       p_contenido -> 'google' is null
       or (
         jsonb_typeof(p_contenido -> 'google') = 'object'
         and not exists (
           select 1 from jsonb_object_keys(p_contenido -> 'google') as k (clave) where k.clave not in ('perfil', 'placeId')
         )
         and char_length(coalesce(p_contenido #>> '{google,perfil}', '')) <= 300
         and coalesce(p_contenido #>> '{google,perfil}', '') ~* '^(|https://([a-z0-9-]+\.)*(google\.[a-z.]+|goo\.gl|g\.page|maps\.app\.goo\.gl)/[^\s"''<>]*)$'
         and coalesce(p_contenido #>> '{google,placeId}', '') ~ '^(|[A-Za-z0-9_-]{10,200})$'
       )
     );
$$;

-- Las comprobaciones se ejecutan con el papel de quien escribe: el dueño
-- (authenticated) y la clave de servicio tienen que poder llamarlas.
revoke all on function public.tema_valido(jsonb) from public, anon;
revoke all on function public.contenido_valido(jsonb) from public, anon;
grant execute on function public.tema_valido(jsonb) to authenticated, service_role;
grant execute on function public.contenido_valido(jsonb) to authenticated, service_role;

-- «not valid» y después «validate»: si algún negocio ya tuviera algo raro, la
-- migración fallaría aquí y se vería cuál antes de seguir.
alter table public.negocios
  add constraint tema_valido check (public.tema_valido(tema)) not valid,
  add constraint contenido_valido check (public.contenido_valido(contenido)) not valid;
alter table public.negocios validate constraint tema_valido;
alter table public.negocios validate constraint contenido_valido;
