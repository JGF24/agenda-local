"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { obtenerUsuario } from "@/lib/auth";
import { caducarSesion, devolverPago, empezarPago, pagosConfigurados } from "@/lib/pagos";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { esquemaCancelar, esquemaCita, esquemaPlaza } from "@/lib/validacion";

/**
 * Las tres acciones devuelven a una página con el resultado en la dirección
 * (?hecha=1 o ?error=codigo). Las reglas de verdad las comprueba la base de
 * datos en reservar_cita, reservar_plaza y cancelar_reserva.
 *
 * Si el servicio se cobra al reservar, la base de datos responde «pagar:<id>»:
 * la reserva queda apartada y se manda al cliente a pagar a Stripe Checkout.
 */

/** Dirección de esta web («https://dominio»), para que Stripe sepa a dónde volver. */
async function origenDeLaWeb() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocolo = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? "http" : "https");
  return `${protocolo}://${host}`;
}

/**
 * Tras una reserva que pide pago: crea la sesión de Stripe y devuelve su
 * dirección. Si no se puede (sin claves de Stripe o Stripe no responde), suelta
 * la reserva para no dejar el hueco ocupado y devuelve el código de error.
 */
async function irAPagar(pagoId: number, usuario: { id: string; email: string }): Promise<{ url: string } | { error: string }> {
  if (pagosConfigurados()) {
    try {
      return { url: await empezarPago(pagoId, usuario, await origenDeLaWeb()) };
    } catch (error) {
      console.error("No se ha podido empezar el pago", pagoId, error);
    }
  }
  const supabase = await crearClienteServidor();
  await supabase.rpc("soltar_reserva_sin_pagar", { p_pago: pagoId });
  return { error: pagosConfigurados() ? "pago_fallo" : "pagos_no_disponibles" };
}

/** Lo que hay que hacer con la respuesta de reservar_cita o reservar_plaza. */
async function despuesDeReservar(codigo: string, pagina: string, usuario: { id: string; email: string }): Promise<never> {
  if (codigo.startsWith("pagar:")) {
    const pago = await irAPagar(Number(codigo.slice("pagar:".length)), usuario);
    if ("error" in pago) redirect(`${pagina}&error=${pago.error}`);
    redirect(pago.url);
  }
  if (codigo !== "ok") redirect(`${pagina}&error=${encodeURIComponent(codigo)}`);
  revalidatePath("/panel/reservas");
  redirect("/panel/reservas?hecha=1");
}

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
  const usuario = await exigirSesionPara(pagina);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("reservar_cita", { p_servicio: servicio, p_empieza: empieza, p_recurso: recurso });
  await despuesDeReservar(error ? "fallo" : String(data), pagina, usuario);
}

export async function reservarPlaza(datos: FormData) {
  const revisado = esquemaPlaza.safeParse({ slug: datos.get("slug"), sesion: datos.get("sesion") });
  if (!revisado.success) redirect("/");
  const { slug, sesion } = revisado.data;
  const pagina = `/n/${slug}/reservar?clases=1`;

  // Las cuentas demo también reservan: la demo se reinicia cada noche.
  const usuario = await exigirSesionPara(pagina);

  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.rpc("reservar_plaza", { p_sesion: sesion });
  await despuesDeReservar(error ? "fallo" : String(data), pagina, usuario);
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
  // El pago de la reserva, si lo tiene, leído ya después de cancelar (la base de
  // datos solo lo enseña a su cliente y al equipo).
  const { data: pago } = await supabase
    .from("pagos")
    .select("id, estado, stripe_sesion, stripe_pago")
    .eq("reserva_id", revisado.data.reserva)
    .maybeSingle();

  let resultado: string;
  if (codigo === "ok") {
    // Si se estaba pagando, se cierra la sesión de Stripe para que ya no se pueda pagar.
    if (pago?.estado === "pendiente" && pago.stripe_sesion && pagosConfigurados()) await caducarSesion(pago.stripe_sesion);
    resultado = "cancelada=1";
  } else if (codigo.startsWith("devolver:")) {
    const devuelto = pago?.stripe_pago && pagosConfigurados() ? await devolverPago(pago.stripe_pago, pago.id) : false;
    resultado = devuelto ? "cancelada=1&devuelto=1" : "cancelada=1&devolucion=pendiente";
  } else if (codigo === "sin_devolucion") {
    resultado = "cancelada=1&devuelto=0";
  } else {
    resultado = `error=${encodeURIComponent(codigo)}`;
  }

  revalidatePath(volver.split("?")[0]);
  redirect(`${volver}${separador}${resultado}`);
}
