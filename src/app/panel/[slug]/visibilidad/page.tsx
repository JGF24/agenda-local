import type { Metadata } from "next";
import Link from "next/link";
import { guardarGoogle } from "@/app/acciones/panel";
import { AvisoPanel, AvisoSoloLectura, BotonGuardar, CampoPanel, Ocultos, PestanasNegocio } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { fichaParaVisibilidad } from "@/lib/panel";
import { enlaceResenas, fichaParaDirectorios, revisarVisibilidad, sitioUrl } from "@/lib/visibilidad";

export const metadata: Metadata = { title: "Visibilidad" };

/**
 * Visibilidad en Google y en asistentes de IA: qué le falta al negocio, su
 * ficha lista para copiar en los directorios, su perfil de Google y el enlace
 * para pedir reseñas. Solo el dueño.
 */
export default async function Visibilidad({ params, searchParams }: PageProps<"/panel/[slug]/visibilidad">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio: miNegocio } = await exigirPapel(slug, SOLO_DUENIO);
  const negocio = await fichaParaVisibilidad(miNegocio.id);
  const { puntos, comprobaciones } = revisarVisibilidad(negocio);
  const sitio = sitioUrl();
  const web = `${sitio}/n/${slug}`;
  const resenas = enlaceResenas(negocio.contenido.google?.placeId);
  const color = puntos >= 80 ? "text-bien" : puntos >= 50 ? "text-aviso" : "text-mal";

  return (
    <>
      <Titulo sub="Que te encuentren en Google, en Google Maps y cuando alguien pregunta a ChatGPT, Claude o Perplexity.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="visibilidad" esDuenio />
      {negocio.demo ? <AvisoSoloLectura /> : null}
      <AvisoPanel busqueda={busqueda} />

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Tarjeta>
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-titulo text-xl font-bold">Lo que tienes y lo que falta</h2>
            <p className={`font-titulo text-3xl font-bold ${color}`}>
              {puntos}
              <span className="text-base text-suave">/100</span>
            </p>
          </div>
          <ul className="mt-5 space-y-3">
            {comprobaciones.map((c) => (
              <li key={c.clave} className="flex gap-3">
                <span
                  aria-hidden
                  className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold ${c.ok ? "bg-bien/15 text-bien" : "bg-panel-2 text-suave"}`}
                >
                  {c.ok ? "✓" : "·"}
                </span>
                <div>
                  <p className="font-semibold">
                    <span className="sr-only">{c.ok ? "Hecho: " : "Falta: "}</span>
                    {c.titulo}
                  </p>
                  {c.ok ? null : <p className="text-sm text-suave">{c.consejo}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="space-y-3 text-sm">
          <h2 className="font-titulo text-xl font-bold">Ya está hecho en tu web</h2>
          <p className="text-suave">Agenda Local prepara tu web para los buscadores sin que tengas que tocar nada:</p>
          <ul className="list-disc space-y-1.5 pl-5 text-suave">
            <li>Datos estructurados de Google: tipo de negocio, dirección, horario, servicios con precio y botón de reservar.</li>
            <li>Título, descripción y vista previa para compartir.</li>
            <li>Mapa del sitio y permiso para Google, Bing y los buscadores de ChatGPT, Claude y Perplexity.</li>
            <li>
              Un resumen para asistentes de IA:{" "}
              <a href={`/n/${slug}/llms.txt`} className="font-semibold text-marca hover:underline">
                llms.txt
              </a>
              .
            </li>
          </ul>
          {negocio.demo ? <p className="text-aviso">Este negocio es de la demo: su web lleva «noindex» para no salir en Google con datos inventados.</p> : null}
        </Tarjeta>
      </div>

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="font-titulo text-xl font-bold">Tu perfil de Google</h2>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-suave">
            <li>
              Crea o reclama tu negocio en{" "}
              <a href="https://business.google.com/" target="_blank" rel="noopener noreferrer" className="font-semibold text-marca hover:underline">
                business.google.com
              </a>{" "}
              y verifícalo (Google te pide un código o un vídeo del local).
            </li>
            <li>Copia la ficha de aquí abajo para que nombre, dirección, teléfono y horario sean iguales en todas partes.</li>
            <li>
              En «Reservas» o «Sitio web para reservar», pega: <code className="break-all text-texto">{web}/reservar</code>
            </li>
            <li>
              Pega aquí el enlace de tu perfil y su Place ID (lo da el{" "}
              <a
                href="https://developers.google.com/maps/documentation/places/web-service/place-id"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-marca hover:underline"
              >
                buscador de Place ID de Google
              </a>
              ).
            </li>
          </ol>
          <form action={guardarGoogle} className="mt-4 grid gap-3">
            <Ocultos slug={slug} />
            <CampoPanel
              etiqueta="Enlace de tu perfil de Google"
              name="perfil"
              prefijo="google"
              type="url"
              placeholder="https://maps.app.goo.gl/..."
              maxLength={300}
              defaultValue={negocio.contenido.google?.perfil ?? ""}
            />
            <CampoPanel
              etiqueta="Place ID"
              name="placeId"
              prefijo="google"
              placeholder="ChIJ..."
              maxLength={200}
              defaultValue={negocio.contenido.google?.placeId ?? ""}
            />
            <div>
              <BotonGuardar>Guardar</BotonGuardar>
            </div>
          </form>
          {resenas ? (
            <div className="mt-5 rounded-xl bg-panel-2 p-4 text-sm">
              <p className="font-semibold">Enlace para pedir reseñas</p>
              <p className="mt-1 text-suave">Mándalo por WhatsApp o ponlo en un QR en el mostrador. Abre directamente «Escribir una reseña».</p>
              <a href={resenas} target="_blank" rel="noopener noreferrer" className="mt-2 block break-all font-semibold text-marca hover:underline">
                {resenas}
              </a>
            </div>
          ) : null}
        </Tarjeta>

        <Tarjeta>
          <h2 className="font-titulo text-xl font-bold">Ficha para copiar</h2>
          <p className="mt-1 text-sm text-suave">
            Los mismos datos para Google Business, Bing Places, Apple Business Connect y directorios. ChatGPT y otros asistentes cruzan estas fuentes: cuanto más coincidan, mejor.
          </p>
          <label htmlFor="ficha" className="sr-only">
            Ficha del negocio
          </label>
          <textarea
            id="ficha"
            readOnly
            rows={16}
            defaultValue={fichaParaDirectorios(negocio, sitio)}
            className="mt-3 w-full resize-y rounded-xl border border-borde bg-panel-2 p-3 font-mono text-xs leading-relaxed text-texto"
          />
          <p className="mt-2 text-xs text-suave">
            ¿Falta algo? Cámbialo en{" "}
            <Link href={`/panel/${slug}/datos`} className="font-semibold text-marca hover:underline">
              Datos y web
            </Link>{" "}
            o en{" "}
            <Link href={`/panel/${slug}/horario`} className="font-semibold text-marca hover:underline">
              Horario
            </Link>
            .
          </p>
        </Tarjeta>
      </section>
    </>
  );
}
