import type { Metadata } from "next";
import { anadirClase, anadirTramo, borrarClase, borrarTramo } from "@/app/acciones/panel";
import { AvisoPanel, AvisoSoloLectura, BotonGuardar, BotonQuitar, CampoPanel, Ocultos, PestanasNegocio, SelectorPanel } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { horaCorta } from "@/lib/formato";
import { horarioDelNegocio, recursosDelNegocio, serviciosDelNegocio } from "@/lib/panel";
import { DIAS_SEMANA } from "@/lib/tipos";

export const metadata: Metadata = { title: "Horario" };

/**
 * Horario del negocio: los tramos en los que abre (de ahí salen los huecos de
 * las citas) y, si tiene clases, a qué hora es cada una cada semana.
 */
export default async function Horario({ params, searchParams }: PageProps<"/panel/[slug]/horario">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, SOLO_DUENIO);
  const [{ tramos, clases }, servicios, recursos] = await Promise.all([
    horarioDelNegocio(negocio.id),
    serviciosDelNegocio(negocio.id),
    recursosDelNegocio(negocio.id),
  ]);
  const tiposClase = servicios.filter((s) => s.tipo === "clase");
  const nombreServicio = new Map(servicios.map((s) => [s.id, s]));
  const nombreRecurso = new Map(recursos.map((r) => [r.id, r.nombre]));
  const profesionales = recursos.filter((r) => r.tipo === "profesional" && r.activo);

  return (
    <>
      <Titulo sub="Cuándo abres y, si das clases, a qué hora es cada una.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="horario" esDuenio />
      {negocio.demo ? <AvisoSoloLectura /> : null}
      <AvisoPanel busqueda={busqueda} />

      <Tarjeta>
        <h2 className="font-titulo text-xl font-bold">Horario de apertura</h2>
        <p className="mt-1 text-sm text-suave">Puedes poner varios tramos el mismo día (jornada partida). Un día sin tramos está cerrado.</p>
        <ul className="mt-5 divide-y divide-borde">
          {DIAS_SEMANA.map((nombre, i) => {
            const delDia = tramos.filter((t) => t.dia_semana === i + 1);
            return (
              <li key={nombre} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span className="w-24 font-medium">{nombre}</span>
                {delDia.length ? (
                  delDia.map((t) => (
                    <div key={t.id} className="inline-flex items-center gap-2 rounded-lg bg-panel-2 py-1 pr-1 pl-3 text-sm">
                      {horaCorta(t.abre)} a {horaCorta(t.cierra)}
                      <BotonQuitar
                        accion={borrarTramo}
                        slug={slug}
                        id={t.id}
                        etiqueta={`Quitar el tramo del ${nombre.toLowerCase()} de ${horaCorta(t.abre)} a ${horaCorta(t.cierra)}`}
                      >
                        ×
                      </BotonQuitar>
                    </div>
                  ))
                ) : (
                  <span className="text-sm text-suave">Cerrado</span>
                )}
              </li>
            );
          })}
        </ul>

        <form action={anadirTramo} className="mt-5 grid items-end gap-4 border-t border-borde pt-5 sm:grid-cols-4">
          <Ocultos slug={slug} />
          <SelectorDia prefijo="tramo" />
          <CampoPanel etiqueta="Abre" name="abre" prefijo="tramo" type="time" required defaultValue="09:00" />
          <CampoPanel etiqueta="Cierra" name="cierra" prefijo="tramo" type="time" required defaultValue="14:00" />
          <BotonGuardar>Añadir tramo</BotonGuardar>
        </form>
      </Tarjeta>

      <Tarjeta className="mt-6">
        <h2 className="font-titulo text-xl font-bold">Clases de cada semana</h2>
        {tiposClase.length ? (
          <>
            <p className="mt-1 text-sm text-suave">
              Cada clase de aquí se repite todas las semanas. La web enseña las de los próximos 14 días y cada noche se crean las siguientes.
            </p>
            <ul className="mt-5 divide-y divide-borde">
              {DIAS_SEMANA.map((nombre, i) => {
                const delDia = clases.filter((c) => c.dia_semana === i + 1);
                if (!delDia.length) return null;
                return (
                  <li key={nombre} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <span className="w-24 font-medium">{nombre}</span>
                    {delDia.map((c) => {
                      const servicio = nombreServicio.get(c.servicio_id);
                      const texto = `${horaCorta(c.hora)} ${servicio?.nombre ?? "Clase"}${c.recurso_id ? ` con ${nombreRecurso.get(c.recurso_id) ?? ""}` : ""}`;
                      return (
                        <div
                          key={c.id}
                          className={`inline-flex items-center gap-2 rounded-lg bg-panel-2 py-1 pr-1 pl-3 text-sm ${servicio?.activo ? "" : "line-through opacity-60"}`}
                        >
                          {texto}
                          <BotonQuitar accion={borrarClase} slug={slug} id={c.id} etiqueta={`Quitar ${texto} del ${nombre.toLowerCase()}`}>
                            ×
                          </BotonQuitar>
                        </div>
                      );
                    })}
                  </li>
                );
              })}
            </ul>

            <form action={anadirClase} className="mt-5 grid items-end gap-4 border-t border-borde pt-5 sm:grid-cols-5">
              <Ocultos slug={slug} />
              <SelectorPanel etiqueta="Clase" name="servicio" prefijo="clase" required>
                {tiposClase.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </SelectorPanel>
              <SelectorDia prefijo="clase" />
              <CampoPanel etiqueta="Hora" name="hora" prefijo="clase" type="time" required defaultValue="18:00" />
              <SelectorPanel etiqueta="La da" name="recurso" prefijo="clase" defaultValue="">
                <option value="">Sin indicar</option>
                {profesionales.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre}
                  </option>
                ))}
              </SelectorPanel>
              <BotonGuardar>Añadir clase</BotonGuardar>
            </form>
            <p className="mt-3 text-xs text-suave">
              Al quitar una clase se borran sus próximas sesiones vacías. Las que ya tienen reservas se quedan, y esas reservas las puedes cancelar desde la agenda.
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-suave">
            Para dar clases con plazas, crea un servicio de tipo «Clase con plazas» en Servicios y vuelve aquí a ponerle días y horas.
          </p>
        )}
      </Tarjeta>
    </>
  );
}

function SelectorDia({ prefijo }: { prefijo: string }) {
  return (
    <SelectorPanel etiqueta="Día" name="dia_semana" prefijo={prefijo} defaultValue="1">
      {DIAS_SEMANA.map((nombre, i) => (
        <option key={nombre} value={i + 1}>
          {nombre}
        </option>
      ))}
    </SelectorPanel>
  );
}
