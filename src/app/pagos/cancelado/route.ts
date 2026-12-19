import { NextResponse, type NextRequest } from "next/server";
import { obtenerUsuario } from "@/lib/auth";
import { caducarSesion, confirmarSesion, pagosConfigurados, stripe } from "@/lib/pagos";
import { crearClienteServidor } from "@/lib/supabase/servidor";

/**
 * El cliente vuelve de Stripe Checkout sin pagar («Atrás»). Se cierra la
 * sesión de Stripe para que ya no se pueda pagar y se suelta el hueco que la
 * reserva tenía apartado. Si resulta que sí se había pagado, se apunta.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const pagoId = Number(searchParams.get("pago"));
  if (!Number.isInteger(pagoId) || pagoId <= 0) return NextResponse.redirect(`${origin}/panel/reservas`);

  const usuario = await obtenerUsuario();
  if (!usuario) return NextResponse.redirect(`${origin}/login`);

  // Solo el propio cliente puede soltar su reserva (el equipo también ve el pago, pero no es suyo).
  const supabase = await crearClienteServidor();
  const { data: pago } = await supabase
    .from("pagos")
    .select("id, estado, stripe_sesion, reserva:reservas(servicio_id, negocio:negocios(slug))")
    .eq("id", pagoId)
    .eq("cliente_id", usuario.id)
    .maybeSingle();
  const reserva = pago?.reserva as unknown as { servicio_id: number; negocio: { slug: string } | null } | null;
  if (!pago || pago.estado !== "pendiente" || !reserva?.negocio) return NextResponse.redirect(`${origin}/panel/reservas`);

  if (pago.stripe_sesion && pagosConfigurados() && !(await caducarSesion(pago.stripe_sesion))) {
    // No se ha podido cerrar: puede que se haya pagado justo ahora.
    try {
      const sesion = await stripe().checkout.sessions.retrieve(pago.stripe_sesion);
      if (sesion.payment_status === "paid") {
        const resultado = await confirmarSesion(sesion);
        return NextResponse.redirect(`${origin}/panel/reservas?${resultado === "ok" ? "hecha=1&pagada=1" : "error=pago_tarde"}`);
      }
    } catch (error) {
      console.error("No se ha podido comprobar la sesión de pago", pago.id, error);
      return NextResponse.redirect(`${origin}/panel/reservas?error=pago_fallo`);
    }
  }
  await supabase.rpc("soltar_reserva_sin_pagar", { p_pago: pagoId });
  return NextResponse.redirect(`${origin}/n/${reserva.negocio.slug}/reservar?servicio=${reserva.servicio_id}&error=pago_cancelado`);
}
