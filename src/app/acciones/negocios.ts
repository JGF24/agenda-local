"use server";

import { redirect } from "next/navigation";
import { exigirUsuario } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import type { EstadoFormulario } from "@/lib/tipos";
import { erroresPorCampo, esquemaNuevoNegocio } from "@/lib/validacion";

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
