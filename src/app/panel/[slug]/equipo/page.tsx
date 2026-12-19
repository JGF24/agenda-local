import type { Metadata } from "next";
import { anadirEmpleado, asignarServicios, borrarRecurso, guardarRecurso, quitarMiembro, retirarInvitacion } from "@/app/acciones/panel";
import { AvisoPanel, AvisoSoloLectura, BotonGuardar, BotonQuitar, CampoPanel, CasillaPanel, Ocultos, PestanasNegocio, SelectorPanel } from "@/components/panel";
import { EtiquetaRol, Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { equipoDelNegocio, invitacionesDelNegocio, recursosDelNegocio, serviciosDelNegocio } from "@/lib/panel";
import { NOMBRE_TIPO_RECURSO, type RecursoPanel, type ServicioPanel, type TipoRecurso } from "@/lib/tipos";

export const metadata: Metadata = { title: "Equipo" };

/**
 * Equipo del negocio, en dos partes:
 *   · quién atiende (profesionales, salas, elevadores) y qué servicios hace cada uno,
 *   · quién entra en el panel (personas con cuenta en Agenda Local).
 */
export default async function Equipo({ params, searchParams }: PageProps<"/panel/[slug]/equipo">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio, usuario } = await exigirPapel(slug, SOLO_DUENIO);
  const [recursos, servicios, personas, invitaciones] = await Promise.all([
    recursosDelNegocio(negocio.id),
    serviciosDelNegocio(negocio.id),
    equipoDelNegocio(negocio.id),
    invitacionesDelNegocio(negocio.id),
  ]);
  const citas = servicios.filter((s) => s.tipo === "cita");

  return (
    <>
      <Titulo sub="Quién atiende, qué hace cada uno y quién entra en el panel.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="equipo" esDuenio />
      {negocio.demo ? <AvisoSoloLectura /> : null}
      <AvisoPanel busqueda={busqueda} />

      <section>
        <h2 className="mb-1 font-titulo text-xl font-bold">Profesionales y recursos</h2>
        <p className="mb-4 text-sm text-suave">
          Las citas se reservan con un profesional. Si un servicio no tiene a nadie marcado, lo puede hacer cualquier profesional. Si tienes elevadores, cada cita ocupa además uno libre: el que marques en el servicio o, si no marcas ninguno, cualquiera.
        </p>
        {recursos.length ? (
          <ul className="space-y-3">
            {recursos.map((r) => (
              <li key={r.id}>
                <FichaRecurso slug={slug} recurso={r} citas={citas} />
              </li>
            ))}
          </ul>
        ) : (
          <Tarjeta>
            <p className="text-suave">Aún no hay nadie. Añade a tu primer profesional aquí abajo.</p>
          </Tarjeta>
        )}
        <Tarjeta className="mt-4">
          <h3 className="mb-4 font-semibold">Añadir profesional o recurso</h3>
          <FormularioRecurso slug={slug} />
        </Tarjeta>
      </section>

      <section className="mt-10">
        <h2 className="mb-1 font-titulo text-xl font-bold">Acceso al panel</h2>
        <p className="mb-4 text-sm text-suave">Las personas de tu equipo ven la agenda y pueden cancelar reservas. No cambian el catálogo ni el horario.</p>
        <Tarjeta>
          <ul className="divide-y divide-borde">
            {personas
              .filter((p) => p.activo)
              .map((p) => (
                <li key={p.usuario_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span>
                    <span className="font-medium">{p.perfil?.nombre || p.perfil?.email || "Sin nombre"}</span>{" "}
                    <EtiquetaRol rol={p.rol} />
                    <span className="block text-sm text-suave">{p.perfil?.email}</span>
                  </span>
                  {p.rol === "empleado" && p.usuario_id !== usuario.id ? (
                    <BotonQuitar
                      accion={quitarMiembro}
                      slug={slug}
                      extra={{ usuario: p.usuario_id }}
                      etiqueta={`Quitar el acceso de ${p.perfil?.nombre || p.perfil?.email}`}
                    >
                      Quitar acceso
                    </BotonQuitar>
                  ) : null}
                </li>
              ))}
            {invitaciones.map((i) => (
              <li key={`i${i.id}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span>
                  <span className="font-medium">{i.email}</span>{" "}
                  <span className="rounded-full bg-panel-2 px-2 py-0.5 text-xs text-suave">Invitación pendiente</span>
                </span>
                <BotonQuitar accion={retirarInvitacion} slug={slug} id={i.id} etiqueta={`Retirar la invitación a ${i.email}`}>
                  Retirar
                </BotonQuitar>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-sm text-suave">
            Invita a alguien con el email de su cuenta en Agenda Local. Verá la invitación al entrar en su panel y tendrá acceso cuando la acepte.
          </p>
          <form action={anadirEmpleado} className="mt-3 flex flex-wrap items-end gap-3 border-t border-borde pt-4">
            <Ocultos slug={slug} />
            <CampoPanel
              etiqueta="Email de su cuenta en Agenda Local"
              name="email"
              prefijo="persona"
              type="email"
              required
              maxLength={120}
              autoComplete="off"
              className="min-w-64 flex-1"
            />
            <BotonGuardar>Invitar</BotonGuardar>
          </form>
        </Tarjeta>
      </section>
    </>
  );
}

function FichaRecurso({ slug, recurso: r, citas }: { slug: string; recurso: RecursoPanel; citas: ServicioPanel[] }) {
  const resumen = [NOMBRE_TIPO_RECURSO[r.tipo], r.descripcion, r.tipo === "profesional" && r.servicios.length ? `${r.servicios.length} ${r.servicios.length === 1 ? "servicio" : "servicios"}` : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tarjeta className={r.activo ? "" : "opacity-70"}>
      <details>
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
          <span>
            <span className="font-semibold">{r.nombre}</span>
            {r.activo ? null : <span className="ml-2 rounded-full bg-panel-2 px-2 py-0.5 text-xs text-suave">Desactivado</span>}
            <span className="block text-sm text-suave">{resumen}</span>
          </span>
          <span className="text-sm font-medium text-marca">Editar</span>
        </summary>
        <div className="mt-5 space-y-6 border-t border-borde pt-5">
          <FormularioRecurso slug={slug} recurso={r} />
          {r.tipo === "profesional" && citas.length ? (
            <form action={asignarServicios} className="border-t border-borde pt-5">
              <Ocultos slug={slug} />
              <input type="hidden" name="recurso" value={r.id} />
              <fieldset>
                <legend className="mb-3 text-sm font-medium">Servicios que hace</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {citas.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" name="servicios" value={s.id} defaultChecked={r.servicios.includes(s.id)} className="h-4 w-4 accent-marca" />
                      {s.nombre}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="mt-4">
                <BotonGuardar>Guardar servicios</BotonGuardar>
              </div>
            </form>
          ) : null}
          <div className="flex justify-end">
            <BotonQuitar accion={borrarRecurso} slug={slug} id={r.id} etiqueta={`Borrar ${r.nombre}`}>
              Borrar
            </BotonQuitar>
          </div>
        </div>
      </details>
    </Tarjeta>
  );
}

const TIPOS: TipoRecurso[] = ["profesional", "sala", "elevador"];

function FormularioRecurso({ slug, recurso }: { slug: string; recurso?: RecursoPanel }) {
  const prefijo = recurso ? `r${recurso.id}` : "nuevo";
  return (
    <form action={guardarRecurso} className="grid gap-4 sm:grid-cols-2">
      <Ocultos slug={slug} id={recurso?.id ?? ""} />
      <CampoPanel etiqueta="Nombre" name="nombre" prefijo={prefijo} required maxLength={80} defaultValue={recurso?.nombre} />
      <SelectorPanel etiqueta="Tipo" name="tipo" prefijo={prefijo} defaultValue={recurso?.tipo ?? "profesional"}>
        {TIPOS.map((t) => (
          <option key={t} value={t}>
            {NOMBRE_TIPO_RECURSO[t]}
          </option>
        ))}
      </SelectorPanel>
      <CampoPanel
        etiqueta="Lo que se enseña debajo del nombre"
        name="descripcion"
        prefijo={prefijo}
        maxLength={160}
        placeholder="Color y balayage, Diagnosis..."
        defaultValue={recurso?.descripcion}
      />
      <CampoPanel
        etiqueta="Capacidad (personas a la vez)"
        name="capacidad"
        prefijo={prefijo}
        type="number"
        min={1}
        max={100}
        defaultValue={recurso?.capacidad ?? 1}
      />
      <div className="flex items-end pb-2">
        <CasillaPanel etiqueta="Activo (sale en la web y recibe citas)" name="activo" prefijo={prefijo} defaultChecked={recurso?.activo ?? true} />
      </div>
      <div className="sm:col-span-2">
        <BotonGuardar>{recurso ? "Guardar cambios" : "Añadir"}</BotonGuardar>
      </div>
    </form>
  );
}
