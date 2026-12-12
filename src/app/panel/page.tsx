import type { Metadata } from "next";
import Link from "next/link";
import { FormularioNuevoNegocio } from "@/components/formularios-negocio";
import { EtiquetaRol, Tarjeta, Titulo } from "@/components/ui";
import { exigirUsuario, misNegocios } from "@/lib/auth";
import { NOMBRE_SECTOR } from "@/lib/tipos";

export const metadata: Metadata = { title: "Mis negocios" };

export default async function Panel() {
  const usuario = await exigirUsuario();
  const negocios = await misNegocios();
  const gestiona = negocios.filter((n) => n.rol !== "cliente");
  const cliente = negocios.filter((n) => n.rol === "cliente");

  return (
    <>
      <Titulo sub={`Hola, ${usuario.nombre || usuario.email}.`}>Mis negocios</Titulo>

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
