"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obtenerUsuario } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { esquemaCancelar, esquemaCita, esquemaPlaza } from "@/lib/validacion";

/**
 * Las tres acciones devuelven a una página con el resultado en la dirección
 * (?hecha=1 o ?error=codigo). Las reglas de verdad las comprueba la base de
 * datos en reservar_cita, reservar_plaza y cancelar_reserva.
 */

/** Si no hay sesión, al login, y después de entrar, de vuelta a la misma página de reservas. */
async function exigirSesionPara(volver: string) {
  const usuario = await obtenerUsuario();
  if (!usuario) redirect(`/login?volver=${encodeURIComponent(volver)}`);
  return usuario;
}

export async function reservarCita(datos: FormData) {
  const revisado = esquemaCita.safeParse({
    slug: datos.get("slug"),
    servicio: datos.get("servicio"),
    empieza: datos.get("empieza"),
    recurso: datos.get("recurso") ?? "",
  });
  if (!revisado.success) redirect("/");
  const { slug, servicio, empieza, recurso } = revisado.data;
  const dia = String(datos.get("dia") ?? "");
  const pagina = `/n/${slug}/reservar?servicio=${servicio}${/^\d{4}-\d{2}-\d{2}$/.test(dia) ? `&dia=${dia}` : ""}`;

  // Las cuentas demo también reservan: la demo se reinicia cada noche.
  await exigirSesionPara(pagina);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("reservar_cita", { p_servicio: servicio, p_empieza: empieza, p_recurso: recurso });
  const codigo = error ? "fallo" : String(data);
  if (codigo !== "ok") redirect(`${pagina}&error=${encodeURIComponent(codigo)}`);

  revalidatePath("/panel/reservas");
  redirect("/panel/reservas?hecha=1");
}

export async function reservarPlaza(datos: FormData) {
  const revisado = esquemaPlaza.safeParse({ slug: datos.get("slug"), sesion: datos.get("sesion") });
  if (!revisado.success) redirect("/");
  const { slug, sesion } = revisado.data;
  const pagina = `/n/${slug}/reservar?clases=1`;

  // Las cuentas demo también reservan: la demo se reinicia cada noche.
  await exigirSesionPara(pagina);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("reservar_plaza", { p_sesion: sesion });
  const codigo = error ? "fallo" : String(data);
  if (codigo !== "ok") redirect(`${pagina}&error=${encodeURIComponent(codigo)}`);

  revalidatePath("/panel/reservas");
  redirect("/panel/reservas?hecha=1");
}

/** Cancela una reserva propia, o una del negocio si eres del equipo. Vuelve a la página desde la que se pidió. */
export async function cancelarReserva(datos: FormData) {
  const revisado = esquemaCancelar.safeParse({ reserva: datos.get("reserva") });
  // Solo dos páginas pueden pedirlo: «Mis reservas» o la agenda de un negocio.
  const origen = String(datos.get("volver") ?? "");
  const volver = /^\/panel\/(reservas|[a-z0-9-]+\/agenda(\?dia=\d{4}-\d{2}-\d{2})?)$/.test(origen) ? origen : "/panel/reservas";
  const separador = volver.includes("?") ? "&" : "?";
  if (!revisado.success) redirect(`${volver}${separador}error=no_existe`);

  await exigirSesionPara(volver);
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("cancelar_reserva", { p_reserva: revisado.data.reserva });
  const codigo = error ? "fallo" : String(data);

  revalidatePath(volver.split("?")[0]);
  redirect(`${volver}${separador}${codigo === "ok" ? "cancelada=1" : `error=${encodeURIComponent(codigo)}`}`);
}
