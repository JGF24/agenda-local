"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import type { EstadoFormulario } from "@/lib/tipos";
import { erroresPorCampo, esquemaId, esquemaNuevoNegocio } from "@/lib/validacion";

/** Crea un negocio sin publicar y deja a quien lo crea como dueño (función crear_negocio de la base de datos). */
export async function crearNegocio(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  const usuario = await exigirUsuario();
  const valores = {
    nombre: String(datos.get("nombre") ?? ""),
    slug: String(datos.get("slug") ?? ""),
    sector: String(datos.get("sector") ?? ""),
  };
  if (usuario.demo) {
    return { mensaje: "Las cuentas de demostración no pueden crear negocios.", valores };
  }

  const revisado = esquemaNuevoNegocio.safeParse(valores);
  if (!revisado.success) {
    return { errores: erroresPorCampo(revisado.error), valores };
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.rpc("crear_negocio", {
    p_nombre: revisado.data.nombre,
    p_slug: revisado.data.slug,
    p_sector: revisado.data.sector,
  });
  if (error) {
    // 23505: ya existe un negocio con esa dirección.
    if (error.code === "23505") {
      return { errores: { slug: "Esa dirección ya la usa otro negocio. Prueba con otra." }, valores };
    }
    return { mensaje: "No se ha podido crear el negocio. Inténtalo de nuevo.", valores };
  }

  redirect(`/panel/${revisado.data.slug}`);
}

/** Acepta o rechaza una invitación al equipo de un negocio. Vuelve a /panel con el resultado. */
export async function responderInvitacion(datos: FormData) {
  await exigirUsuario();
  const revisado = esquemaId.safeParse({ id: datos.get("id") });
  if (!revisado.success) redirect("/panel");
  const supabase = await crearClienteServidor();
  if (datos.get("respuesta") === "aceptar") {
    const { data, error } = await supabase.rpc("aceptar_invitacion", { p_invitacion: revisado.data.id });
    revalidatePath("/panel", "layout");
    redirect(`/panel?invitacion=${!error && data === "ok" ? "aceptada" : "fallo"}`);
  }
  const { error } = await supabase.from("invitaciones").delete().eq("id", revisado.data.id);
  redirect(`/panel?invitacion=${error ? "fallo" : "rechazada"}`);
}
