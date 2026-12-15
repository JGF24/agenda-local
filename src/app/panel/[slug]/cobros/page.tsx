import type { Metadata } from "next";
import { reintentarDevolucion } from "@/app/acciones/panel";
import { AvisoPanel, Ocultos, PestanasNegocio } from "@/components/panel";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirPapel, SOLO_DUENIO } from "@/lib/auth";
import { centimos, mayuscula } from "@/lib/formato";
import { pagosConfigurados } from "@/lib/pagos";
import { cobrosDelNegocio } from "@/lib/panel";
import type { CobroNegocio, EstadoPago } from "@/lib/tipos";

export const metadata: Metadata = { title: "Cobros" };

const FECHA = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

const ESTADO: Record<EstadoPago, { texto: string; clase: string }> = {
  pendiente: { texto: "Esperando el pago", clase: "text-aviso" },
  pagado: { texto: "Cobrado", clase: "text-bien" },
  por_devolver: { texto: "Devolución pendiente", clase: "text-mal" },
  devuelto: { texto: "Devuelto", clase: "text-suave" },
};

/**
 * Cobros con tarjeta del negocio (señales y pagos completos hechos al
 * reservar). Solo el dueño. Los importes salen de la base de datos, que solo
 * los marca como cobrados cuando Stripe lo confirma.
 */
export default async function Cobros({ params, searchParams }: PageProps<"/panel/[slug]/cobros">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, SOLO_DUENIO);
  const cobros = await cobrosDelNegocio(negocio.id);

  const hace30 = new Date(new Date().getTime() - 30 * 24 * 3600 * 1000).toISOString();
  const recientes = cobros.filter((c) => c.pagado_en && c.pagado_en >= hace30);
  const cobrado = recientes.filter((c) => c.estado === "pagado").reduce((total, c) => total + c.importe_centimos, 0);
  const devuelto = recientes.filter((c) => c.estado === "devuelto").reduce((total, c) => total + c.importe_centimos, 0);
  const porDevolver = cobros.filter((c) => c.estado === "por_devolver");

  return (
    <>
      <Titulo sub="Señales y pagos con tarjeta que tus clientes hacen al reservar.">{negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="cobros" esDuenio />
      <AvisoPanel busqueda={busqueda} />

      {!pagosConfigurados() ? (
        <p role="note" className="mb-6 rounded-lg border border-aviso/40 bg-aviso/10 px-4 py-3 text-sm text-aviso">
          El pago con tarjeta no está activado en esta web: faltan las claves de Stripe. Los servicios que piden pago no se pueden reservar online.
        </p>
      ) : null}

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        <Cifra valor={centimos(cobrado)} texto="cobrado en los últimos 30 días" />
        <Cifra valor={centimos(devuelto)} texto="devuelto en los últimos 30 días" />
        <Cifra valor={String(porDevolver.length)} texto={porDevolver.length === 1 ? "devolución pendiente" : "devoluciones pendientes"} />
      </div>

      {cobros.length ? (
        <Tarjeta className="overflow-x-auto p-0 sm:p-0">
          <table className="w-full min-w-[42rem] text-left text-sm">
            <caption className="sr-only">Últimos cobros</caption>
            <thead className="text-xs text-suave">
              <tr className="border-b border-borde">
                <th scope="col" className="px-4 py-3 font-medium">Fecha</th>
                <th scope="col" className="px-4 py-3 font-medium">Cliente</th>
                <th scope="col" className="px-4 py-3 font-medium">Reserva</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Importe</th>
                <th scope="col" className="px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {cobros.map((c) => (
                <Fila key={c.id} cobro={c} slug={slug} />
              ))}
            </tbody>
          </table>
        </Tarjeta>
      ) : (
        <Tarjeta>
          <p className="text-suave">
            Todavía no hay cobros. En Servicios puedes pedir una señal o el pago completo al reservar; los clientes pagan con tarjeta y aquí ves cada
            cobro y cada devolución.
          </p>
        </Tarjeta>
      )}
    </>
  );
}

function Cifra({ valor, texto }: { valor: string; texto: string }) {
  return (
    <Tarjeta>
      <p className="font-titulo text-3xl font-bold tabular-nums">{valor}</p>
      <p className="text-sm text-suave">{texto}</p>
    </Tarjeta>
  );
}

function Fila({ cobro: c, slug }: { cobro: CobroNegocio; slug: string }) {
  const estado = ESTADO[c.estado];
  return (
    <tr className="border-b border-borde last:border-0">
      <td className="px-4 py-3 whitespace-nowrap text-suave">{FECHA.format(new Date(c.pagado_en ?? c.creado))}</td>
      <td className="px-4 py-3">
        <span className="block">{c.cliente?.nombre || "Cliente"}</span>
        <span className="block text-xs text-suave">{c.cliente?.email}</span>
      </td>
      <td className="px-4 py-3">
        <span className="block">{c.reserva?.servicio?.nombre ?? "—"}</span>
        <span className="block text-xs text-suave">
          {c.reserva ? mayuscula(FECHA.format(new Date(c.reserva.empieza))) : ""}
          {c.reserva?.estado === "cancelada" ? " · cancelada" : ""}
        </span>
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {centimos(c.importe_centimos)}
        <span className="block text-xs text-suave">{c.concepto === "senal" ? "señal" : "pago completo"}</span>
      </td>
      <td className={`px-4 py-3 ${estado.clase}`}>
        {estado.texto}
        {c.estado === "por_devolver" ? (
          <form action={reintentarDevolucion} className="mt-1">
            <Ocultos slug={slug} id={c.id} />
            <button type="submit" className="text-xs font-semibold text-marca hover:underline">
              Reintentar la devolución
            </button>
          </form>
        ) : null}
      </td>
    </tr>
  );
}
