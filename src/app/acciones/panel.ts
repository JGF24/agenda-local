"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { devolverPago, pagosConfigurados } from "@/lib/pagos";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import {
  esquemaAsignacion,
  esquemaClase,
  esquemaDatosNegocio,
  esquemaEmpleado,
  esquemaGoogle,
  esquemaId,
  esquemaMiembro,
  esquemaRecurso,
  esquemaServicio,
  esquemaTramo,
  slug as esquemaSlug,
} from "@/lib/validacion";

/**
 * Acciones del panel de gestión. Todas siguen el mismo camino:
 *   1. comprueban que quien envía es el dueño del negocio (y no una cuenta demo),
 *   2. validan el formulario,
 *   3. escriben con la sesión del dueño (la base de datos lo vuelve a comprobar),
 *   4. vuelven a la página con ?ok=codigo o ?error=codigo (ver AvisoPanel).
 */

type Seccion = "servicios" | "horario" | "equipo" | "datos" | "cobros" | "visibilidad";

async function deDuenio(datos: FormData, seccion: Seccion) {
  const slug = esquemaSlug.safeParse(datos.get("slug"));
  if (!slug.success) redirect("/panel");
  const { usuario, negocio } = await exigirPapel(slug.data, SOLO_DUENIO);
  const pagina = `/panel/${negocio.slug}/${seccion}`;
  if (usuario.demo || negocio.demo) redirect(`${pagina}?error=demo`);
  return { negocio, pagina, supabase: await crearClienteServidor() };
}

/** Valida y, si algo está mal, vuelve diciendo qué campo revisar. */
function validar<T extends z.ZodType>(esquema: T, valores: unknown, pagina: string): z.infer<T> {
  const revisado = esquema.safeParse(valores);
  if (!revisado.success) {
    const campo = String(revisado.error.issues[0]?.path[0] ?? "");
    redirect(`${pagina}?error=datos${campo ? `&campo=${encodeURIComponent(campo)}` : ""}`);
  }
  return revisado.data;
}

function campos(datos: FormData, nombres: string[]) {
  return Object.fromEntries(nombres.map((n) => [n, datos.get(n) ?? ""]));
}

function terminar(pagina: string, error: { code?: string } | null, ok: string, errores: Record<string, string> = {}): never {
  if (error) redirect(`${pagina}?error=${(error.code && errores[error.code]) || "fallo"}`);
  revalidatePath(pagina.replace(/\/[a-z]+$/, ""), "layout");
  redirect(`${pagina}?ok=${ok}`);
}

// 23503: algo con reservas que no se puede borrar · 23P01: tramos que se pisan · 23505: repetido
const NO_BORRABLE = { "23503": "con_reservas" };

// ---------------------------------------------------------------------------
// Servicios
// ---------------------------------------------------------------------------

export async function guardarServicio(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "servicios");
  const { id, ...servicio } = validar(
    esquemaServicio,
    {
      ...campos(datos, ["id", "nombre", "categoria", "descripcion", "precio", "precio_texto", "duracion_min", "tipo", "aforo", "cobro", "senal"]),
      reservable: datos.get("reservable"),
      activo: datos.get("activo"),
    },
    pagina,
  );

  const { error } = id
    ? await supabase.from("servicios").update(servicio).eq("id", id).eq("negocio_id", negocio.id)
    : await supabase.from("servicios").insert({ ...servicio, negocio_id: negocio.id });
  // Si cambió la duración, el aforo, el tipo o si está activo, las próximas clases lo reflejan.
  if (!error) await supabase.rpc("rehacer_sesiones", { p_negocio: negocio.id });
  terminar(pagina, error, id ? "guardado" : "creado");
}

export async function borrarServicio(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "servicios");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { error } = await supabase.from("servicios").delete().eq("id", id).eq("negocio_id", negocio.id);
  if (!error) await supabase.rpc("rehacer_sesiones", { p_negocio: negocio.id });
  terminar(pagina, error, "borrado", NO_BORRABLE);
}

