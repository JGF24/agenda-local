import { NextResponse, type NextRequest } from "next/server";
import { confirmarSesion, pagosConfigurados, stripe } from "@/lib/pagos";

/**
 * Stripe Checkout manda aquí al cliente después de pagar. No se fía de la
 * dirección: vuelve a pedir la sesión a Stripe y, si Stripe dice que está
 * pagada, apunta el pago (el aviso del webhook hace lo mismo; da igual cuál
 * llegue antes). Así funciona también en local sin reenviar los avisos.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const id = searchParams.get("sesion") ?? "";
  const volver = (resultado: string) => NextResponse.redirect(`${origin}/panel/reservas?${resultado}`);
  if (!/^cs_test_[A-Za-z0-9_]+$/.test(id) || !pagosConfigurados()) return volver("error=pago_fallo");

  try {
    const sesion = await stripe().checkout.sessions.retrieve(id);
    const resultado = await confirmarSesion(sesion);
    if (resultado === "ok") return volver("hecha=1&pagada=1");
    if (resultado === "pendiente") return volver("error=pago_pendiente");
    if (resultado === "devuelto") return volver("error=pago_tarde");
  } catch (error) {
    console.error("No se ha podido comprobar el pago", id, error);
  }
  return volver("error=pago_fallo");
}
