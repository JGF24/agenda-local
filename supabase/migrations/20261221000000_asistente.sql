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
  -- Mientras Claude responde, la conversación está ocupada (una pregunta cada vez).
  en_curso_desde timestamptz,
  -- Reserva que el asistente ha propuesto y espera a que la persona confirme.
  propuesta jsonb,
  creada timestamptz not null default now(),
  actualizada timestamptz not null default now()
);

create index conversaciones_asistente_visitante on public.conversaciones_asistente (visitante, actualizada);
create index conversaciones_asistente_ip on public.conversaciones_asistente (ip, actualizada);
create index conversaciones_asistente_actualizada on public.conversaciones_asistente (actualizada);

alter table public.conversaciones_asistente enable row level security;
-- Sin políticas: nadie con sesión la ve. Solo el servidor.
revoke all on public.conversaciones_asistente from public, anon, authenticated;
grant select, update on public.conversaciones_asistente to service_role;

-- ---------------------------------------------------------------------------
-- Apartar una pregunta antes de llamar a Claude, en un solo paso: comprueba los
-- límites (por conversación, por navegador, por IP y en total en 24 horas),
-- suma la pregunta y marca la conversación como ocupada. La pregunta cuenta
-- aunque luego falle, para que nadie gaste sin límite repitiendo peticiones.
-- Un cerrojo hace que dos peticiones a la vez no lean el mismo uso.
--
-- Devuelve el estado ('ok', 'ocupado', 'limite_conversacion', 'limite_diario'),
-- el id de la conversación (nueva si no vale la que llega), su historial y la
-- reserva propuesta en el turno anterior.
-- ---------------------------------------------------------------------------
create function public.apartar_pregunta(
  p_negocio uuid,
  p_conversacion uuid,
  p_visitante text,
  p_ip text,
  p_usuario uuid,
  p_por_conversacion integer,
  p_por_visitante integer,
  p_por_ip integer,
  p_total integer
)
returns table (estado text, conversacion uuid, mensajes jsonb, propuesta jsonb)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila public.conversaciones_asistente;
  v_visitante integer;
  v_ip integer;
  v_total integer;
begin
  perform pg_advisory_xact_lock(hashtext('apartar_pregunta'));

  if p_conversacion is not null then
    select * into v_fila from public.conversaciones_asistente c
     where c.id = p_conversacion and c.negocio_id = p_negocio and c.visitante = p_visitante;
  end if;

  if v_fila.id is not null then
    if v_fila.en_curso_desde > now() - interval '2 minutes' then
      return query select 'ocupado', v_fila.id, null::jsonb, null::jsonb;
      return;
    end if;
    if v_fila.preguntas >= p_por_conversacion then
      return query select 'limite_conversacion', v_fila.id, null::jsonb, null::jsonb;
      return;
    end if;
  end if;

  select coalesce(sum(c.preguntas) filter (where c.visitante = p_visitante), 0),
         coalesce(sum(c.preguntas) filter (where p_ip <> '' and c.ip = p_ip), 0),
         coalesce(sum(c.preguntas), 0)
    into v_visitante, v_ip, v_total
    from public.conversaciones_asistente c
   where c.actualizada > now() - interval '24 hours';

  if v_visitante >= p_por_visitante or v_ip >= p_por_ip or v_total >= p_total then
    return query select 'limite_diario', v_fila.id, null::jsonb, null::jsonb;
    return;
  end if;

  if v_fila.id is null then
    insert into public.conversaciones_asistente (negocio_id, usuario_id, visitante, ip, preguntas, en_curso_desde)
    values (p_negocio, p_usuario, p_visitante, p_ip, 1, now())
    returning * into v_fila;
  else
    update public.conversaciones_asistente
       set preguntas = preguntas + 1, en_curso_desde = now(), actualizada = now(), ip = p_ip,
           usuario_id = coalesce(p_usuario, usuario_id)
     where id = v_fila.id
    returning * into v_fila;
  end if;

  return query select 'ok', v_fila.id, v_fila.mensajes, v_fila.propuesta;
end;
$$;

revoke all on function public.apartar_pregunta(uuid, uuid, text, text, uuid, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.apartar_pregunta(uuid, uuid, text, text, uuid, integer, integer, integer, integer) to service_role;

-- Las conversaciones se borran a los 7 días.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('borrar-conversaciones-asistente', '15 4 * * *',
      $q$delete from public.conversaciones_asistente where actualizada < now() - interval '7 days'$q$);
  else
    raise warning 'Sin pg_cron: las conversaciones del asistente no se borrarán solas a los 7 días.';
  end if;
end;
$$;
