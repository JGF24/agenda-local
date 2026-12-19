import "server-only";
import { crearClienteServidor } from "./supabase/servidor";
import type { ClaseSemanal, ClienteNegocio, CobroNegocio, EstadisticasNegocio, FichaNegocio, InvitacionEquipo, MiembroEquipo, MiInvitacion, Negocio, RecursoPanel, ServicioPanel, TramoPanel } from "./tipos";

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
      .select("id, categoria, nombre, descripcion, precio, precio_texto, duracion_min, reservable, tipo, aforo, orden, cobro, senal_centimos, activo")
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

/** Invitaciones al equipo que aún nadie ha aceptado. Solo las ve el dueño. */
export async function invitacionesDelNegocio(negocio: string): Promise<InvitacionEquipo[]> {
  const supabase = await crearClienteServidor();
  return comprobar(
    await supabase.from("invitaciones").select("id, email, creada").eq("negocio_id", negocio).order("creada"),
    "las invitaciones",
  ) as InvitacionEquipo[];
}

/** Invitaciones a equipos que ha recibido quien ha entrado. */
export async function misInvitaciones(): Promise<MiInvitacion[]> {
  const supabase = await crearClienteServidor();
  return comprobar(await supabase.rpc("mis_invitaciones"), "tus invitaciones") as MiInvitacion[];
}

/** Los datos de contacto de la ficha (la web pública los enseña). */
export async function datosDelNegocio(negocio: string) {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase
    .from("negocios")
    .select("nombre, descripcion, ciudad, direccion, telefono, email, publicado, horas_cancelacion, aprobado, pide_publicar")
    .eq("id", negocio)
    .single();
  if (error) throw new Error(`No se han podido leer los datos del negocio: ${error.message}`);
  return data as Pick<Negocio, "nombre" | "descripcion" | "ciudad" | "direccion" | "telefono" | "email" | "publicado" | "horas_cancelacion" | "aprobado" | "pide_publicar">;
}

/** Clientes del negocio con sus visitas. La base de datos exige ser del equipo. */
export async function clientesDelNegocio(negocio: string): Promise<ClienteNegocio[]> {
  const supabase = await crearClienteServidor();
  const datos = comprobar(await supabase.rpc("clientes_negocio", { p_negocio: negocio }), "los clientes") as ClienteNegocio[];
  return datos.map((c) => ({ ...c, facturado: Number(c.facturado) }));
}

/** Estadísticas de los últimos `dias` días. La base de datos exige ser el dueño. */
export async function estadisticasDelNegocio(negocio: string, dias: number): Promise<EstadisticasNegocio> {
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("estadisticas_negocio", { p_negocio: negocio, p_dias: dias });
  if (error) throw new Error(`No se han podido leer las estadísticas: ${error.message}`);
  const e = data as EstadisticasNegocio;
  return {
    ...e,
    facturado: Number(e.facturado),
    por_servicio: e.por_servicio.map((s) => ({ ...s, facturado: Number(s.facturado) })),
  };
}

/** Los últimos cobros con tarjeta del negocio. La base de datos solo se los enseña a su equipo. */
export async function cobrosDelNegocio(negocio: string): Promise<CobroNegocio[]> {
  const supabase = await crearClienteServidor();
  const datos = comprobar(
    await supabase
      .from("pagos")
      .select(
        "id, concepto, importe_centimos, estado, stripe_url, creado, pagado_en, devuelto_en, reserva:reservas(empieza, estado, servicio:servicios(nombre)), cliente:perfiles(nombre, email)",
      )
      .eq("negocio_id", negocio)
      .order("creado", { ascending: false })
      .limit(200),
    "los cobros",
  );
  return datos as unknown as CobroNegocio[];
}

/** Todo lo que se mira en la pestaña Visibilidad, también si la web aún no está publicada. Solo lo activo. */
export async function fichaParaVisibilidad(negocio: string): Promise<FichaNegocio> {
  const supabase = await crearClienteServidor();
  const fila = comprobar(
    await supabase
      .from("negocios")
      .select("id, slug, nombre, sector, ciudad, direccion, telefono, email, descripcion, zona_horaria, horas_cancelacion, tema, contenido, publicado, demo")
      .eq("id", negocio)
      .single(),
    "los datos del negocio",
  ) as unknown as Negocio;
  const [servicios, horario] = await Promise.all([serviciosDelNegocio(negocio), horarioDelNegocio(negocio)]);
  return { ...fila, contenido: fila.contenido ?? {}, servicios: servicios.filter((s) => s.activo), recursos: [], horario: horario.tramos };
}
