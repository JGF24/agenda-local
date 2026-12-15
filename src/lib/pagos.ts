import "server-only";
import Stripe from "stripe";
import { crearClienteServicio, servicioConfigurado } from "./supabase/servicio";

/**
 * Cobros con Stripe Checkout, en modo prueba.
 *
 * Reglas (ver la migración 20261219000000_pagos.sql):
 *  - El importe lo calcula la base de datos al crear la reserva; aquí solo se lee.
 *  - Un pago vale cuando Stripe dice que está pagado (aviso firmado, o la sesión
 *    de Checkout leída otra vez desde Stripe), nunca por lo que diga el navegador.
 *  - Lo que confirma pagos o devoluciones va con la clave secreta de Supabase
 *    (rol service_role): un usuario no puede hacerlo por sí mismo.
 *  - Solo se aceptan claves de prueba (sk_test_): aquí no se mueve dinero real.
 */

/** Marca de las sesiones de Checkout que crea esta web. La misma cuenta de Stripe puede tener otros cobros (u otros proyectos) que aquí no se tocan. */
export const MARCA_APP = "agenda-local";

/** Minutos que dura la sesión de pago. La reserva aparta el hueco 35 minutos, un poco más. */
const MINUTOS_PARA_PAGAR = 31;

function claveStripe() {
  return process.env.STRIPE_SECRET_KEY ?? "";
}

/** true si hay clave de pruebas de Stripe y clave secreta de Supabase. */
export function pagosConfigurados(): boolean {
  return claveStripe().startsWith("sk_test_") && servicioConfigurado();
}

let cliente: Stripe | null = null;

export function stripe(): Stripe {
  const clave = claveStripe();
  if (!clave.startsWith("sk_test_")) {
    throw new Error("Falta STRIPE_SECRET_KEY o no es de pruebas (sk_test_...). Aquí no se usan claves reales.");
  }
  cliente ??= new Stripe(clave);
  return cliente;
}

type PagoParaCobrar = {
  id: number;
  cliente_id: string;
  concepto: "senal" | "total";
  importe_centimos: number;
  estado: string;
  stripe_url: string | null;
  reserva: { empieza: string; servicio: { nombre: string } | null; negocio: { nombre: string; slug: string; zona_horaria: string } | null } | null;
};

/**
 * Crea la sesión de Stripe Checkout de un pago pendiente y devuelve su
 * dirección. Solo para el propio cliente del pago.
 */
export async function empezarPago(pagoId: number, usuario: { id: string; email: string }, origen: string): Promise<string> {
  const admin = crearClienteServicio();
  const { data, error } = await admin
    .from("pagos")
    .select("id, cliente_id, concepto, importe_centimos, estado, stripe_url, reserva:reservas(empieza, servicio:servicios(nombre), negocio:negocios(nombre, slug, zona_horaria))")
    .eq("id", pagoId)
    .maybeSingle();
  if (error) throw new Error(`No se ha podido leer el pago: ${error.message}`);
  const pago = data as unknown as PagoParaCobrar | null;
  if (!pago || pago.cliente_id !== usuario.id || pago.estado !== "pendiente") throw new Error("Ese pago no existe o ya no está pendiente");
  if (pago.stripe_url) return pago.stripe_url;

  const negocio = pago.reserva?.negocio;
  const servicio = pago.reserva?.servicio?.nombre ?? "Reserva";
  const cuando = pago.reserva
    ? new Intl.DateTimeFormat("es-ES", { dateStyle: "full", timeStyle: "short", timeZone: negocio?.zona_horaria ?? "Europe/Madrid" }).format(new Date(pago.reserva.empieza))
    : "";

  const sesion = await stripe().checkout.sessions.create(
    {
      mode: "payment",
      locale: "es",
      customer_email: usuario.email || undefined,
      client_reference_id: String(pago.id),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "eur",
            unit_amount: pago.importe_centimos,
            product_data: {
              name: `${pago.concepto === "senal" ? "Señal · " : ""}${servicio}${negocio ? ` · ${negocio.nombre}` : ""}`,
              description: cuando ? `Reserva para el ${cuando}` : undefined,
            },
          },
        },
      ],
      metadata: { app: MARCA_APP, pago: String(pago.id), negocio: negocio?.slug ?? "" },
      payment_intent_data: { metadata: { app: MARCA_APP, pago: String(pago.id) } },
      expires_at: Math.floor(Date.now() / 1000) + MINUTOS_PARA_PAGAR * 60,
      success_url: `${origen}/pagos/vuelta?sesion={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origen}/pagos/cancelado?pago=${pago.id}`,
    },
    { idempotencyKey: `checkout-pago-${pago.id}` },
  );
  if (!sesion.url) throw new Error("Stripe no ha devuelto la dirección de pago");

  const { data: vinculado, error: errorVincular } = await admin.rpc("vincular_sesion_pago", { p_pago: pago.id, p_sesion: sesion.id, p_url: sesion.url });
  if (errorVincular || vinculado !== "ok") {
    await caducarSesion(sesion.id);
    throw new Error("No se ha podido apuntar la sesión de pago");
  }
  return sesion.url;
}

