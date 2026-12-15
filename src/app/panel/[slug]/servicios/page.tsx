import type { Metadata } from "next";
import { borrarServicio, guardarServicio } from "@/app/acciones/panel";
import { AvisoPanel, AvisoSoloLectura, BotonGuardar, BotonQuitar, CampoPanel, CasillaPanel, Ocultos, PestanasNegocio, SelectorPanel } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { agrupar, centimos, duracion, precioServicio } from "@/lib/formato";
import { serviciosDelNegocio } from "@/lib/panel";
import type { ServicioPanel } from "@/lib/tipos";

export const metadata: Metadata = { title: "Servicios" };

/** Catálogo del negocio: lo que se ofrece en su web, a qué precio y cómo se reserva. Solo el dueño. */
export default async function Servicios({ params, searchParams }: PageProps<"/panel/[slug]/servicios">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, SOLO_DUENIO);
  const servicios = await serviciosDelNegocio(negocio.id);
  const grupos = agrupar(servicios, (s) => s.categoria || "Sin categoría");

  return (
    <>
      <Titulo sub="Lo que ofreces en tu web, a qué precio y cómo se reserva.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="servicios" esDuenio />
      {negocio.demo ? <AvisoSoloLectura /> : null}
      <AvisoPanel busqueda={busqueda} />

      {grupos.length ? (
        <div className="space-y-8">
          {grupos.map(({ clave, items }) => (
            <section key={clave}>
              <h2 className="mb-3 font-titulo text-xl font-bold">{clave}</h2>
              <ul className="space-y-3">
                {items.map((s) => (
                  <li key={s.id}>
                    <FichaServicio slug={slug} servicio={s} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Tarjeta>
          <p className="text-suave">Aún no tienes servicios. Añade el primero aquí abajo.</p>
        </Tarjeta>
      )}

      <Tarjeta className="mt-8">
        <h2 className="mb-4 font-titulo text-xl font-bold">Añadir un servicio</h2>
        <FormularioServicio slug={slug} />
      </Tarjeta>
    </>
  );
}

function FichaServicio({ slug, servicio: s }: { slug: string; servicio: ServicioPanel }) {
  const detalles = [
    precioServicio(s),
    duracion(s.duracion_min),
    s.tipo === "clase" ? `clase de ${s.aforo} plazas` : s.reservable ? "cita" : "no se reserva",
    s.cobro === "senal" ? `señal de ${centimos(s.senal_centimos ?? 0)}` : s.cobro === "total" ? "se paga al reservar" : "",
  ].filter(Boolean);
  return (
    <Tarjeta className={s.activo ? "" : "opacity-70"}>
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
          <span>
            <span className="font-semibold">{s.nombre}</span>
            {s.activo ? null : <span className="ml-2 rounded-full bg-panel-2 px-2 py-0.5 text-xs text-suave">Desactivado</span>}
            <span className="block text-sm text-suave">{detalles.join(" · ")}</span>
          </span>
          <span className="text-sm font-medium text-marca">Editar</span>
        </summary>
        <div className="mt-5 border-t border-borde pt-5">
          <FormularioServicio slug={slug} servicio={s} />
          <div className="mt-4 flex justify-end">
            <BotonQuitar accion={borrarServicio} slug={slug} id={s.id} etiqueta={`Borrar ${s.nombre}`}>
              Borrar servicio
            </BotonQuitar>
          </div>
        </div>
      </details>
    </Tarjeta>
  );
}

function FormularioServicio({ slug, servicio }: { slug: string; servicio?: ServicioPanel }) {
  const prefijo = servicio ? `s${servicio.id}` : "nuevo";
  return (
    <form action={guardarServicio} className="grid gap-4 sm:grid-cols-2">
      <Ocultos slug={slug} id={servicio?.id ?? ""} />
      <CampoPanel etiqueta="Nombre" name="nombre" prefijo={prefijo} required maxLength={80} defaultValue={servicio?.nombre} />
      <CampoPanel
        etiqueta="Categoría (pestaña de la web)"
        name="categoria"
        prefijo={prefijo}
        maxLength={60}
        placeholder="Corte, Color, Clases..."
        defaultValue={servicio?.categoria}
      />
      <CampoPanel etiqueta="Descripción" name="descripcion" prefijo={prefijo} maxLength={300} defaultValue={servicio?.descripcion} className="sm:col-span-2" />
      <CampoPanel
        etiqueta="Precio (€)"
        name="precio"
        prefijo={prefijo}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        defaultValue={servicio?.precio ?? ""}
      />
      <CampoPanel
        etiqueta="Precio como texto (opcional)"
        name="precio_texto"
        prefijo={prefijo}
        maxLength={40}
        placeholder="desde 75 €, 45 €/mes..."
        defaultValue={servicio?.precio_texto}
      />
      <CampoPanel
        etiqueta="Duración (minutos)"
        name="duracion_min"
        prefijo={prefijo}
        type="number"
        min={5}
        max={600}
        step={5}
        defaultValue={servicio?.duracion_min ?? ""}
      />
      <SelectorPanel etiqueta="Cómo se reserva" name="tipo" prefijo={prefijo} defaultValue={servicio?.tipo ?? "cita"}>
        <option value="cita">Cita con un profesional</option>
        <option value="clase">Clase con plazas</option>
      </SelectorPanel>
      <CampoPanel
        etiqueta="Plazas por clase"
        name="aforo"
        prefijo={prefijo}
        type="number"
        min={1}
        max={100}
        defaultValue={servicio?.aforo ?? 1}
      />
      <SelectorPanel etiqueta="Cobro" name="cobro" prefijo={prefijo} defaultValue={servicio?.cobro ?? "local"}>
        <option value="local">Se paga en el local</option>
        <option value="senal">Señal con tarjeta al reservar</option>
        <option value="total">Pago completo con tarjeta al reservar</option>
      </SelectorPanel>
      <CampoPanel
        etiqueta="Señal (€, si pides señal)"
        name="senal"
        prefijo={prefijo}
        type="number"
        min={0.5}
        step="0.01"
        inputMode="decimal"
        defaultValue={servicio?.senal_centimos ? servicio.senal_centimos / 100 : ""}
      />
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2 pb-2">
        <CasillaPanel etiqueta="Se puede reservar" name="reservable" prefijo={prefijo} defaultChecked={servicio?.reservable ?? true} />
        <CasillaPanel etiqueta="Sale en la web" name="activo" prefijo={prefijo} defaultChecked={servicio?.activo ?? true} />
      </div>
      <p className="text-xs text-suave sm:col-span-2">
        Las plazas solo cuentan en las clases. Los días y las horas de cada clase se ponen en Horario. Con señal o pago completo, el cliente paga con
        tarjeta (Stripe) al reservar; el plazo para cancelar y que se le devuelva está en Datos y web.
      </p>
      <div className="sm:col-span-2">
        <BotonGuardar>{servicio ? "Guardar cambios" : "Añadir servicio"}</BotonGuardar>
      </div>
    </form>
  );
}
