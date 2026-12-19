import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { reservarCita, reservarPlaza } from "@/app/acciones/reservas";
import { BOTON_NEGOCIO_SECUNDARIO, MarcoNegocio } from "@/components/marco-negocio";
import { fichaNegocio, huecosLibres, sesionesConPlazas } from "@/lib/datos";
import { agrupar, avisoCobro, avisoDevolucion, centimos, diaSemana, diasSiguientes, duracion, etiquetaCobro, importeAlReservar, mayuscula, mensajeReserva, precioServicio } from "@/lib/formato";
import type { FichaNegocio, Servicio } from "@/lib/tipos";

/**
 * Reservar en un negocio: /n/<slug>/reservar
 *   sin parámetros        → elegir servicio (o ver las clases)
 *   ?servicio=3&dia=...   → elegir hueco de ese día (y, si se quiere, profesional con &con=)
 *   ?clases=1             → próximas clases con sus plazas
 * Todo funciona con enlaces y formularios normales, sin JavaScript en el navegador.
 */

export const metadata: Metadata = { title: "Reservar" };

const DIAS_VISTA = 14;

export default function PaginaReservar(props: PageProps<"/n/[slug]/reservar">) {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <Reservar {...props} />
    </Suspense>
  );
}

async function Reservar({ params, searchParams }: PageProps<"/n/[slug]/reservar">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const negocio = await fichaNegocio(slug);
  if (!negocio) notFound();

  const texto = (clave: string) => (typeof busqueda[clave] === "string" ? (busqueda[clave] as string) : "");
  const error = texto("error");
  const citas = negocio.servicios.filter((s) => s.reservable && s.tipo === "cita");
  const hayClases = negocio.servicios.some((s) => s.reservable && s.tipo === "clase");
  const servicio = citas.find((s) => String(s.id) === texto("servicio"));

  let contenido: ReactNode;
  if (servicio) {
    contenido = <ElegirHueco negocio={negocio} servicio={servicio} dia={texto("dia")} con={texto("con")} />;
  } else if (texto("clases") || (hayClases && !citas.length)) {
    contenido = <ElegirClase negocio={negocio} />;
  } else {
    contenido = <ElegirServicio negocio={negocio} citas={citas} hayClases={hayClases} />;
  }

  return (
    <MarcoNegocio negocio={negocio}>
      <section className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="font-[family-name:var(--n-titulos)] text-4xl font-bold">{negocio.contenido.reserva?.titulo ?? "Reservar"}</h1>
        {error ? (
          <p role="alert" className="mt-6 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm">
            {mensajeReserva(error)}
          </p>
        ) : null}
        <div className="mt-8">{contenido}</div>
      </section>
    </MarcoNegocio>
  );
}

