import type { Metadata } from "next";
import Link from "next/link";
import { responderInvitacion } from "@/app/acciones/negocios";
import { FormularioNuevoNegocio } from "@/components/formularios-negocio";
import { ESTILO_BOTON, EtiquetaRol, Tarjeta, Titulo } from "@/components/ui";
import { exigirUsuario, misNegocios } from "@/lib/auth";
import { misInvitaciones } from "@/lib/panel";
import { NOMBRE_SECTOR } from "@/lib/tipos";

export const metadata: Metadata = { title: "Mis negocios" };

const AVISO_INVITACION: Record<string, string> = {
  aceptada: "Invitación aceptada. Ya tienes acceso al panel de ese negocio.",
  rechazada: "Invitación rechazada.",
  fallo: "Esa invitación ya no existe o no es para tu cuenta.",
};

export default async function Panel({ searchParams }: PageProps<"/panel">) {
  const usuario = await exigirUsuario();
  const [negocios, invitaciones, busqueda] = await Promise.all([misNegocios(), usuario.demo ? [] : misInvitaciones(), searchParams]);
  const aviso = typeof busqueda.invitacion === "string" ? AVISO_INVITACION[busqueda.invitacion] : undefined;
  const gestiona = negocios.filter((n) => n.rol !== "cliente");
  const cliente = negocios.filter((n) => n.rol === "cliente");

  return (
    <>
      <Titulo sub={`Hola, ${usuario.nombre || usuario.email}.`}>Mis negocios</Titulo>
      {aviso ? (
        <p role="status" className="mb-6 rounded-lg border border-borde bg-panel px-4 py-3 text-sm">
          {aviso}
        </p>
      ) : null}
      {invitaciones.length ? (
        <section aria-labelledby="invitaciones" className="mb-8">
          <h2 id="invitaciones" className="mb-3 font-titulo text-xl font-bold">
            Invitaciones
          </h2>
          <ul className="space-y-3">
            {invitaciones.map((i) => (
              <li key={i.id}>
                <Tarjeta className="flex flex-wrap items-center justify-between gap-3">
                  <p>
                    <span className="font-semibold">{i.negocio}</span> te invita a su equipo. Verás su agenda y podrás cancelar reservas.
                  </p>
                  <form action={responderInvitacion} className="flex gap-2">
                    <input type="hidden" name="id" value={i.id} />
                    <button type="submit" name="respuesta" value="aceptar" className={ESTILO_BOTON.principal}>
                      Aceptar
                    </button>
                    <button type="submit" name="respuesta" value="rechazar" className="rounded-lg border border-borde px-4 py-2 text-sm font-medium hover:border-mal hover:text-mal">
                      Rechazar
                    </button>
                  </form>
                </Tarjeta>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="gestiono" className="space-y-4">
          <h2 id="gestiono" className="font-titulo text-xl font-bold">
            Negocios que gestiono
          </h2>
          {gestiona.length ? (
            <ul className="space-y-3">
              {gestiona.map((n) => (
                <li key={n.id}>
                  <Link
                    href={`/panel/${n.slug}`}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-borde bg-panel p-5 transition hover:border-marca"
                  >
                    <div>
                      <p className="font-titulo text-lg font-bold">{n.nombre}</p>
                      <p className="text-sm text-suave">
                        {NOMBRE_SECTOR[n.sector]} · {n.publicado ? "Web publicada" : "Sin publicar"}
                      </p>
                    </div>
                    <EtiquetaRol rol={n.rol} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Tarjeta>
              <p className="text-suave">Aún no gestionas ningún negocio. Crea el primero con el formulario.</p>
            </Tarjeta>
          )}

          {cliente.length ? (
            <>
              <h2 className="pt-4 font-titulo text-xl font-bold">Donde soy cliente</h2>
              <ul className="space-y-2">
                {cliente.map((n) => (
                  <li key={n.id}>
                    <Link href={`/n/${n.slug}`} className="text-marca hover:underline">
                      {n.nombre}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        {usuario.demo ? null : (
          <section aria-labelledby="nuevo">
            <Tarjeta>
              <h2 id="nuevo" className="mb-4 font-titulo text-xl font-bold">
                Crear un negocio
              </h2>
              <FormularioNuevoNegocio />
            </Tarjeta>
          </section>
        )}
      </div>
    </>
  );
}
