import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BotonReservar, MarcoNegocio } from "@/components/marco-negocio";
import { ProximosHuecos } from "@/components/proximos-huecos";
import { datosEstructurados, jsonLd, sitioUrl } from "@/lib/visibilidad";
import { fichaNegocio } from "@/lib/datos";
import { abiertoAhora, agrupar, duracion, horaCorta, precioServicio } from "@/lib/formato";
import { DIAS_SEMANA, NOMBRE_SECTOR, type FichaNegocio } from "@/lib/tipos";

/**
 * Web pública de un negocio: /n/<slug>, con sus colores (ver MarcoNegocio).
 * Los datos se leen en cada visita: un cambio en el panel se ve al momento.
 */

export async function generateMetadata({ params }: PageProps<"/n/[slug]">): Promise<Metadata> {
  const negocio = await fichaNegocio((await params).slug);
  if (!negocio) return { title: "Negocio no encontrado" };
  const titulo = `${negocio.nombre} · ${NOMBRE_SECTOR[negocio.sector]}${negocio.ciudad ? ` en ${negocio.ciudad}` : ""}`;
  const web = `${sitioUrl()}/n/${negocio.slug}`;
  return {
    title: { absolute: titulo },
    description: negocio.descripcion,
    alternates: { canonical: web },
    openGraph: { type: "website", locale: "es_ES", url: web, siteName: negocio.nombre, title: titulo, description: negocio.descripcion },
    // Los negocios de la demo son inventados: no deben salir en los buscadores.
    robots: negocio.demo ? { index: false, follow: true } : undefined,
  };
}

export default function PaginaNegocio({ params }: PageProps<"/n/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <WebNegocio params={params} />
    </Suspense>
  );
}

async function WebNegocio({ params }: { params: PageProps<"/n/[slug]">["params"] }) {
  const negocio = await fichaNegocio((await params).slug);
  if (!negocio) notFound();

  return (
    <MarcoNegocio
      negocio={negocio}
      navegacion={
        <nav aria-label="Secciones" className="hidden gap-5 text-sm text-[var(--n-suave)] sm:flex">
          <a href="#servicios" className="hover:text-[var(--n-texto)]">
            {negocio.contenido.textosServicios?.titulo ?? "Servicios"}
          </a>
          <a href="#horario" className="hover:text-[var(--n-texto)]">
            Horario y contacto
          </a>
        </nav>
      }
    >
      {datosEstructurados(negocio).map((datos, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(datos) }} />
      ))}
      <Portada negocio={negocio} />
      <Servicios negocio={negocio} />
      <Sobre negocio={negocio} />
      <Opiniones negocio={negocio} />
      <Horario negocio={negocio} />
      <Preguntas negocio={negocio} />
    </MarcoNegocio>
  );
}

