import Link from "next/link";
import { Suspense } from "react";
import { BotonesDemo } from "@/components/demo";
import { Escaparate } from "@/components/escaparate";
import { ESTILO_BOTON, Esqueleto, Marca, Tarjeta } from "@/components/ui";
import { negociosPublicados } from "@/lib/datos";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { NOMBRE_SECTOR } from "@/lib/tipos";

type Modulo = { titulo: string; texto: string; icono: keyof typeof ICONOS; enlace: string; prueba: string };

const MODULOS: Modulo[] = [
  {
    titulo: "Web propia",
    texto: "Una web rápida con sus servicios, precios, horario, equipo y opiniones, con los colores del negocio.",
    icono: "web",
    enlace: "/n/lua-estudio",
    prueba: "Ver la web de Lúa Estudio",
  },
  {
    titulo: "Reservas online",
    texto: "Citas con un profesional, plazas en clases o mecánico y elevador a la vez en el taller, sin dobles reservas ni pasarse del aforo.",
    icono: "calendario",
    enlace: "/n/talleres-rodas/reservar",
    prueba: "Pedir cita en el taller",
  },
  {
    titulo: "Cobros",
    texto: "Pago o señal al reservar con Stripe, y devolución automática si se cancela a tiempo.",
    icono: "tarjeta",
    enlace: "/n/lua-estudio/reservar",
    prueba: "Reservar con señal",
  },
  {
    titulo: "Panel del negocio",
    texto: "Agenda del día, clientes, catálogo, horario, equipo y estadísticas, con permisos para cada persona.",
    icono: "panel",
    enlace: "#probar",
    prueba: "Entrar como dueño",
  },
  {
    titulo: "Asistente con IA",
    texto: "Responde dudas con los datos del negocio, busca huecos libres y reserva desde el chat de su web.",
    icono: "chispa",
    enlace: "/n/fisiomar",
    prueba: "Hablar con el de FisioMar",
  },
  {
    titulo: "Asistente por WhatsApp",
    texto: "El mismo asistente contestando en el WhatsApp del negocio, a cualquier hora.",
    icono: "chat",
    enlace: "/n/talleres-rodas/whatsapp",
    prueba: "Abrir el simulador",
  },
];

// Iconos de trazo (24×24), dibujados aquí para no añadir dependencias.
const ICONOS = {
  web: "M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01",
  calendario: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h3M8 17h6",
  tarjeta: "M3 6h18v12H3zM3 10h18M7 15h4",
  panel: "M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z",
  chispa: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  chat: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
};

function Icono({ nombre }: { nombre: keyof typeof ICONOS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={ICONOS[nombre]} />
    </svg>
  );
}

export default function Portada() {
  return (
    <>
      <header className="border-b border-borde">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4">
          <Marca />
          <nav className="flex items-center gap-2">
            <Link href="/login" className={ESTILO_BOTON.secundario}>
              Entrar
            </Link>
            <Link href="/registro" className={ESTILO_BOTON.principal}>
              Crear cuenta
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-14 sm:py-20">
        {!supabaseConfigurado() ? (
          <p role="alert" className="mb-8 rounded-lg border border-aviso/40 bg-aviso/10 px-4 py-3 text-sm text-aviso">
            Falta conectar la base de datos: copia <code>.env.example</code> como <code>.env.local</code> y rellénalo (pasos en el README).
          </p>
        ) : null}

        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="text-sm font-semibold tracking-wide text-marca">Para peluquerías, clínicas, talleres, gimnasios…</p>
            <h1 className="mt-3 font-titulo text-5xl font-bold leading-tight tracking-tight sm:text-6xl">
              Tu negocio, <span className="text-marca">abierto también en internet</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-suave">
              Web, reservas, cobros, clientes y un asistente con IA que contesta en la web y en WhatsApp. Mira cómo funciona en cuatro negocios de ejemplo.
            </p>
            <div id="probar" className="mt-8 scroll-mt-8">
              <BotonesDemo />
              <p className="mt-3 text-sm text-suave">
                Sin registrarte. Entras en cuatro negocios de ejemplo con dos meses de reservas;{" "}
                <a href="#negocios" className="font-semibold text-marca hover:underline">
                  o mira antes sus webs
                </a>
                .
              </p>
            </div>
          </div>
          <Escaparate />
        </div>

        <section aria-labelledby="negocios" className="mt-16 scroll-mt-8">
          <h2 id="negocios" className="font-titulo text-3xl font-bold">
            Negocios de ejemplo
          </h2>
          <p className="mt-1 text-suave">Son ficticios. Cada uno tiene su web, su catálogo y su horario.</p>
          <Suspense
            fallback={
              <Tarjeta className="mt-6">
                <Esqueleto lineas={3} />
              </Tarjeta>
            }
          >
            <Directorio />
          </Suspense>
        </section>

        <section aria-labelledby="modulos" className="mt-16">
          <h2 id="modulos" className="font-titulo text-3xl font-bold">
            Qué incluye
          </h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MODULOS.map((m) => (
              <Tarjeta key={m.titulo} className="flex flex-col">
                <span className="mb-4 grid size-10 place-items-center rounded-xl bg-marca/15 text-marca">
                  <Icono nombre={m.icono} />
                </span>
                <h3 className="font-titulo text-xl font-bold">{m.titulo}</h3>
                <p className="mt-2 flex-1 text-suave">{m.texto}</p>
                <Link href={m.enlace} className="mt-4 text-sm font-semibold text-marca hover:underline">
                  {m.prueba} →
                </Link>
              </Tarjeta>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-borde py-6 text-center text-sm text-suave">
        Proyecto de demostración. Los negocios de ejemplo y sus datos son ficticios.
      </footer>
    </>
  );
}

async function Directorio() {
  const negocios = await negociosPublicados({ soloDemo: true });
  if (!negocios.length) {
    return <p className="mt-6 text-suave">Todavía no hay negocios publicados.</p>;
  }
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {negocios.map((n) => (
        <li key={n.id}>
          <Link
            href={`/n/${n.slug}`}
            className="group flex h-full flex-col overflow-hidden rounded-2xl border border-borde bg-panel transition hover:-translate-y-0.5 hover:border-marca"
          >
            <span
              aria-hidden="true"
              className="block h-20"
              style={{
                background: `linear-gradient(120deg, ${n.tema.primario ?? "var(--color-marca)"}, ${n.tema.acento ?? n.tema.primario ?? "var(--color-marca)"})`,
              }}
            />
            <div className="flex flex-1 flex-col p-5 sm:p-6">
              <p className="text-sm text-suave">
                {NOMBRE_SECTOR[n.sector]}
                {n.ciudad ? ` · ${n.ciudad}` : ""}
              </p>
              <h3 className="mt-1 font-titulo text-2xl font-bold group-hover:text-marca">{n.nombre}</h3>
              <p className="mt-2 line-clamp-2 flex-1 text-suave">{n.descripcion}</p>
              <p className="mt-4 text-sm font-semibold text-marca">Ver su web →</p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
