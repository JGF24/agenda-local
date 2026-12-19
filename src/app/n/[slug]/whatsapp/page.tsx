import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SimuladorWhatsapp } from "@/components/simulador-whatsapp";
import { asistenteConfigurado } from "@/lib/asistente";
import { obtenerUsuario } from "@/lib/auth";
import { fichaNegocio } from "@/lib/datos";

/**
 * Simulador del asistente por WhatsApp de un negocio: /n/<slug>/whatsapp.
 * Es el mismo asistente que el de la web, con las respuestas en el formato de
 * WhatsApp. Para conectarlo a un número de verdad, ver src/lib/whatsapp.ts.
 */

export async function generateMetadata({ params }: PageProps<"/n/[slug]/whatsapp">): Promise<Metadata> {
  const negocio = await fichaNegocio((await params).slug);
  return { title: negocio ? `WhatsApp de ${negocio.nombre} (simulador)` : "Negocio no encontrado", robots: { index: false } };
}

export default function PaginaSimulador(props: PageProps<"/n/[slug]/whatsapp">) {
  return (
    <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <Simulador {...props} />
    </Suspense>
  );
}

async function Simulador({ params }: PageProps<"/n/[slug]/whatsapp">) {
  const negocio = await fichaNegocio((await params).slug);
  if (!negocio) notFound();
  const usuario = await obtenerUsuario();

  return (
    <main className="min-h-screen bg-[#d8dcd6] px-4 py-8 sm:py-12">
      <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-5 text-neutral-800">
          <Link href={`/n/${negocio.slug}`} className="text-sm text-neutral-600 underline-offset-2 hover:underline">
            ← Volver a la web de {negocio.nombre}
          </Link>
          <h1 className="font-titulo text-3xl font-bold text-neutral-900 sm:text-4xl">El asistente de {negocio.nombre}, por WhatsApp</h1>
          <p className="text-lg text-neutral-700">
            Tus clientes escriben al WhatsApp del negocio y el asistente contesta al momento, a cualquier hora, con los precios, el horario y los huecos libres de verdad.
          </p>
          <ul className="space-y-2 text-neutral-700">
            <li>· Responde dudas con los datos del negocio, sin inventar.</li>
            <li>· Busca huecos libres en la agenda y propone horas.</li>
            <li>
              · Para reservar, en WhatsApp manda el enlace a la web.{" "}
              {usuario
                ? "En este simulador has entrado con tu cuenta, así que también puede reservar por ti después de que confirmes."
                : "Si entras con tu cuenta, en este simulador también puede reservar por ti."}
            </li>
          </ul>
          <p className="text-sm text-neutral-600">
            Simulador de la demo: no se envía nada a WhatsApp. Usa la IA de Claude y puede equivocarse, así que confirma lo importante.
          </p>
        </div>

        {asistenteConfigurado() ? (
          <SimuladorWhatsapp
            slug={negocio.slug}
            nombre={negocio.nombre}
            saludo={`¡Hola! 👋 Soy el asistente de ${negocio.nombre}. Pregúntame por precios, horario o dime qué quieres reservar y te busco hueco.`}
          />
        ) : (
          <p className="rounded-2xl bg-white p-6 text-neutral-700 shadow">El asistente no está disponible ahora mismo.</p>
        )}
      </div>
    </main>
  );
}
