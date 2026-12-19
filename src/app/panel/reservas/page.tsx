import type { Metadata } from "next";
import Link from "next/link";
import { AvisoResultado, BotonCancelar, LineaPago } from "@/components/reservas";
import { Tarjeta, Titulo } from "@/components/ui";
import { exigirUsuario } from "@/lib/auth";
import { misReservas } from "@/lib/datos";
import { mayuscula } from "@/lib/formato";
import type { MiReserva } from "@/lib/tipos";

export const metadata: Metadata = { title: "Mis reservas" };

export default async function PaginaMisReservas({ searchParams }: PageProps<"/panel/reservas">) {
  const [usuario, busqueda] = await Promise.all([exigirUsuario(), searchParams]);
  const reservas = await misReservas(usuario.id);
  const ahora = new Date().toISOString();
  const proximas = reservas.filter((r) => r.estado === "confirmada" && r.empieza > ahora);
  const resto = reservas.filter((r) => !proximas.includes(r)).reverse();

  return (
    <>
      <Titulo sub="Tus citas y clases en todos los negocios.">Mis reservas</Titulo>
      <AvisoResultado busqueda={busqueda} />

      <section aria-labelledby="proximas">
        <h2 id="proximas" className="mb-3 font-titulo text-xl font-bold">
          Próximas
        </h2>
        {proximas.length ? (
          <ul className="space-y-3">
            {proximas.map((r) => (
              <li key={r.id}>
                <Tarjeta className="flex flex-wrap items-center justify-between gap-4">
                  <Detalle reserva={r} />
                  <BotonCancelar reserva={r.id} volver="/panel/reservas" />
                </Tarjeta>
              </li>
            ))}
          </ul>
        ) : (
          <Tarjeta>
            <p className="text-suave">
              No tienes reservas pendientes.{" "}
              <Link href="/#negocios" className="font-semibold text-marca hover:underline">
                Busca un negocio
              </Link>{" "}
              para reservar.
            </p>
          </Tarjeta>
        )}
      </section>

      {resto.length ? (
        <section aria-labelledby="anteriores" className="mt-10">
          <h2 id="anteriores" className="mb-3 font-titulo text-xl font-bold">
            Anteriores y canceladas
          </h2>
          <ul className="divide-y divide-borde rounded-2xl border border-borde">
            {resto.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-4 p-4 text-suave">
                <Detalle reserva={r} />
                {r.estado === "cancelada" ? <span className="text-sm">Cancelada</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

function Detalle({ reserva }: { reserva: MiReserva }) {
  const zona = reserva.negocio?.zona_horaria ?? "Europe/Madrid";
  const cuando = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: zona }).format(
    new Date(reserva.empieza),
  );
  // Hasta cuándo se puede cancelar con devolución (solo si está pagada y aún no ha pasado).
  const horas = reserva.negocio?.horas_cancelacion ?? 24;
  const limite = new Date(new Date(reserva.empieza).getTime() - horas * 3600 * 1000);
  const limiteDevolucion =
    reserva.estado === "confirmada" && reserva.pago?.estado === "pagado" && limite > new Date()
      ? new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: zona }).format(limite)
      : null;
  return (
    <div>
      <p className="font-semibold text-texto">
        {reserva.servicio?.nombre}
        {reserva.recurso ? <span className="font-normal text-suave"> con {reserva.recurso.nombre}</span> : null}
        {reserva.puesto ? <span className="font-normal text-suave"> · {reserva.puesto.nombre}</span> : null}
      </p>
      <p className="text-sm">
        <span>{mayuscula(cuando)}</span>
        {reserva.negocio ? (
          <>
            {" · "}
            <Link href={`/n/${reserva.negocio.slug}`} className="hover:underline">
              {reserva.negocio.nombre}
            </Link>
          </>
        ) : null}
      </p>
      <LineaPago pago={reserva.pago} cancelada={reserva.estado === "cancelada"} pendienteHasta={reserva.pago_pendiente_hasta} limiteDevolucion={limiteDevolucion} />
    </div>
  );
}