/**
 * - ok: pagada y apuntada (también si ya lo estaba)
 * - devuelto: no se podía apuntar (la reserva caducó o se canceló) y se ha devuelto el dinero
 * - pendiente: Stripe aún no la da por pagada
 * - ajena: no es una sesión de esta web; no se toca
 * - fallo: no se ha podido apuntar o devolver (hay que reintentar)
 */
export type ResultadoConfirmar = "ok" | "devuelto" | "pendiente" | "ajena" | "fallo";

/** El id de nuestro pago en una sesión de Checkout, o null si la sesión no es de esta web. */
export function pagoDeLaSesion(sesion: Pick<Stripe.Checkout.Session, "metadata">): number | null {
  if (sesion.metadata?.app !== MARCA_APP) return null;
  const id = Number(sesion.metadata.pago);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Apunta como pagada la reserva de una sesión de Checkout que Stripe da por
 * pagada. Si la reserva ya no existe, se canceló mientras se pagaba o el
 * importe no cuadra, devuelve el dinero. Se puede llamar varias veces con la
 * misma sesión (el aviso de Stripe y la vuelta de Checkout llegan los dos).
 */
export async function confirmarSesion(sesion: Stripe.Checkout.Session): Promise<ResultadoConfirmar> {
  const pagoId = pagoDeLaSesion(sesion);
  if (pagoId === null) return "ajena";
  if (sesion.payment_status !== "paid") return "pendiente";
  const stripePago = typeof sesion.payment_intent === "string" ? sesion.payment_intent : (sesion.payment_intent?.id ?? null);
  if (!stripePago) return "fallo";

  const admin = crearClienteServicio();
  const { data, error } = await admin.rpc("confirmar_pago", {
    p_pago: pagoId,
    p_sesion: sesion.id,
    p_stripe_pago: stripePago,
    p_importe: sesion.amount_total,
  });
  if (error) return "fallo";
  const resultado = String(data);
  if (resultado === "ok" || resultado === "ya") return "ok";
  if (resultado === "devuelto") return "devuelto";
  // no_existe (la reserva caducó), devolver (se canceló mientras se pagaba, o
  // un intento anterior no pudo devolverlo) o importe (no cuadra): se devuelve.
  return (await devolverPago(stripePago, pagoId)) ? "devuelto" : "fallo";
}

/** Pide a Stripe la devolución y la apunta. Devuelve false si Stripe no la hace (el pago queda «por devolver»). */
export async function devolverPago(stripePago: string, pagoId: number): Promise<boolean> {
  try {
    await stripe().refunds.create({ payment_intent: stripePago }, { idempotencyKey: `devolucion-pago-${pagoId}` });
  } catch (error) {
    // Ya devuelto antes (por ejemplo, desde el panel de Stripe): se da por bueno.
    if (!(error instanceof Stripe.errors.StripeInvalidRequestError && error.code === "charge_already_refunded")) {
      console.error("No se ha podido hacer la devolución", pagoId, error);
      return false;
    }
  }
  await crearClienteServicio().rpc("marcar_devuelto", { p_stripe_pago: stripePago });
  return true;
}

/** Cierra una sesión de Checkout para que ya no se pueda pagar. false si no se ha podido (por ejemplo, porque ya se pagó). */
export async function caducarSesion(sesionId: string): Promise<boolean> {
  try {
    await stripe().checkout.sessions.expire(sesionId);
    return true;
  } catch {
    return false;
  }
}
