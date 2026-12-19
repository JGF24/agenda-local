import Link from "next/link";
import { huecosLibres, sesionesConPlazas } from "@/lib/datos";
import { diaSemana, diasSiguientes, fechaEn, mayuscula } from "@/lib/formato";
import type { FichaNegocio } from "@/lib/tipos";

/**
 * Tarjeta de la portada de un negocio con sus próximos huecos libres de verdad:
 * las tres primeras horas del primer servicio que se reserva (o las próximas
 * clases con plaza), cada una con su enlace para reservarla.
 */
export async function ProximosHuecos({ negocio }: { negocio: FichaNegocio }) {
  const base = `/n/${negocio.slug}/reservar`;
  const zona = negocio.zona_horaria;
  const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: zona });
  const formatoHora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona });
  const hoy = fechaEn(zona);
  const manana = diasSiguientes(zona, 2)[1];
  const nombreDia = (instante: string) => {
    const dia = fechaEn(zona, new Date(instante));
    return dia === hoy ? "Hoy" : dia === manana ? "Mañana" : mayuscula(formatoDia.format(new Date(instante)));
  };

  let titulo = "";
  let opciones: { clave: string; texto: string; detalle: string; enlace: string }[] = [];

  const cita = negocio.servicios.find((s) => s.reservable && s.tipo === "cita");
  const hayClases = negocio.servicios.some((s) => s.reservable && s.tipo === "clase");
  try {
    if (cita) {
      titulo = cita.nombre;
      const abiertos = new Set(negocio.horario.map((t) => t.dia_semana));
      for (const dia of diasSiguientes(zona, 8).filter((d) => abiertos.has(diaSemana(d)))) {
        const huecos = await huecosLibres(cita.id, dia);
        const horas = [...new Map(huecos.map((h) => [h.empieza, h])).values()].slice(0, 3);
        if (horas.length) {
          opciones = horas.map((h) => ({
            clave: h.empieza,
            texto: `${nombreDia(h.empieza)}, ${formatoHora.format(new Date(h.empieza))}`,
            detalle: [h.recurso, h.puesto].filter(Boolean).join(" · "),
            enlace: `${base}?servicio=${cita.id}&dia=${dia}`,
          }));
          break;
        }
      }
    } else if (hayClases) {
      titulo = "Próximas clases";
      const sesiones = (await sesionesConPlazas(negocio.id, 7)).filter((s) => s.aforo > s.ocupadas).slice(0, 3);
      opciones = sesiones.map((s) => ({
        clave: String(s.id),
        texto: `${nombreDia(s.empieza)}, ${formatoHora.format(new Date(s.empieza))}`,
        detalle: `${s.servicio} · ${s.aforo - s.ocupadas} ${s.aforo - s.ocupadas === 1 ? "plaza" : "plazas"}`,
        enlace: `${base}?clases=1`,
      }));
    }
  } catch {
    // Si la agenda no responde, la portada sigue sin la tarjeta.
    return null;
  }
  if (!titulo) return null;

  return (
    <aside
      aria-labelledby="proximos-huecos"
      className="rounded-3xl border border-[var(--n-borde)] bg-[var(--n-superficie)] p-6 shadow-xl shadow-black/5"
    >
      <p id="proximos-huecos" className="text-sm font-semibold text-[var(--n-primario)]">
        Próximos huecos libres
      </p>
      <p className="mt-1 font-[family-name:var(--n-titulos)] text-xl font-bold">{titulo}</p>
      {opciones.length ? (
        <ul className="mt-5 space-y-2">
          {opciones.map((o) => (
            <li key={o.clave}>
              <Link
                href={o.enlace}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--n-borde)] px-4 py-3 transition hover:border-[var(--n-primario)]"
              >
                <span>
                  <span className="block font-semibold">{o.texto}</span>
                  {o.detalle ? <span className="block text-sm text-[var(--n-suave)]">{o.detalle}</span> : null}
                </span>
                <span aria-hidden className="text-[var(--n-primario)] transition group-hover:translate-x-0.5">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-[var(--n-suave)]">No quedan huecos esta semana. Mira otros días en la página de reservas.</p>
      )}
      <Link href={base} className="mt-4 inline-block text-sm font-semibold text-[var(--n-primario)] underline-offset-2 hover:underline">
        Ver todos los servicios y horas
      </Link>
    </aside>
  );
}

