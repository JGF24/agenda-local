import type { Metadata } from "next";
import Link from "next/link";
import { PestanasNegocio } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { euros } from "@/lib/formato";
import { estadisticasDelNegocio } from "@/lib/panel";
import { DIAS_SEMANA, type EstadisticasNegocio } from "@/lib/tipos";

export const metadata: Metadata = { title: "Estadísticas" };

const PERIODOS = [7, 30, 90, 365] as const;
const NOMBRE_PERIODO: Record<(typeof PERIODOS)[number], string> = { 7: "7 días", 30: "30 días", 90: "90 días", 365: "Un año" };

const DIA_CORTO = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
const fechaCorta = (dia: string) => DIA_CORTO.format(new Date(`${dia}T12:00:00Z`));
const PORCENTAJE = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 0 });

/** Estadísticas del negocio en un periodo. Solo el dueño (incluyen lo facturado). */
export default async function Estadisticas({ params, searchParams }: PageProps<"/panel/[slug]/estadisticas">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, SOLO_DUENIO);
  const pedido = Number(busqueda.dias);
  const dias = (PERIODOS as readonly number[]).includes(pedido) ? (pedido as (typeof PERIODOS)[number]) : 30;
  const e = await estadisticasDelNegocio(negocio.id, dias);

  const total = e.reservas + e.canceladas;
  const cifras = [
    {
      valor: String(e.reservas),
      texto: "reservas",
      detalle: total ? `${PORCENTAJE.format(e.canceladas / total)} canceladas (${e.canceladas})` : "ninguna cancelada",
    },
    { valor: euros(e.facturado), texto: "facturado (estimado)", detalle: "precio de las visitas ya pasadas" },
    { valor: String(e.clientes_activos), texto: "clientes con reserva", detalle: `${e.clientes_nuevos} nuevos en el periodo` },
    e.ocupacion.sesiones
      ? {
          valor: PORCENTAJE.format(e.ocupacion.plazas ? e.ocupacion.ocupadas / e.ocupacion.plazas : 0),
          texto: "ocupación de las clases",
          detalle: `${e.ocupacion.ocupadas} de ${e.ocupacion.plazas} plazas en ${e.ocupacion.sesiones} ${e.ocupacion.sesiones === 1 ? "sesión" : "sesiones"}`,
        }
      : { valor: String(e.proximas), texto: "reservas en los próximos 7 días", detalle: "lo que ya tienes en la agenda" },
  ];

  return (
    <>
      <Titulo sub="Cómo va tu negocio: reservas, clientes y lo facturado.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="estadisticas" esDuenio />

      <nav aria-label="Periodo" className="mb-6 flex flex-wrap items-center gap-2">
        {PERIODOS.map((p) => (
          <Link
            key={p}
            href={`/panel/${slug}/estadisticas?dias=${p}`}
            aria-current={p === dias ? "page" : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${
              p === dias ? "border-marca bg-marca/15 text-marca" : "border-borde text-suave hover:text-texto"
            }`}
          >
            {NOMBRE_PERIODO[p]}
          </Link>
        ))}
        <span className="ml-1 text-sm text-suave">
          Del {fechaCorta(e.desde)} al {fechaCorta(e.hasta)}
        </span>
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cifras.map((c) => (
          <Tarjeta key={c.texto}>
            <p className="font-titulo text-3xl font-bold tabular-nums">{c.valor}</p>
            <p className="mt-1 text-sm font-medium">{c.texto}</p>
            <p className="mt-0.5 text-xs text-suave">{c.detalle}</p>
          </Tarjeta>
        ))}
      </div>

      <Tarjeta className="mt-6">
        <h2 className="font-titulo text-xl font-bold">Reservas por {dias > 90 ? "semana" : "día"}</h2>
        <GraficoColumnas columnas={columnas(e)} />
      </Tarjeta>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="font-titulo text-xl font-bold">Por servicio</h2>
          <ListaBarras
            filas={e.por_servicio.map((s) => ({ nombre: s.nombre, valor: s.reservas, detalle: s.facturado ? euros(s.facturado) : undefined }))}
            vacio="Sin reservas en este periodo."
          />
        </Tarjeta>
        <Tarjeta>
          <h2 className="font-titulo text-xl font-bold">Por profesional</h2>
          <ListaBarras filas={e.por_profesional.map((p) => ({ nombre: p.nombre, valor: p.reservas }))} vacio="Sin reservas con profesional en este periodo." />
        </Tarjeta>
        <Tarjeta className="lg:col-span-2">
          <h2 className="font-titulo text-xl font-bold">Por día de la semana</h2>
          <ListaBarras filas={e.por_dia_semana.map((d) => ({ nombre: DIAS_SEMANA[d.dia - 1], valor: d.reservas }))} vacio="" />
        </Tarjeta>
      </div>
    </>
  );
}

type Columna = { etiqueta: string; valor: number };

/** Una columna por día; en periodos largos, una por semana (si no, serían hilos de 1 px). */
function columnas(e: EstadisticasNegocio): Columna[] {
  const dias = [...e.por_dia].sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (e.dias <= 90) return dias.map((d) => ({ etiqueta: fechaCorta(d.fecha), valor: d.reservas }));
  const semanas: Columna[] = [];
  for (let i = 0; i < dias.length; i += 7) {
    const trozo = dias.slice(i, i + 7);
    semanas.push({ etiqueta: `Semana del ${fechaCorta(trozo[0].fecha)}`, valor: trozo.reduce((s, d) => s + d.reservas, 0) });
  }
  return semanas;
}

/**
 * Gráfico de columnas de una sola serie, sin JavaScript: cada columna se puede
 * enfocar con el teclado y enseña su valor al pasar el ratón o al enfocarla.
 * Debajo, la tabla con los mismos datos.
 */
function GraficoColumnas({ columnas }: { columnas: Columna[] }) {
  const maximo = Math.max(1, ...columnas.map((c) => c.valor));
  const total = columnas.reduce((s, c) => s + c.valor, 0);
  if (!total) return <p className="mt-4 text-sm text-suave">Sin reservas en este periodo.</p>;
  const medio = Math.floor(columnas.length / 2);

  return (
    <>
      <div className="mt-6 flex gap-3">
        {/* Eje: solo el máximo y el cero, sin rejilla que compita con los datos. */}
        <div className="flex h-40 flex-col justify-between text-right text-xs text-suave tabular-nums" aria-hidden="true">
          <span>{maximo}</span>
          <span>0</span>
        </div>
        <div className="relative flex h-40 flex-1 items-end gap-[2px] border-b border-borde" role="list" aria-label="Reservas en el periodo">
          {columnas.map((c) => (
            <div
              key={c.etiqueta}
              role="listitem"
              tabIndex={0}
              aria-label={`${c.etiqueta}: ${c.valor} ${c.valor === 1 ? "reserva" : "reservas"}`}
              className="group relative flex h-full min-w-0 flex-1 items-end focus:outline-none"
            >
              <div
                className="w-full rounded-t-[4px] bg-marca transition group-hover:brightness-125 group-focus:brightness-125"
                style={{ height: c.valor ? `${Math.max(2, (c.valor / maximo) * 100)}%` : 0 }}
              />
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-borde bg-panel-2 px-2 py-1 text-xs shadow-lg group-hover:block group-focus:block">
                <strong className="tabular-nums">{c.valor}</strong> <span className="text-suave">{c.etiqueta}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-8 text-xs text-suave" aria-hidden="true">
        <span>{columnas[0].etiqueta}</span>
        {columnas.length > 2 ? <span>{columnas[medio].etiqueta}</span> : null}
        <span>{columnas[columnas.length - 1].etiqueta}</span>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-suave hover:text-texto">Ver los datos en una tabla</summary>
        <table className="mt-2 w-full max-w-sm text-left">
          <thead className="text-xs text-suave">
            <tr>
              <th scope="col" className="py-1 font-medium">
                Fecha
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Reservas
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-borde">
            {columnas.map((c) => (
              <tr key={c.etiqueta}>
                <td className="py-1">{c.etiqueta}</td>
                <td className="py-1 text-right tabular-nums">{c.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

/** Barras horizontales con el nombre y el número escritos: se leen sin depender del color. */
function ListaBarras({ filas, vacio }: { filas: { nombre: string; valor: number; detalle?: string }[]; vacio: string }) {
  if (!filas.length) return <p className="mt-4 text-sm text-suave">{vacio}</p>;
  const maximo = Math.max(1, ...filas.map((f) => f.valor));
  return (
    <ul className="mt-4 space-y-3">
      {filas.slice(0, 8).map((f) => (
        <li key={f.nombre}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{f.nombre}</span>
            <span className="shrink-0 tabular-nums">
              <strong>{f.valor}</strong>
              {f.detalle ? <span className="text-suave"> · {f.detalle}</span> : null}
            </span>
          </div>
          <div className="h-2 rounded-full bg-panel-2" aria-hidden="true">
            <div className="h-2 rounded-full bg-marca" style={{ width: f.valor ? `${Math.max(2, (f.valor / maximo) * 100)}%` : 0 }} />
          </div>
        </li>
      ))}
      {filas.length > 8 ? <li className="text-xs text-suave">Y {filas.length - 8} más con menos reservas.</li> : null}
    </ul>
  );
}
