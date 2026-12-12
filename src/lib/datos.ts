import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_CLAVE, SUPABASE_URL, supabaseConfigurado } from "./supabase/config";
import type { FichaNegocio, NegocioResumen, Recurso, Servicio, Tramo } from "./tipos";

/**
 * Cliente sin sesión, para lo público (el directorio y la web de cada negocio).
 * Ve solo lo que la base de datos enseña a cualquiera: los negocios publicados.
 */
function clientePublico() {
  return createClient(SUPABASE_URL, SUPABASE_CLAVE, { auth: { persistSession: false, autoRefreshToken: false } });
}

const CAMPOS_NEGOCIO =
  "id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, zona_horaria, tema, contenido, publicado, demo";

/** Negocios publicados, para el directorio de la portada. */
export async function negociosPublicados(): Promise<NegocioResumen[]> {
  if (!supabaseConfigurado()) return [];
  const { data, error } = await clientePublico()
    .from("negocios")
    .select("id, slug, nombre, sector, ciudad, descripcion, tema")
    .eq("publicado", true)
    .order("nombre");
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
      .select("id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden")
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
