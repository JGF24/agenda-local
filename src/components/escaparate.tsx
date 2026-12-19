/**
 * Ilustración de la portada: un trozo de la agenda del panel, un mensaje del
 * asistente por WhatsApp y un aviso de cobro, montados con HTML (sin imágenes).
 * Es decorativa: los datos son de ejemplo, como los de la demo.
 */

const CITAS = [
  { hora: "09:00", servicio: "Cambio de aceite y filtro", quien: "Antón · Elevador 1", color: "#338ced" },
  { hora: "10:45", servicio: "Montaje de neumáticos", quien: "Manuel · Elevador 3", color: "#e76624" },
  { hora: "12:00", servicio: "Diagnosis electrónica", quien: "Iria · Elevador 2", color: "#34d399" },
  { hora: "16:30", servicio: "Pre-ITV", quien: "Antón · Elevador 1", color: "#338ced" },
];

export function Escaparate() {
  return (
    <div
      role="img"
      aria-label="Ejemplo del panel: la agenda del día de un taller, un mensaje del asistente por WhatsApp y un cobro recibido."
      className="relative mx-auto mt-16 mb-24 w-full max-w-md select-none lg:mt-10 lg:max-w-none"
    >
      {/* Brillo de fondo */}
      <div aria-hidden className="absolute -inset-6 -z-10 rounded-[3rem] bg-[radial-gradient(closest-side,rgba(124,108,242,0.28),transparent)]" />

      {/* Agenda */}
      <div className="rounded-2xl border border-borde bg-panel p-5 shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-suave">Talleres Rodas · Agenda</p>
            <p className="font-titulo text-lg font-bold">Hoy, martes</p>
          </div>
          <span className="rounded-full bg-bien/15 px-2.5 py-1 text-xs font-semibold text-bien">4 citas</span>
        </div>
        <ul className="mt-4 space-y-2">
          {CITAS.map((c) => (
            <li key={c.hora} className="flex items-center gap-3 rounded-xl bg-panel-2 px-3 py-2.5">
              <span className="w-11 shrink-0 font-titulo text-sm font-bold">{c.hora}</span>
              <span aria-hidden className="h-8 w-1 shrink-0 rounded-full" style={{ background: c.color }} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{c.servicio}</span>
                <span className="block truncate text-xs text-suave">{c.quien}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Mensaje de WhatsApp */}
      <div className="absolute -bottom-24 -left-4 w-64 rounded-2xl bg-[#efeae2] p-3 text-neutral-900 shadow-2xl shadow-black/50 sm:-left-10">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#0b6b5c]">
          <span className="grid size-5 place-items-center rounded-full bg-[#0b6b5c] text-[0.6rem] text-white">T</span>
          WhatsApp · asistente
        </p>
        <p className="ml-auto w-fit rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 py-1.5 text-xs">¿Tenéis hueco el martes para cambiar ruedas?</p>
        <p className="mt-1.5 w-fit rounded-lg rounded-tl-none bg-white px-2.5 py-1.5 text-xs">
          Sí: a las <strong>10:45</strong> con Manuel, en el elevador 3. ¿Te la reservo?
        </p>
      </div>

      {/* Cobro */}
      <div className="absolute -top-14 right-2 flex items-center gap-2.5 rounded-xl border border-borde bg-panel-2 px-3 py-2 shadow-xl shadow-black/40 sm:-right-6">
        <span className="grid size-7 place-items-center rounded-full bg-bien/15 text-bien">
          <svg viewBox="0 0 24 24" aria-hidden className="size-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12l5 5L20 7" />
          </svg>
        </span>
        <span>
          <span className="block text-xs text-suave">Señal cobrada</span>
          <span className="block text-sm font-bold">+30,00 €</span>
        </span>
      </div>
    </div>
  );
}