function Portada({ negocio }: { negocio: FichaNegocio }) {
  const hero = negocio.contenido.hero;
  const abierto = abiertoAhora(negocio.horario, negocio.zona_horaria);
  return (
    <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-16 sm:py-24 lg:grid-cols-[1fr_22rem]">
      <div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-semibold text-[var(--n-primario)]">{hero?.etiqueta ?? `${NOMBRE_SECTOR[negocio.sector]} · ${negocio.ciudad}`}</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              abierto ? "bg-emerald-500/15 text-emerald-600" : "bg-[var(--n-superficie)] text-[var(--n-suave)]"
            }`}
          >
            {abierto ? "Abierto ahora" : "Cerrado ahora"}
          </span>
        </div>
        <h1 className="mt-4 font-[family-name:var(--n-titulos)] text-4xl font-bold leading-tight sm:text-6xl">
          {hero?.titulo ?? negocio.nombre}
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-[var(--n-suave)]">{hero?.subtitulo ?? negocio.descripcion}</p>
        <div className="mt-8">
          <BotonReservar negocio={negocio} />
        </div>
        {hero?.destacados?.length ? (
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--n-suave)]">
            {hero.destacados.map((d) => (
              <li key={d} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--n-acento)]" />
                {d}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Suspense fallback={<div aria-hidden className="h-72 animate-pulse rounded-3xl bg-[var(--n-superficie)]" />}>
        <ProximosHuecos negocio={negocio} />
      </Suspense>
    </section>
  );
}

function Seccion({ id, titulo, sub, children }: { id: string; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className="scroll-mt-20 border-t border-[var(--n-borde)]">
      <div className="mx-auto max-w-5xl px-4 py-14">
        <h2 id={`${id}-titulo`} className="font-[family-name:var(--n-titulos)] text-3xl font-bold">
          {titulo}
        </h2>
        {sub ? <p className="mt-2 max-w-2xl text-[var(--n-suave)]">{sub}</p> : null}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function Servicios({ negocio }: { negocio: FichaNegocio }) {
  const textos = negocio.contenido.textosServicios;
  const visibles = negocio.servicios;
  if (!visibles.length) return null;
  return (
    <Seccion id="servicios" titulo={textos?.titulo ?? "Servicios y precios"} sub={textos?.subtitulo}>
      <div className="grid gap-8 md:grid-cols-2">
        {agrupar(visibles, (s) => s.categoria || "Servicios").map((grupo) => (
          <div key={grupo.clave}>
            <h3 className="text-sm font-semibold tracking-wide text-[var(--n-primario)]">{grupo.clave}</h3>
            <ul className="mt-3 divide-y divide-[var(--n-borde)]">
              {grupo.items.map((s) => (
                <li key={s.id} className="flex items-baseline justify-between gap-4 py-3">
                  <div>
                    <p className="font-medium">{s.nombre}</p>
                    {s.descripcion || s.duracion_min ? (
                      <p className="text-sm text-[var(--n-suave)]">{[s.descripcion, duracion(s.duracion_min)].filter(Boolean).join(" · ")}</p>
                    ) : null}
                  </div>
                  <p className="shrink-0 font-semibold">{precioServicio(s)}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {textos?.nota ? <p className="mt-6 text-sm text-[var(--n-suave)]">{textos.nota}</p> : null}
    </Seccion>
  );
}

function Sobre({ negocio }: { negocio: FichaNegocio }) {
  const sobre = negocio.contenido.sobre;
  const equipo = negocio.recursos.filter((r) => r.tipo === "profesional");
  if (!sobre && !equipo.length) return null;
  return (
    <Seccion id="sobre" titulo={sobre?.titulo ?? "El equipo"}>
      {sobre ? (
        <div className="grid gap-8 md:grid-cols-[3fr_2fr]">
          <div className="space-y-4 text-[var(--n-suave)]">
            {sobre.texto.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          <dl className="grid grid-cols-3 gap-3 self-start">
            {sobre.datos.map((d) => (
              <div key={d.etiqueta} className="rounded-2xl bg-[var(--n-superficie)] p-4 text-center">
                <dt className="sr-only">{d.etiqueta}</dt>
                <dd className="font-[family-name:var(--n-titulos)] text-2xl font-bold text-[var(--n-primario)]">{d.valor}</dd>
                <dd className="mt-1 text-xs text-[var(--n-suave)]">{d.etiqueta}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {equipo.length ? (
        <ul className="mt-10 grid gap-4 sm:grid-cols-3">
          {equipo.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-[var(--n-borde)] p-4">
              <span
                aria-hidden="true"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--n-primario)] font-semibold text-[var(--n-sobre-primario)]"
              >
                {p.nombre.charAt(0)}
              </span>
              <div>
                <p className="font-medium">{p.nombre}</p>
                <p className="text-sm text-[var(--n-suave)]">{p.descripcion}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Seccion>
  );
}

function Opiniones({ negocio }: { negocio: FichaNegocio }) {
  const opiniones = negocio.contenido.opiniones ?? [];
  if (!opiniones.length) return null;
  return (
    <Seccion id="opiniones" titulo="Lo que dicen">
      <ul className="grid gap-4 md:grid-cols-3">
        {opiniones.map((o) => (
          <li key={o.autor} className="rounded-2xl bg-[var(--n-superficie)] p-5">
            <p aria-label={`${o.estrellas} de 5 estrellas`} className="text-[var(--n-acento)]">
              {"★".repeat(o.estrellas)}
            </p>
            <blockquote className="mt-2">«{o.texto}»</blockquote>
            <p className="mt-3 text-sm text-[var(--n-suave)]">{o.autor}</p>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}

function Horario({ negocio }: { negocio: FichaNegocio }) {
  return (
    <Seccion id="horario" titulo="Horario y contacto">
      <div className="grid gap-10 md:grid-cols-2">
        <table className="w-full text-left">
          <caption className="sr-only">Horario de apertura</caption>
          <tbody className="divide-y divide-[var(--n-borde)]">
            {DIAS_SEMANA.map((dia, i) => {
              const tramos = negocio.horario.filter((t) => t.dia_semana === i + 1);
              return (
                <tr key={dia}>
                  <th scope="row" className="py-2.5 pr-4 font-medium">
                    {dia}
                  </th>
                  <td className="py-2.5 text-right text-[var(--n-suave)]">
                    {tramos.length ? tramos.map((t) => `${horaCorta(t.abre)}–${horaCorta(t.cierra)}`).join(" y ") : "Cerrado"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="space-y-4">
          {negocio.contenido.reserva ? (
            <div className="rounded-2xl border border-[var(--n-borde)] p-5">
              <h3 className="font-[family-name:var(--n-titulos)] text-xl font-bold">{negocio.contenido.reserva.titulo}</h3>
              <p className="mt-2 text-[var(--n-suave)]">{negocio.contenido.reserva.texto}</p>
              <div className="mt-4">
                <BotonReservar negocio={negocio} pequeno />
              </div>
            </div>
          ) : null}
          <dl className="space-y-2">
            {negocio.direccion ? <Dato etiqueta="Dirección">{negocio.direccion}</Dato> : null}
            {negocio.telefono ? <Dato etiqueta="Teléfono">{negocio.telefono}</Dato> : null}
            {negocio.email ? <Dato etiqueta="Email">{negocio.email}</Dato> : null}
          </dl>
        </div>
      </div>
    </Seccion>
  );
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <dt className="w-24 shrink-0 text-[var(--n-suave)]">{etiqueta}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function Preguntas({ negocio }: { negocio: FichaNegocio }) {
  const faq = negocio.contenido.faq ?? [];
  if (!faq.length) return null;
  return (
    <Seccion id="preguntas" titulo="Preguntas frecuentes">
      <div className="divide-y divide-[var(--n-borde)] rounded-2xl border border-[var(--n-borde)]">
        {faq.map((p) => (
          <details key={p.pregunta} className="group p-5">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-4">
                {p.pregunta}
                <span aria-hidden="true" className="text-[var(--n-suave)] transition group-open:rotate-45">
                  +
                </span>
              </span>
            </summary>
            <p className="mt-3 text-[var(--n-suave)]">{p.respuesta}</p>
          </details>
        ))}
      </div>
    </Seccion>
  );
}