// ---------------------------------------------------------------------------
// Horario de apertura y de clases
// ---------------------------------------------------------------------------

export async function anadirTramo(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "horario");
  const tramo = validar(esquemaTramo, campos(datos, ["dia_semana", "abre", "cierra"]), pagina);
  const { error } = await supabase.from("horario_apertura").insert({ ...tramo, negocio_id: negocio.id });
  terminar(pagina, error, "creado", { "23P01": "solape" });
}

export async function borrarTramo(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "horario");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { error } = await supabase.from("horario_apertura").delete().eq("id", id).eq("negocio_id", negocio.id);
  terminar(pagina, error, "borrado");
}

export async function anadirClase(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "horario");
  const clase = validar(esquemaClase, campos(datos, ["servicio", "dia_semana", "hora", "recurso"]), pagina);
  const { error } = await supabase.from("horario_clases").insert({
    negocio_id: negocio.id,
    servicio_id: clase.servicio,
    recurso_id: clase.recurso,
    dia_semana: clase.dia_semana,
    hora: clase.hora,
  });
  if (!error) await supabase.rpc("rehacer_sesiones", { p_negocio: negocio.id });
  terminar(pagina, error, "creado", { "23505": "repetida", "42501": "fallo" });
}

export async function borrarClase(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "horario");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { error } = await supabase.from("horario_clases").delete().eq("id", id).eq("negocio_id", negocio.id);
  if (!error) await supabase.rpc("rehacer_sesiones", { p_negocio: negocio.id });
  terminar(pagina, error, "borrado");
}

// ---------------------------------------------------------------------------
// Equipo: profesionales y recursos, y personas con acceso al panel
// ---------------------------------------------------------------------------

export async function guardarRecurso(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { id, ...recurso } = validar(
    esquemaRecurso,
    { ...campos(datos, ["id", "tipo", "nombre", "descripcion", "capacidad"]), activo: datos.get("activo") },
    pagina,
  );
  const { error } = id
    ? await supabase.from("recursos").update(recurso).eq("id", id).eq("negocio_id", negocio.id)
    : await supabase.from("recursos").insert({ ...recurso, negocio_id: negocio.id });
  terminar(pagina, error, id ? "guardado" : "creado");
}

export async function borrarRecurso(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { error } = await supabase.from("recursos").delete().eq("id", id).eq("negocio_id", negocio.id);
  terminar(pagina, error, "borrado", NO_BORRABLE);
}

/** Guarda qué servicios hace un recurso: borra los que se desmarcaron y añade los nuevos. */
export async function asignarServicios(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { recurso, servicios } = validar(esquemaAsignacion, { recurso: datos.get("recurso"), servicios: datos.getAll("servicios") }, pagina);

  // El recurso tiene que ser de este negocio (las reglas de la base de datos también lo exigen).
  const { data: propio } = await supabase.from("recursos").select("id").eq("id", recurso).eq("negocio_id", negocio.id).maybeSingle();
  if (!propio) redirect(`${pagina}?error=fallo`);

  let consulta = supabase.from("servicios_recursos").delete().eq("recurso_id", recurso);
  if (servicios.length) consulta = consulta.not("servicio_id", "in", `(${servicios.join(",")})`);
  const { error: errorBorrar } = await consulta;
  const { error } = errorBorrar
    ? { error: errorBorrar }
    : servicios.length
      ? await supabase
          .from("servicios_recursos")
          .upsert(
            servicios.map((s) => ({ servicio_id: s, recurso_id: recurso })),
            { onConflict: "servicio_id,recurso_id", ignoreDuplicates: true },
          )
      : { error: null };
  terminar(pagina, error, "guardado");
}

