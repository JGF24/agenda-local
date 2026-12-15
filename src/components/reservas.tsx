import { cancelarReserva } from "@/app/acciones/reservas";
import { mensajeReserva } from "@/lib/formato";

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

/** Aviso con el resultado que llega en la dirección: ?hecha=1, ?cancelada=1 o ?error=codigo. */
export function AvisoResultado({ busqueda }: { busqueda: Record<string, string | string[] | undefined> }) {
  const texto = busqueda.hecha
    ? { ok: true, mensaje: "Reserva hecha. Te esperamos." }
    : busqueda.cancelada
      ? { ok: true, mensaje: "Reserva cancelada." }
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
