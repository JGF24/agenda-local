import { Fraunces } from "next/font/google";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { asistenteConfigurado } from "@/lib/asistente";
import type { Negocio, Tema } from "@/lib/tipos";
import { Asistente } from "./asistente";

/**
 * Marco de las páginas públicas de un negocio (su web y su página de reservas).
 * Se pinta con los colores de su «tema» mediante variables CSS --n-*, así que
 * cada negocio tiene su aspecto propio.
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

type NegocioDelMarco = Pick<Negocio, "slug" | "nombre" | "demo" | "tema" | "contenido">;

export function MarcoNegocio({ negocio, navegacion, children }: { negocio: NegocioDelMarco; navegacion?: ReactNode; children: ReactNode }) {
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
      <header className="sticky top-0 z-10 border-b border-[var(--n-borde)] bg-[var(--n-fondo)]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
          <Link href={`/n/${negocio.slug}`} className="font-[family-name:var(--n-titulos)] text-xl font-bold">
            {negocio.nombre}
          </Link>
          {navegacion}
          <BotonReservar negocio={negocio} pequeno />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-[var(--n-borde)] px-4 py-8 text-center text-sm text-[var(--n-suave)]">
        {negocio.demo ? <p>{negocio.nombre} es un negocio ficticio, creado para la demostración.</p> : null}
        {asistenteConfigurado() ? (
          <p className="mt-1">
            <Link href={`/n/${negocio.slug}/whatsapp`} className="font-semibold underline-offset-2 hover:underline">
              Prueba su asistente por WhatsApp (simulador)
            </Link>
          </p>
        ) : null}
        <p className="mt-1">
          Web y reservas con{" "}
          <Link href="/" className="font-semibold underline-offset-2 hover:underline">
            Agenda Local
          </Link>
        </p>
      </footer>
      {asistenteConfigurado() ? <Asistente slug={negocio.slug} nombre={negocio.nombre} /> : null}
    </div>
  );
}

export function BotonReservar({ negocio, pequeno = false }: { negocio: Pick<Negocio, "slug" | "contenido">; pequeno?: boolean }) {
  return (
    <Link
      href={`/n/${negocio.slug}/reservar`}
      className={`inline-flex items-center justify-center rounded-full bg-[var(--n-primario)] font-semibold text-[var(--n-sobre-primario)] transition hover:opacity-90 ${
        pequeno ? "px-4 py-2 text-sm" : "px-6 py-3"
      }`}
    >
      {negocio.contenido.hero?.cta ?? "Reservar"}
    </Link>
  );
}

/** Estilo de los botones secundarios dentro de la web de un negocio. */
export const BOTON_NEGOCIO_SECUNDARIO =
  "inline-flex items-center justify-center rounded-full border border-[var(--n-borde)] px-4 py-2 text-sm font-medium transition hover:border-[var(--n-primario)]";

/** Un color de fondo #rrggbb es oscuro si su luminosidad es baja (para el color-scheme del navegador). */
function esOscuro(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}
