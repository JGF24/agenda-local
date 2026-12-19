import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_CLAVE, SUPABASE_URL, supabaseConfigurado } from "./supabase/config";
import { crearClienteServidor } from "./supabase/servidor";
import type { FichaNegocio, Hueco, MiReserva, NegocioResumen, Recurso, ReservaAgenda, Servicio, SesionConPlazas, Tramo } from "./tipos";

/**
 * Cliente sin sesión, para lo público (el directorio y la web de cada negocio).
 * Ve solo lo que la base de datos enseña a cualquiera: los negocios publicados.
 */
function clientePublico() {
  return createClient(SUPABASE_URL, SUPABASE_CLAVE, { auth: { persistSession: false, autoRefreshToken: false } });
}

const CAMPOS_NEGOCIO =
  "id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, zona_horaria, horas_cancelacion, tema, contenido, publicado, demo";

/** Negocios publicados, para el directorio de la portada. */
export async function negociosPublicados({ soloDemo = false }: { soloDemo?: boolean } = {}): Promise<NegocioResumen[]> {
  if (!supabaseConfigurado()) return [];
  let consulta = clientePublico().from("negocios").select("id, slug, nombre, sector, ciudad, descripcion, tema").eq("publicado", true);
  if (soloDemo) consulta = consulta.eq("demo", true);
  const { data, error } = await consulta.order("nombre");
  if (error) throw new Error(`No se han podido leer los negocios: ${error.message}`);
  return (data ?? []) as NegocioResumen[];
}

/** Todo lo de la web pública de un negocio, o null si no existe o no está publicado. */
export async function fichaNegocio(slug: string): Promise<FichaNegocio | null> {
  if (!supabaseConfigurado()) return null;
  const supabase = clientePublico();

  const { data: negocio, error } = await supabase
    .from("negocios")
    .select(CAMPOS_NEGOCIO)
    .eq("slug", slug)
    .eq("publicado", true)
    .maybeSingle();
  if (error) throw new Error(`No se ha podido leer el negocio: ${error.message}`);
  if (!negocio) return null;

  const [servicios, recursos, horario] = await Promise.all([
    supabase
      .from("servicios")
      .select("id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden, cobro, senal_centimos")
      .eq("negocio_id", negocio.id)
      .eq("activo", true)
      .order("orden")
      .order("id"),
    supabase
      .from("recursos")
      .select("id, tipo, nombre, descripcion, capacidad, orden")
      .eq("negocio_id", negocio.id)
      .eq("activo", true)
      .order("orden")
      .order("id"),
    supabase.from("horario_apertura").select("dia_semana, abre, cierra").eq("negocio_id", negocio.id).order("dia_semana").order("abre"),
  ]);
  for (const r of [servicios, recursos, horario]) {
    if (r.error) throw new Error(`No se ha podido leer el negocio: ${r.error.message}`);
  }

  return {
    ...(negocio as Omit<FichaNegocio, "servicios" | "recursos" | "horario">),
    // numeric llega como texto desde PostgREST si no cabe en un número de JS; aquí siempre cabe.
    servicios: (servicios.data ?? []).map((s) => ({ ...s, precio: s.precio === null ? null : Number(s.precio) })) as Servicio[],
    recursos: (recursos.data ?? []) as Recurso[],
    horario: (horario.data ?? []) as Tramo[],
  };
}

// ---------------------------------------------------------------------------
// Reservas. Estas consultas van con la sesión del visitante (si la tiene), así
// que la base de datos aplica sus reglas: cada uno ve lo que le toca.
// ---------------------------------------------------------------------------

/** Huecos libres de un servicio de cita en un día «AAAA-MM-DD». */
export async function huecosLibres(servicio: number, dia: string): Promise<Hueco[]> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("huecos_libres", { p_servicio: servicio, p_dia: dia });
  if (error) throw new Error(`No se han podido leer los huecos: ${error.message}`);
  return (data ?? []) as Hueco[];
}

/** Próximas sesiones de clase de un negocio con sus plazas. */
export async function sesionesConPlazas(negocio: string, dias = 7): Promise<SesionConPlazas[]> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("sesiones_con_plazas", { p_negocio: negocio, p_dias: dias });
  if (error) throw new Error(`No se han podido leer las clases: ${error.message}`);
  return (data ?? []) as SesionConPlazas[];
}

/** Las reservas de quien ha iniciado sesión, en todos sus negocios: las próximas y las de los últimos 30 días. */
export async function misReservas(usuario: string): Promise<MiReserva[]> {
  const supabase = await crearClienteServidor();
  const desde = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("reservas")
    .select(
      "id, empieza, termina, estado, pago_pendiente_hasta, pago:pagos(id, concepto, importe_centimos, estado, stripe_url), negocio:negocios(nombre, slug, zona_horaria, horas_cancelacion), servicio:servicios(nombre), recurso:recursos!recurso_id(nombre), puesto:recursos!puesto_id(nombre)",
    )
    .eq("cliente_id", usuario)
    .gte("empieza", desde)
    .order("empieza");
  if (error) throw new Error(`No se han podido leer tus reservas: ${error.message}`);
  return (data ?? []) as unknown as MiReserva[];
}

/** Reservas de un negocio entre dos instantes (la agenda del equipo). */
export async function agendaNegocio(negocio: string, desde: string, hasta: string): Promise<ReservaAgenda[]> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("reservas")
    .select(
      "id, empieza, termina, estado, origen, sesion_id, pago_pendiente_hasta, pago:pagos(concepto, importe_centimos, estado), servicio:servicios(nombre), recurso:recursos!recurso_id(nombre), puesto:recursos!puesto_id(nombre), cliente:perfiles(nombre, email, telefono)",
    )
    .eq("negocio_id", negocio)
    .gte("empieza", desde)
    .lt("empieza", hasta)
    .order("empieza");
  if (error) throw new Error(`No se ha podido leer la agenda: ${error.message}`);
  return (data ?? []) as unknown as ReservaAgenda[];
}