const MENSAJE_EMPLEADO: Record<string, string> = {
  ya_es: "ya_es",
  demasiadas: "demasiadas",
  tu_mismo: "tu_mismo",
  sin_permiso: "fallo",
};

export async function anadirEmpleado(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { email } = validar(esquemaEmpleado, { email: datos.get("email") }, pagina);
  const { data, error } = await supabase.rpc("anadir_empleado", { p_negocio: negocio.id, p_email: email });
  if (!error && data !== "ok" && data !== "invitado") redirect(`${pagina}?error=${MENSAJE_EMPLEADO[String(data)] ?? "fallo"}`);
  terminar(pagina, error, data === "invitado" ? "invitado" : "anadido");
}

/** Retira una invitación al equipo que aún no se ha aceptado. */
export async function retirarInvitacion(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { error } = await supabase.from("invitaciones").delete().eq("negocio_id", negocio.id).eq("id", id);
  terminar(pagina, error, "retirada");
}

/** Da de baja a alguien del equipo (deja de ver el panel, pero sus datos se quedan). */
export async function quitarMiembro(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "equipo");
  const { usuario } = validar(esquemaMiembro, { usuario: datos.get("usuario") }, pagina);
  const { error } = await supabase
    .from("miembros")
    .update({ activo: false })
    .eq("negocio_id", negocio.id)
    .eq("usuario_id", usuario)
    .eq("rol", "empleado");
  terminar(pagina, error, "quitado");
}

// ---------------------------------------------------------------------------
// Datos de la ficha
// ---------------------------------------------------------------------------

export async function guardarDatos(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "datos");
  const ficha = validar(
    esquemaDatosNegocio,
    { ...campos(datos, ["nombre", "descripcion", "ciudad", "direccion", "telefono", "email", "horas_cancelacion"]), publicado: datos.get("publicado") },
    pagina,
  );
  // Desmarcar la casilla también retira la petición de publicar, si la había.
  const cambios = ficha.publicado ? ficha : { ...ficha, pide_publicar: false };
  const { data, error } = await supabase.from("negocios").update(cambios).eq("id", negocio.id).select("pide_publicar").maybeSingle();
  // Si aún no está aprobado, la base de datos deja la web sin publicar y apunta la petición.
  terminar(pagina, error, ficha.publicado && data?.pide_publicar ? "pendiente" : "guardado");
}

/** Guarda el enlace del perfil de Google y el Place ID dentro de «contenido». */
export async function guardarGoogle(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "visibilidad");
  const google = validar(esquemaGoogle, campos(datos, ["perfil", "placeId"]), pagina);
  const { data, error: errorLeer } = await supabase.from("negocios").select("contenido").eq("id", negocio.id).single();
  if (errorLeer) terminar(pagina, errorLeer, "guardado");
  const contenido = { ...((data?.contenido as Record<string, unknown> | null) ?? {}), google: { perfil: google.perfil || undefined, placeId: google.placeId || undefined } };
  const { error } = await supabase.from("negocios").update({ contenido }).eq("id", negocio.id);
  terminar(pagina, error, "guardado");
}

// ---------------------------------------------------------------------------
// Cobros
// ---------------------------------------------------------------------------

/** Vuelve a pedir a Stripe una devolución que quedó pendiente. */
export async function reintentarDevolucion(datos: FormData) {
  const { negocio, pagina, supabase } = await deDuenio(datos, "cobros");
  const { id } = validar(esquemaId, { id: datos.get("id") }, pagina);
  const { data: pago } = await supabase
    .from("pagos")
    .select("id, stripe_pago")
    .eq("id", id)
    .eq("negocio_id", negocio.id)
    .eq("estado", "por_devolver")
    .maybeSingle();
  const devuelto = pago?.stripe_pago && pagosConfigurados() ? await devolverPago(pago.stripe_pago, pago.id) : false;
  terminar(pagina, devuelto ? null : { code: "devolucion" }, "devuelto", { devolucion: "devolucion" });
}
