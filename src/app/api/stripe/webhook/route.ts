import type Stripe from "stripe";
import { NextResponse, type NextRequest } from "next/server";
import { confirmarSesion, pagoDeLaSesion, pagosConfigurados, stripe } from "@/lib/pagos";
import { crearClienteServicio } from "@/lib/supabase/servicio";

/**
 * Avisos de Stripe. Solo se acepta lo que llega firmado con STRIPE_WEBHOOK_SECRET.
 * Eventos que hay que activar en Stripe:
 *   checkout.session.completed, checkout.session.async_payment_succeeded,
 *   checkout.session.expired y charge.refunded.
 * Responder 200 le dice a Stripe que no lo reintente; un 500, que lo reintente.
 */
export async function POST(request: NextRequest) {
  const secreto = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  const firma = request.headers.get("stripe-signature");
  if (!secreto || !firma || !pagosConfigurados()) return NextResponse.json({ error: "sin configurar" }, { status: 400 });

  let evento: Stripe.Event;
  try {
    evento = await stripe().webhooks.constructEventAsync(await request.text(), firma, secreto);
  } catch {
    return NextResponse.json({ error: "firma no válida" }, { status: 400 });
  }
  if (evento.livemode) return NextResponse.json({ error: "solo modo prueba" }, { status: 400 });

  switch (evento.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const resultado = await confirmarSesion(evento.data.object);
      if (resultado === "fallo") return NextResponse.json({ error: "no se ha podido apuntar" }, { status: 500 });
      break;
    }
    case "checkout.session.expired": {
      if (pagoDeLaSesion(evento.data.object) !== null) await crearClienteServicio().rpc("caducar_pago", { p_sesion: evento.data.object.id });
      break;
    }
    case "charge.refunded": {
      const cargo = evento.data.object;
      const stripePago = typeof cargo.payment_intent === "string" ? cargo.payment_intent : cargo.payment_intent?.id;
      if (stripePago && cargo.refunded) await crearClienteServicio().rpc("marcar_devuelto", { p_stripe_pago: stripePago });
      break;
    }
  }
  return NextResponse.json({ recibido: true });
}
