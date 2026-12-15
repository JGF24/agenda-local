import type { Metadata } from "next";
import Link from "next/link";
import { PestanasNegocio } from "@/components/panel";
import { EtiquetaRol, ESTILO_BOTON, Tarjeta, Titulo } from "@/components/ui";
import { EQUIPO, exigirPapel } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { NOMBRE_SECTOR } from "@/lib/tipos";

export const metadata: Metadata = { title: "Resumen del negocio" };

/**
 * Resumen de un negocio para su equipo. De momento enseña lo que hay dado de
 * alta y lleva a cada sección; los clientes y las estadísticas llegan con sus módulos.
 */
export default async function ResumenNegocio({ params }: PageProps<"/panel/[slug]">) {
  const { slug } = await params;
  const { negocio } = await exigirPapel(slug, EQUIPO);
  const supabase = await crearClienteServidor();

  const contar = async (tabla: "servicios" | "recursos" | "miembros" | "horario_apertura", filtro?: [string, string]) => {
    let consulta = supabase.from(tabla).select("*", { count: "exact", head: true }).eq("negocio_id", negocio.id);
    if (filtro) consulta = consulta.eq(filtro[0], filtro[1]);
    const { count } = await consulta;
    return count ?? 0;
  };

  const [servicios, equipo, clientes, tramos] = await Promise.all([
    contar("servicios"),
    contar("recursos"),
    contar("miembros", ["rol", "cliente"]),
    contar("horario_apertura"),
  ]);

  const cifras = [
    { valor: servicios, texto: "servicios en el catálogo" },
    { valor: equipo, texto: "profesionales, salas o elevadores" },
    { valor: clientes, texto: "clientes" },
    { valor: tramos, texto: "tramos de horario" },
  ];

  return (
    <>
      <Titulo
        sub={
          <span className="inline-flex items-center gap-2">
            {NOMBRE_SECTOR[negocio.sector]} · <EtiquetaRol rol={negocio.rol} />
          </span>
        }
      >
        {negocio.nombre}
      </Titulo>
      <PestanasNegocio slug={slug} actual="resumen" esDuenio={negocio.rol === "duenio"} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cifras.map((c) => (
          <Tarjeta key={c.texto}>
            <p className="font-titulo text-3xl font-bold">{c.valor}</p>
            <p className="mt-1 text-sm text-suave">{c.texto}</p>
          </Tarjeta>
        ))}
      </div>

      <Tarjeta className="mt-6">
        <h2 className="font-titulo text-xl font-bold">Su web</h2>
        {negocio.publicado ? (
          <p className="mt-2 text-suave">
            Publicada en{" "}
            <Link href={`/n/${negocio.slug}`} className="font-semibold text-marca hover:underline">
              /n/{negocio.slug}
            </Link>
            .
          </p>
        ) : (
          <p className="mt-2 text-suave">
            Aún no está publicada.{" "}
            {negocio.rol === "duenio" ? (
              <>
                Añade tus{" "}
                <Link href={`/panel/${negocio.slug}/servicios`} className="font-semibold text-marca hover:underline">
                  servicios
                </Link>{" "}
                y tu{" "}
                <Link href={`/panel/${negocio.slug}/horario`} className="font-semibold text-marca hover:underline">
                  horario
                </Link>
                , y publícala desde{" "}
                <Link href={`/panel/${negocio.slug}/datos`} className="font-semibold text-marca hover:underline">
                  Datos y web
                </Link>
                .
              </>
            ) : (
              "La publicará el dueño cuando tenga catálogo y horario."
            )}
          </p>
        )}
      </Tarjeta>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href={`/panel/${negocio.slug}/agenda`} className={ESTILO_BOTON.principal}>
          Ver la agenda de hoy
        </Link>
        <Link href="/panel" className={ESTILO_BOTON.secundario}>
          Volver a mis negocios
        </Link>
      </div>
    </>
  );
}
