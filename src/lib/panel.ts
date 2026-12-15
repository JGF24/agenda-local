import "server-only";
import { crearClienteServidor } from "./supabase/servidor";
import type { ClaseSemanal, MiembroEquipo, Negocio, RecursoPanel, ServicioPanel, TramoPanel } from "./tipos";

/**
 * Lecturas del panel de gestión. Van con la sesión del dueño, así que la base
 * de datos solo devuelve lo de sus negocios (y también lo desactivado).
 */

function comprobar<T>(resultado: { data: T | null; error: { message: string } | null }, que: string): T {
  if (resultado.error) throw new Error(`No se ha podido leer ${que}: ${resultado.error.message}`);
  return (resultado.data ?? []) as T;
}

export async function serviciosDelNegocio(negocio: string): Promise<ServicioPanel[]> {
  const supabase = await crearClienteServidor();
  const datos = comprobar(
    await supabase
      .from("servicios")
      .select("id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden, activo")
      .eq("negocio_id", negocio)
      .order("orden")
      .order("id"),
    "el catálogo",
  ) as ServicioPanel[];
  return datos.map((s) => ({ ...s, precio: s.precio === null ? null : Number(s.precio) }));
}

export async function recursosDelNegocio(negocio: string): Promise<RecursoPanel[]> {
  const supabase = await crearClienteServidor();
  const [recursos, asignados] = await Promise.all([
    supabase
      .from("recursos")
      .select("id, tipo, nombre, descripcion, capacidad, orden, activo")
      .eq("negocio_id", negocio)
      .order("orden")
      .order("id"),
    supabase.from("servicios_recursos").select("servicio_id, recurso_id, recurso:recursos!inner(negocio_id)").eq("recurso.negocio_id", negocio),
  ]);
  const filas = comprobar(recursos, "el equipo") as Omit<RecursoPanel, "servicios">[];
  const pares = comprobar(asignados, "qué hace cada profesional") as { servicio_id: number; recurso_id: number }[];
  return filas.map((r) => ({ ...r, servicios: pares.filter((p) => p.recurso_id === r.id).map((p) => p.servicio_id) }));
}

export async function horarioDelNegocio(negocio: string): Promise<{ tramos: TramoPanel[]; clases: ClaseSemanal[] }> {
  const supabase = await crearClienteServidor();
  const [tramos, clases] = await Promise.all([
    supabase.from("horario_apertura").select("id, dia_semana, abre, cierra").eq("negocio_id", negocio).order("dia_semana").order("abre"),
    supabase.from("horario_clases").select("id, servicio_id, recurso_id, dia_semana, hora").eq("negocio_id", negocio).order("dia_semana").order("hora"),
  ]);
  return { tramos: comprobar(tramos, "el horario") as TramoPanel[], clases: comprobar(clases, "el horario de clases") as ClaseSemanal[] };
}

/** Dueños y empleados del negocio (los clientes no salen aquí). */
export async function equipoDelNegocio(negocio: string): Promise<MiembroEquipo[]> {
  const supabase = await crearClienteServidor();
  const datos = comprobar(
    await supabase
      .from("miembros")
      .select("usuario_id, rol, activo, perfil:perfiles(nombre, email, telefono)")
      .eq("negocio_id", negocio)
      .in("rol", ["duenio", "empleado"])
      .order("creado"),
    "el equipo",
  );
  return datos as unknown as MiembroEquipo[];
}

/** Los datos de contacto de la ficha (la web pública los enseña). */
export async function datosDelNegocio(negocio: string) {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("negocios")
    .select("nombre, descripcion, ciudad, direccion, telefono, email, publicado")
    .eq("id", negocio)
    .single();
  if (error) throw new Error(`No se han podido leer los datos del negocio: ${error.message}`);
  return data as Pick<Negocio, "nombre" | "descripcion" | "ciudad" | "direccion" | "telefono" | "email" | "publicado">;
}
