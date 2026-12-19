-- ---------------------------------------------------------------------------
-- Asistente con IA en la web de cada negocio.
--
-- Cada conversación se guarda entera (lo que devuelve la API de Claude, tal
-- cual), porque hay que reenviarla sin cambios en el siguiente mensaje. Solo la
-- toca el servidor con la clave secreta: el navegador no puede leerla ni
-- cambiarla, solo recibe el texto de las respuestas.
--
-- «visitante» es un id aleatorio guardado en una cookie del navegador; sirve
-- para los límites de uso de quien no ha iniciado sesión.
-- ---------------------------------------------------------------------------
create table public.conversaciones_asistente (
  id uuid primary key default gen_random_uuid(),
  negocio_id uuid not null references public.negocios (id) on delete cascade,
  usuario_id uuid references public.perfiles (id) on delete set null,
  visitante text not null check (char_length(visitante) between 16 and 64),
  -- Huella de la IP (sha-256), para que borrar la cookie no salte el límite.
  ip text not null default '' check (char_length(ip) <= 64),
  mensajes jsonb not null default '[]'::jsonb check (jsonb_typeof(mensajes) = 'array'),
  -- Mensajes escritos por la persona (sin contar las respuestas ni las herramientas).
  preguntas integer not null default 0 check (preguntas >= 0),
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now()
);

create index conversaciones_asistente_visitante on public.conversaciones_asistente (visitante, actualizada);
create index conversaciones_asistente_ip on public.conversaciones_asistente (ip, actualizada);
create index conversaciones_asistente_actualizada on public.conversaciones_asistente (actualizada);

alter table public.conversaciones_asistente enable row level security;
-- Sin políticas: nadie con sesión la ve. Solo el servidor.
revoke all on public.conversaciones_asistente from public, anon, authenticated;
grant select, insert, update on public.conversaciones_asistente to service_role;

-- Preguntas hechas en las últimas 24 horas: por ese visitante, desde esa IP y en
-- total. El servidor las mira antes de llamar a Claude.
create function public.uso_asistente(p_visitante text, p_ip text)
returns table (visitante integer, ip integer, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(c.preguntas) filter (where c.visitante = p_visitante), 0)::integer,
         coalesce(sum(c.preguntas) filter (where p_ip <> '' and c.ip = p_ip), 0)::integer,
         coalesce(sum(c.preguntas), 0)::integer
    from public.conversaciones_asistente c
   where c.actualizada > now() - interval '24 hours';
$$;

revoke all on function public.uso_asistente(text, text) from public, anon, authenticated;
grant execute on function public.uso_asistente(text, text) to service_role;

-- Las conversaciones se borran a los 7 días.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('borrar-conversaciones-asistente', '15 4 * * *',
      $q$delete from public.conversaciones_asistente where actualizada < now() - interval '7 days'$q$);
  end if;
end;
$$;
