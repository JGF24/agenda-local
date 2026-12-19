import { cancelarReserva } from "@/app/acciones/reservas";
import { centimos, mensajeReserva } from "@/lib/formato";
import type { PagoReserva } from "@/lib/tipos";

/** Botón para cancelar una reserva. `volver` es la página a la que se regresa. */
export function BotonCancelar({ reserva, volver }: { reserva: number; volver: string }) {
  return (
    <form action={cancelarReserva}>
      <input type="hidden" name="reserva" value={reserva} />
      <input type="hidden" name="volver" value={volver} />
      <button type="submit" className="rounded-lg border border-borde px-3 py-1.5 text-sm font-medium hover:border-mal hover:text-mal">
        Cancelar
      </button>
    </form>
  );
}

const MENSAJE_CANCELADA: Record<string, string> = {
  "1": "Reserva cancelada. Hemos devuelto el pago a la tarjeta; el banco puede tardar unos días en mostrarlo.",
  "0": "Reserva cancelada. Como faltaba menos del plazo para cancelar, el pago no se devuelve.",
  pendiente: "Reserva cancelada. La devolución del pago no se ha podido hacer ahora; queda pendiente y el negocio la verá.",
};

/** Una línea con el estado del pago con tarjeta de una reserva. */
export function LineaPago({
  pago,
  cancelada,
  pendienteHasta,
  limiteDevolucion,
}: {
  pago: PagoReserva | null;
  cancelada: boolean;
  pendienteHasta: string | null;
  limiteDevolucion?: string | null;
}) {
  // Una reserva cancelada antes de pagar no tiene nada que enseñar.
  if (!pago || (cancelada && pago.estado === "pendiente")) return null;
  const importe = `${centimos(pago.importe_centimos)}${pago.concepto === "senal" ? " de señal" : ""}`;
  if (pago.estado === "pendiente") {
    return (
      <p className="mt-1 text-sm text-aviso">
        Pendiente de pago ({importe}).{" "}
        {pago.stripe_url && pendienteHasta && pendienteHasta > new Date().toISOString() ? (
          <a href={pago.stripe_url} className="font-semibold underline-offset-2 hover:underline">
            Terminar el pago
          </a>
        ) : null}
      </p>
    );
  }
  const texto = {
    pagado: `Pagado con tarjeta: ${importe}.${limiteDevolucion ? ` Si cancelas antes del ${limiteDevolucion}, te lo devolvemos.` : ""}`,
    por_devolver: `Devolución pendiente: ${importe}.`,
    devuelto: `Devuelto a la tarjeta: ${importe}.`,
  }[pago.estado];
  return <p className="mt-1 text-sm text-suave">{texto}</p>;
}

/** Aviso con el resultado que llega en la dirección: ?hecha=1, ?cancelada=1 o ?error=codigo. */
export function AvisoResultado({ busqueda }: { busqueda: Record<string, string | string[] | undefined> }) {
  const texto = busqueda.hecha
    ? { ok: true, mensaje: busqueda.pagada ? "Pago recibido. Reserva hecha, te esperamos." : "Reserva hecha. Te esperamos." }
    : busqueda.cancelada
      ? { ok: true, mensaje: MENSAJE_CANCELADA[String(busqueda.devuelto ?? busqueda.devolucion ?? "")] ?? "Reserva cancelada." }
      : typeof busqueda.error === "string"
        ? { ok: false, mensaje: mensajeReserva(busqueda.error) }
        : null;
  if (!texto) return null;
  return (
    <p
      role={texto.ok ? "status" : "alert"}
      className={`mb-6 rounded-lg border px-4 py-3 text-sm ${texto.ok ? "border-bien/40 bg-bien/10 text-bien" : "border-mal/40 bg-mal/10 text-mal"}`}
    >
      {texto.mensaje}
    </p>
  );
}
