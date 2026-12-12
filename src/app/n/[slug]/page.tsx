import type { Metadata } from "next";
import { Fraunces } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { fichaNegocio } from "@/lib/datos";
import { abiertoAhora, agrupar, duracion, horaCorta, precioServicio } from "@/lib/formato";
import { DIAS_SEMANA, NOMBRE_SECTOR, type FichaNegocio, type Tema } from "@/lib/tipos";

/**
 * Web pública de un negocio: /n/<slug>. Se pinta con los colores de su «tema»
 * (variables CSS --n-*), así que cada negocio tiene su aspecto propio.
 * Los datos se leen en cada visita: un cambio en el panel se ve al momento.
 */

const fraunces = Fraunces({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-fraunces" });

const TEMA_POR_DEFECTO: Tema = {
  primario: "#7c6cf2",
  acento: "#fbbf24",
  fondo: "#ffffff",
  superficie: "#f7f7f8",
  texto: "#1c1c22",
  suave: "#5f5f6b",
  borde: "#e4e4e9",
  textoSobrePrimario: "#ffffff",
  fuenteTitulos: "display",
};

const FUENTE: Record<Tema["fuenteTitulos"], string> = {
  fraunces: "var(--font-fraunces), Georgia, serif",
  serif: "Georgia, 'Times New Roman', serif",
  display: "var(--font-titulo), var(--font-geist-sans), sans-serif",
};

export async function generateMetadata({ params }: PageProps<"/n/[slug]">): Promise<Metadata> {
  const negocio = await fichaNegocio((await params).slug);
  if (!negocio) return { title: "Negocio no encontrado" };
  return { title: { absolute: `${negocio.nombre} · ${NOMBRE_SECTOR[negocio.sector]}` }, description: negocio.descripcion };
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

  const tema: Tema = { ...TEMA_POR_DEFECTO, ...negocio.tema };
  const estilo = {
    "--n-primario": tema.primario,
    "--n-acento": tema.acento,
    "--n-fondo": tema.fondo,
    "--n-superficie": tema.superficie,
    "--n-texto": tema.texto,
    "--n-suave": tema.suave,
    "--n-borde": tema.borde,
    "--n-sobre-primario": tema.textoSobrePrimario,
    "--n-titulos": FUENTE[tema.fuenteTitulos] ?? FUENTE.display,
    colorScheme: esOscuro(tema.fondo) ? "dark" : "light",
  } as CSSProperties;

  return (
    <div style={estilo} className={`${fraunces.variable} flex min-h-screen flex-1 flex-col bg-[var(--n-fondo)] text-[var(--n-texto)]`}>
      <Cabecera negocio={negocio} />
      <main className="flex-1">
        <Portada negocio={negocio} />
        <Servicios negocio={negocio} />
        <Sobre negocio={negocio} />
        <Opiniones negocio={negocio} />
        <Horario negocio={negocio} />
        <Preguntas negocio={negocio} />
      </main>
      <footer className="border-t border-[var(--n-borde)] px-4 py-8 text-center text-sm text-[var(--n-suave)]">
        {negocio.demo ? <p>{negocio.nombre} es un negocio ficticio, creado para la demostración.</p> : null}
        <p className="mt-1">
          Web y reservas con{" "}
          <Link href="/" className="font-semibold underline-offset-2 hover:underline">
            Agenda Local
          </Link>
        </p>
      </footer>
    </div>
  );
}

function Cabecera({ negocio }: { negocio: FichaNegocio }) {
  return (
    <header className="sticky top-0 z-10 border-b border-[var(--n-borde)] bg-[var(--n-fondo)]/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
        <span className="font-[family-name:var(--n-titulos)] text-xl font-bold">{negocio.nombre}</span>
        <nav aria-label="Secciones" className="hidden gap-5 text-sm text-[var(--n-suave)] sm:flex">
          <a href="#servicios" className="hover:text-[var(--n-texto)]">
            {negocio.contenido.textosServicios?.titulo ?? "Servicios"}
          </a>
          <a href="#horario" className="hover:text-[var(--n-texto)]">
            Horario y contacto
          </a>
        </nav>
        <BotonReservar negocio={negocio} pequeno />
      </div>
    </header>
  );
}

/** Las reservas online llegan con el módulo de reservas. Mientras, el botón lleva al contacto. */
function BotonReservar({ negocio, pequeno = false }: { negocio: FichaNegocio; pequeno?: boolean }) {
  const texto = negocio.contenido.hero?.cta ?? "Reservar";
  return (
    <a
      href="#horario"
      className={`inline-flex items-center justify-center rounded-full bg-[var(--n-primario)] font-semibold text-[var(--n-sobre-primario)] transition hover:opacity-90 ${
        pequeno ? "px-4 py-2 text-sm" : "px-6 py-3"
      }`}
    >
      {texto}
    </a>
  );
}

function Portada({ negocio }: { negocio: FichaNegocio }) {
  const hero = negocio.contenido.hero;
  const abierto = abiertoAhora(negocio.horario, negocio.zona_horaria);
  return (
    <section className="mx-auto max-w-5xl px-4 py-16 sm:py-24">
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
      <h1 className="mt-4 max-w-3xl font-[family-name:var(--n-titulos)] text-4xl font-bold leading-tight sm:text-6xl">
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
  // Lo que se muestra en la carta o el catálogo. La «Mesa» del restaurante es para reservar, no un plato.
  const visibles = negocio.servicios.filter((s) => !(s.tipo === "mesa" && s.reservable));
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
              <p className="mt-3 text-sm text-[var(--n-suave)]">La reserva online estará disponible muy pronto. Mientras, escríbenos o llámanos.</p>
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

/** Un color de fondo #rrggbb es oscuro si su luminosidad es baja (para el color-scheme del navegador). */
function esOscuro(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}
