import type { Metadata } from "next";
import Link from "next/link";
import { guardarDatos } from "@/app/acciones/panel";
import { AvisoPanel, AvisoSoloLectura, BotonGuardar, CampoPanel, CasillaPanel, Ocultos, PestanasNegocio } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { datosDelNegocio } from "@/lib/panel";

export const metadata: Metadata = { title: "Datos y web" };

/** Nombre, contacto y si la web está publicada. Solo el dueño. */
export default async function Datos({ params, searchParams }: PageProps<"/panel/[slug]/datos">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, SOLO_DUENIO);
  const datos = await datosDelNegocio(negocio.id);
  const p = "datos";

  return (
    <>
      <Titulo sub="Lo que sale en la cabecera y el pie de tu web.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="datos" esDuenio />
      {negocio.demo ? <AvisoSoloLectura /> : null}
      <AvisoPanel busqueda={busqueda} />

      <Tarjeta>
        <form action={guardarDatos} className="grid gap-4 sm:grid-cols-2">
          <Ocultos slug={slug} />
          <CampoPanel etiqueta="Nombre del negocio" name="nombre" prefijo={p} required minLength={2} maxLength={80} defaultValue={datos.nombre} />
          <CampoPanel etiqueta="Ciudad" name="ciudad" prefijo={p} maxLength={60} defaultValue={datos.ciudad} />
          <CampoPanel
            etiqueta="Descripción corta"
            name="descripcion"
            prefijo={p}
            maxLength={300}
            defaultValue={datos.descripcion}
            className="sm:col-span-2"
          />
          <CampoPanel etiqueta="Dirección" name="direccion" prefijo={p} maxLength={160} defaultValue={datos.direccion} className="sm:col-span-2" />
          <CampoPanel etiqueta="Teléfono" name="telefono" prefijo={p} type="tel" maxLength={20} defaultValue={datos.telefono} />
          <CampoPanel etiqueta="Email de contacto" name="email" prefijo={p} type="email" maxLength={120} defaultValue={datos.email} />
          <CampoPanel
            etiqueta="Horas para cancelar con devolución"
            name="horas_cancelacion"
            prefijo={p}
            type="number"
            min={0}
            max={168}
            defaultValue={datos.horas_cancelacion}
          />
          <p className="self-end pb-2 text-xs text-suave">
            Si un cliente pagó al reservar y cancela con al menos estas horas de antelación, se le devuelve el pago. Si cancelas tú, se devuelve siempre.
          </p>
          <div className="sm:col-span-2">
            <CasillaPanel
              etiqueta={datos.aprobado ? "Web publicada (cualquiera puede verla y reservar)" : "Publicar la web (la revisamos antes de que se vea)"}
              name="publicado"
              prefijo={p}
              defaultChecked={datos.publicado || Boolean(datos.pide_publicar)}
            />
            {datos.pide_publicar && !datos.publicado ? (
              <p className="mt-1 text-sm font-medium text-marca">Pendiente de revisión: tu web se publicará en cuanto la aprobemos.</p>
            ) : null}
            <p className="mt-1 text-xs text-suave">
              Tu web está en{" "}
              <Link href={`/n/${slug}`} className="font-semibold text-marca hover:underline">
                /n/{slug}
              </Link>
              . Antes de publicarla, añade al menos un servicio y el horario.
            </p>
          </div>
          <div className="sm:col-span-2">
            <BotonGuardar>Guardar</BotonGuardar>
          </div>
        </form>
      </Tarjeta>
    </>
  );
}
