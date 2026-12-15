import type { Metadata } from "next";
import Link from "next/link";
import { PestanasNegocio } from "@/components/panel";
import { ESTILO_BOTON, Tarjeta, Titulo } from "@/components/ui";
import { EQUIPO, exigirPapel } from "@/lib/auth";
import { euros, mayuscula } from "@/lib/formato";
import { clientesDelNegocio } from "@/lib/panel";

export const metadata: Metadata = { title: "Clientes" };

const FECHA = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });
const FECHA_HORA = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Madrid",
});

/** Quita acentos y pasa a minúsculas para buscar «maria» y encontrar «María». */
function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Clientes del negocio: quién ha reservado alguna vez, cuántas veces ha venido
 * y cuándo vuelve. Lo ve todo el equipo; lo facturado, solo el dueño.
 */
export default async function Clientes({ params, searchParams }: PageProps<"/panel/[slug]/clientes">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, EQUIPO);
  const esDuenio = negocio.rol === "duenio";
  const todos = await clientesDelNegocio(negocio.id);

  const q = typeof busqueda.q === "string" ? busqueda.q.trim().slice(0, 80) : "";
  const filtro = normalizar(q);
  const clientes = filtro
    ? todos.filter((c) => [c.nombre, c.email, c.telefono].some((campo) => normalizar(campo).includes(filtro)))
    : todos;
  const conCita = todos.filter((c) => c.proximas > 0).length;

  return (
    <>
      <Titulo sub="Quién reserva contigo, cuántas veces ha venido y cuándo vuelve.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="clientes" esDuenio={esDuenio} />

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <p className="text-suave">
          <strong className="text-texto">{todos.length}</strong> {todos.length === 1 ? "cliente" : "clientes"} ·{" "}
          <strong className="text-texto">{conCita}</strong> con cita pendiente
        </p>
        <form role="search" className="flex gap-2" action={`/panel/${slug}/clientes`}>
          <label htmlFor="buscar-cliente" className="sr-only">
            Buscar cliente
          </label>
          <input
            id="buscar-cliente"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={80}
            placeholder="Nombre, email o teléfono"
            className="w-56 rounded-lg border border-borde bg-fondo px-3 py-2 text-sm focus:border-marca focus:outline-none"
          />
          <button type="submit" className={ESTILO_BOTON.secundario}>
            Buscar
          </button>
        </form>
      </div>

      {clientes.length ? (
        <Tarjeta className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Clientes de {negocio.nombre}</caption>
            <thead className="border-b border-borde text-xs text-suave">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  Cliente
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  Visitas
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Última visita
                </th>
                <th scope="col" className="px-3 py-3 font-medium">
                  Próxima cita
                </th>
                {esDuenio ? (
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Facturado
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-borde">
              {clientes.map((c) => (
                <tr key={c.usuario_id}>
                  <th scope="row" className="px-5 py-3 font-normal">
                    <span className="block font-semibold">{c.nombre || c.email}</span>
                    <span className="block text-suave">
                      <a href={`mailto:${c.email}`} className="hover:text-marca">
                        {c.email}
                      </a>
                      {c.telefono ? (
                        <>
                          {" · "}
                          <a href={`tel:${c.telefono.replace(/[^0-9+]/g, "")}`} className="hover:text-marca">
                            {c.telefono}
                          </a>
                        </>
                      ) : null}
                    </span>
                    <span className="block text-xs text-suave">Cliente desde {FECHA.format(new Date(c.cliente_desde))}</span>
                  </th>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {c.visitas}
                    {c.canceladas ? <span className="block text-xs text-suave">{c.canceladas} {c.canceladas === 1 ? "cancelada" : "canceladas"}</span> : null}
                  </td>
                  <td className="px-3 py-3 text-suave">{c.ultima_visita ? FECHA.format(new Date(c.ultima_visita)) : "Todavía no"}</td>
                  <td className="px-3 py-3">
                    {c.proxima_cita ? <span>{mayuscula(FECHA_HORA.format(new Date(c.proxima_cita)))}</span> : <span className="text-suave">Ninguna</span>}
                    {c.proximas > 1 ? <span className="block text-xs text-suave">y {c.proximas - 1} más</span> : null}
                  </td>
                  {esDuenio ? <td className="px-5 py-3 text-right tabular-nums">{euros(c.facturado)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </Tarjeta>
      ) : (
        <Tarjeta>
          <p className="text-suave">
            {q ? (
              <>
                Nadie coincide con «{q}».{" "}
                <Link href={`/panel/${slug}/clientes`} className="font-semibold text-marca hover:underline">
                  Ver todos
                </Link>
              </>
            ) : (
              "Aún no tienes clientes. Cada persona que reserva en tu web aparece aquí."
            )}
          </p>
        </Tarjeta>
      )}
      {esDuenio && clientes.length ? (
        <p className="mt-3 text-xs text-suave">Lo facturado suma el precio actual de los servicios de las visitas ya pasadas. Es una estimación.</p>
      ) : null}
    </>
  );
}