function ElegirServicio({ negocio, citas, hayClases }: { negocio: FichaNegocio; citas: Servicio[]; hayClases: boolean }) {
  if (!citas.length && !hayClases) {
    return <p className="text-[var(--n-suave)]">Este negocio todavía no tiene reservas online. Llámanos o escríbenos para pedir cita.</p>;
  }
  return (
    <div className="space-y-8">
      <p className="text-[var(--n-suave)]">{negocio.contenido.reserva?.texto ?? "Elige qué quieres reservar."}</p>
      {hayClases ? (
        <Link href={`/n/${negocio.slug}/reservar?clases=1`} className={BOTON_NEGOCIO_SECUNDARIO}>
          Ver las clases de esta semana
        </Link>
      ) : null}
      {agrupar(citas, (s) => s.categoria || "Servicios").map((grupo) => (
        <div key={grupo.clave}>
          <h2 className="text-sm font-semibold tracking-wide text-[var(--n-primario)]">{grupo.clave}</h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {grupo.items.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/n/${negocio.slug}/reservar?servicio=${s.id}`}
                  className="flex h-full items-start justify-between gap-3 rounded-2xl border border-[var(--n-borde)] p-4 transition hover:border-[var(--n-primario)]"
                >
                  <span>
                    <span className="block font-medium">{s.nombre}</span>
                    <span className="text-sm text-[var(--n-suave)]">{duracion(s.duracion_min)}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold">{precioServicio(s)}</span>
                    {etiquetaCobro(s) ? <span className="block text-xs text-[var(--n-suave)]">{etiquetaCobro(s)}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

async function ElegirHueco({ negocio, servicio, dia, con }: { negocio: FichaNegocio; servicio: Servicio; dia: string; con: string }) {
  const zona = negocio.zona_horaria;
  const abiertos = new Set(negocio.horario.map((t) => t.dia_semana));
  const dias = diasSiguientes(zona, DIAS_VISTA).filter((d) => abiertos.has(diaSemana(d)));
  const elegido = dias.includes(dia) ? dia : dias[0];
  const base = `/n/${negocio.slug}/reservar?servicio=${servicio.id}`;

  const huecos = elegido ? await huecosLibres(servicio.id, elegido) : [];
  const profesionales = [...new Map(huecos.map((h) => [String(h.recurso_id), h.recurso])).entries()];
  const filtrados = con ? huecos.filter((h) => String(h.recurso_id) === con) : huecos;
  // Una hora por botón: si hay varios profesionales libres, la base de datos asigna el primero.
  const horas = [...new Map(filtrados.map((h) => [h.empieza, h])).values()];

  const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const formatoHora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3 rounded-2xl bg-[var(--n-superficie)] p-4">
        <p>
          <span className="font-semibold">{servicio.nombre}</span>
          <span className="text-[var(--n-suave)]"> · {[duracion(servicio.duracion_min), precioServicio(servicio)].filter(Boolean).join(" · ")}</span>
        </p>
        <Link href={`/n/${negocio.slug}/reservar`} className="text-sm underline-offset-2 hover:underline">
          Cambiar de servicio
        </Link>
      </div>
      {huecos.some((h) => h.puesto) ? (
        <p className="-mt-4 text-sm text-[var(--n-suave)]">
          Solo salen las horas con un profesional y un {huecos.find((h) => h.puesto)?.puesto?.replace(/\s*\d+$/, "").toLowerCase() || "puesto"} libres a la vez. Te lo asignamos al reservar.
        </p>
      ) : null}

      <Paso titulo="Día">
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {dias.map((d) => (
            <li key={d}>
              <Link
                href={`${base}&dia=${d}${con ? `&con=${con}` : ""}`}
                aria-current={d === elegido ? "date" : undefined}
                className={`block whitespace-nowrap rounded-full border px-4 py-2 text-sm ${
                  d === elegido
                    ? "border-[var(--n-primario)] bg-[var(--n-primario)] text-[var(--n-sobre-primario)]"
                    : "border-[var(--n-borde)] hover:border-[var(--n-primario)]"
                }`}
              >
                {mayuscula(formatoDia.format(new Date(`${d}T12:00:00Z`)))}
              </Link>
            </li>
          ))}
        </ul>
      </Paso>

      {profesionales.length > 1 ? (
        <Paso titulo="Con quién">
          <ul className="flex flex-wrap gap-2">
            {[["", "Me da igual"], ...profesionales].map(([id, nombre]) => (
              <li key={id}>
                <Link
                  href={`${base}&dia=${elegido}${id ? `&con=${id}` : ""}`}
                  aria-current={con === id ? "true" : undefined}
                  className={`block rounded-full border px-4 py-2 text-sm ${
                    con === id ? "border-[var(--n-primario)] font-semibold" : "border-[var(--n-borde)] hover:border-[var(--n-primario)]"
                  }`}
                >
                  {nombre}
                </Link>
              </li>
            ))}
          </ul>
        </Paso>
      ) : null}

      <Paso titulo="Hora">
        {horas.length ? (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {horas.map((h) => (
              <li key={h.empieza}>
                <form action={reservarCita}>
                  <input type="hidden" name="slug" value={negocio.slug} />
                  <input type="hidden" name="servicio" value={servicio.id} />
                  <input type="hidden" name="empieza" value={h.empieza} />
                  <input type="hidden" name="recurso" value={con} />
                  <input type="hidden" name="dia" value={elegido} />
                  <button
                    type="submit"
                    className="w-full rounded-xl border border-[var(--n-borde)] px-2 py-2.5 text-sm font-medium transition hover:border-[var(--n-primario)] hover:bg-[var(--n-primario)] hover:text-[var(--n-sobre-primario)]"
                  >
                    {formatoHora.format(new Date(h.empieza))}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[var(--n-suave)]">No quedan huecos libres este día. Prueba con otro.</p>
        )}
        {avisoCobro(servicio, negocio.horas_cancelacion) ? (
          <AvisoPago texto={avisoCobro(servicio, negocio.horas_cancelacion)!} />
        ) : (
          <p className="mt-4 text-sm text-[var(--n-suave)]">Al pulsar una hora la reserva queda hecha. Si no has entrado en tu cuenta, te la pediremos antes.</p>
        )}
      </Paso>
    </div>
  );
}

async function ElegirClase({ negocio }: { negocio: FichaNegocio }) {
  const sesiones = await sesionesConPlazas(negocio.id, 7);
  const servicios = new Map(negocio.servicios.map((s) => [s.id, s]));
  const conPago = sesiones.some((s) => {
    const servicio = servicios.get(s.servicio_id);
    return servicio ? importeAlReservar(servicio) > 0 : false;
  });
  const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: negocio.zona_horaria });
  const formatoHora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: negocio.zona_horaria });

  if (!sesiones.length) {
    return <p className="text-[var(--n-suave)]">No hay clases programadas en los próximos días.</p>;
  }
  return (
    <div className="space-y-8">
      {conPago ? (
        <AvisoPago texto={`Algunas clases se pagan con tarjeta al reservar. ${avisoDevolucion(negocio.horas_cancelacion)}`} />
      ) : null}
      {agrupar(sesiones, (s) => formatoDia.format(new Date(s.empieza))).map((grupo) => (
        <div key={grupo.clave}>
          <h2 className="text-sm font-semibold tracking-wide text-[var(--n-primario)]">{mayuscula(grupo.clave)}</h2>
          <ul className="mt-3 divide-y divide-[var(--n-borde)] rounded-2xl border border-[var(--n-borde)]">
            {grupo.items.map((s) => {
              const libres = s.aforo - s.ocupadas;
              const servicioClase = servicios.get(s.servicio_id);
              const importe = servicioClase ? importeAlReservar(servicioClase) : 0;
              return (
                <li key={s.id} className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium">
                      {formatoHora.format(new Date(s.empieza))} · {s.servicio}
                    </p>
                    <p className="text-sm text-[var(--n-suave)]">
                      {[s.recurso, duracion(s.duracion_min), libres > 0 ? `${libres} de ${s.aforo} plazas libres` : "Completa"].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {s.reservada ? (
                    <span className="text-sm font-semibold text-emerald-600">Tienes plaza</span>
                  ) : libres > 0 ? (
                    <form action={reservarPlaza}>
                      <input type="hidden" name="slug" value={negocio.slug} />
                      <input type="hidden" name="sesion" value={s.id} />
                      <button
                        type="submit"
                        className="rounded-full bg-[var(--n-primario)] px-4 py-2 text-sm font-semibold text-[var(--n-sobre-primario)] hover:opacity-90"
                      >
                        {importe ? `Reservar y pagar ${centimos(importe)}` : "Reservar plaza"}
                      </button>
                    </form>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Aviso antes de reservar algo que se paga con tarjeta. Todo va en modo prueba de Stripe. */
function AvisoPago({ texto }: { texto: string }) {
  return (
    <div className="mt-4 rounded-xl border border-[var(--n-borde)] bg-[var(--n-superficie)] p-4 text-sm">
      <p>{texto}</p>
      <p className="mt-2 text-[var(--n-suave)]">
        Al pulsar pasarás a la página de pago de Stripe y el hueco queda apartado 30 minutos. Es una demo en modo prueba: paga con la tarjeta{" "}
        <span className="font-mono">4242 4242 4242 4242</span>, cualquier fecha futura y cualquier CVC.
      </p>
    </div>
  );
}

function Paso({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-[var(--n-suave)]">{titulo}</h2>
      {children}
    </div>
  );
}
