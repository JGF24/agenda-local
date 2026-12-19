import Link from "next/link";
import { Suspense } from "react";
import { BotonesDemo } from "@/components/demo";
import { ESTILO_BOTON, Esqueleto, Marca, Tarjeta } from "@/components/ui";
import { negociosPublicados } from "@/lib/datos";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { NOMBRE_SECTOR } from "@/lib/tipos";

const MODULOS = [
  { titulo: "Web propia", texto: "Una web rápida con sus servicios, precios, horario, equipo y opiniones, con los colores del negocio." },
  { titulo: "Reservas online", texto: "Citas con un profesional, plazas en clases o hueco en el taller, sin dobles reservas ni pasarse del aforo." },
  { titulo: "Cobros", texto: "Pago o señal al reservar con Stripe, y devolución automática si se cancela a tiempo." },
  { titulo: "Panel del negocio", texto: "Agenda del día, clientes, catálogo, horario, equipo y estadísticas, con permisos para cada persona." },
  { titulo: "Asistente con IA", texto: "Responde dudas con los datos del negocio, busca huecos libres y reserva desde el chat de su web." },
  { titulo: "Asistente por WhatsApp", texto: "El mismo asistente contestando en el WhatsApp del negocio. Pruébalo con el simulador desde la web de cada negocio." },
];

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

        <p className="text-sm font-semibold tracking-wide text-marca">Para peluquerías, clínicas, talleres, gimnasios…</p>
        <h1 className="mt-3 max-w-3xl font-titulo text-5xl font-bold leading-tight tracking-tight sm:text-6xl">
          Tu negocio, <span className="text-marca">abierto también en internet</span>
        </h1>
        <p className="mt-5 max-w-xl text-lg text-suave">
          Web, reservas, cobros, clientes y un asistente con IA en un solo sitio. Mira cómo funciona en cuatro negocios de ejemplo.
        </p>
        <div className="mt-8">
          <BotonesDemo />
          <p className="mt-3 text-sm text-suave">
            Sin registrarte. Entras en cuatro negocios de ejemplo con dos meses de reservas;{" "}
            <a href="#negocios" className="font-semibold text-marca hover:underline">
              o mira antes sus webs
            </a>
            .
          </p>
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
              <Tarjeta key={m.titulo}>
                <h3 className="flex flex-wrap items-center gap-2 font-titulo text-xl font-bold">
                  {m.titulo}
                  {"pronto" in m ? (
                    <span className="rounded-full border border-borde px-2 py-0.5 font-sans text-xs font-semibold text-suave">Próximamente</span>
                  ) : null}
                </h3>
                <p className="mt-2 text-suave">{m.texto}</p>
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
  const negocios = await negociosPublicados();
  if (!negocios.length) {
    return <p className="mt-6 text-suave">Todavía no hay negocios publicados.</p>;
  }
  return (
    <ul className="mt-6 grid gap-4 sm:grid-cols-2">
      {negocios.map((n) => (
        <li key={n.id}>
          <Link
            href={`/n/${n.slug}`}
            className="group block h-full rounded-2xl border border-borde bg-panel p-5 transition hover:border-marca sm:p-6"
          >
            <span aria-hidden="true" className="mb-4 block h-1.5 w-16 rounded-full" style={{ background: n.tema.primario ?? "var(--color-marca)" }} />
            <p className="text-sm text-suave">
              {NOMBRE_SECTOR[n.sector]}
              {n.ciudad ? ` · ${n.ciudad}` : ""}
            </p>
            <h3 className="mt-1 font-titulo text-2xl font-bold group-hover:text-marca">{n.nombre}</h3>
            <p className="mt-2 line-clamp-2 text-suave">{n.descripcion}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
