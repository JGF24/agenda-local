import type { Metadata } from "next";
import Link from "next/link";
import { PestanasNegocio } from "@/components/panel";
import { AvisoResultado, BotonCancelar } from "@/components/reservas";
import { ESTILO_BOTON, Tarjeta, Titulo } from "@/components/ui";
import { EQUIPO, exigirPapel } from "@/lib/auth";
import { agendaNegocio } from "@/lib/datos";
import { agrupar, centimos, fechaEn, mayuscula, sumarDias } from "@/lib/formato";
import type { ReservaAgenda } from "@/lib/tipos";

export const metadata: Metadata = { title: "Agenda" };

/** Agenda del día para el equipo de un negocio: /panel/<slug>/agenda?dia=AAAA-MM-DD */
export default async function Agenda({ params, searchParams }: PageProps<"/panel/[slug]/agenda">) {
  const [{ slug }, busqueda] = await Promise.all([params, searchParams]);
  const { negocio } = await exigirPapel(slug, EQUIPO);

  // La zona horaria del negocio está en su ficha; para el panel basta con la de España.
  const zona = "Europe/Madrid";
  const hoy = fechaEn(zona);
  const dia = typeof busqueda.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(busqueda.dia) ? busqueda.dia : hoy;

  // Del día pedido a las 00:00 en Madrid hasta el día siguiente (con margen por el cambio de hora).
  const desde = new Date(`${sumarDias(dia, -1)}T22:00:00Z`).toISOString();
  const hasta = new Date(`${sumarDias(dia, 1)}T02:00:00Z`).toISOString();
  const reservas = (await agendaNegocio(negocio.id, desde, hasta)).filter((r) => fechaEn(zona, new Date(r.empieza)) === dia);
  const confirmadas = reservas.filter((r) => r.estado === "confirmada");
  const canceladas = reservas.length - confirmadas.length;

  const formatoDia = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const formatoHora = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona });
  const volver = `/panel/${slug}/agenda?dia=${dia}`;
  const ahora = new Date().toISOString();

  // Las plazas de una misma clase se agrupan; las citas van cada una en su fila.
  const filas = agrupar(confirmadas, (r) => (r.sesion_id ? `s${r.sesion_id}` : `r${r.id}`));

  return (
    <>
      <Titulo sub={<span>{mayuscula(formatoDia.format(new Date(`${dia}T12:00:00Z`)))}</span>}>Agenda de {negocio.nombre}</Titulo>
      <PestanasNegocio slug={slug} actual="agenda" esDuenio={negocio.rol === "duenio"} />
      <AvisoResultado busqueda={busqueda} />

      <nav aria-label="Cambiar de día" className="mb-6 flex flex-wrap gap-2">
        <Link href={`/panel/${slug}/agenda?dia=${sumarDias(dia, -1)}`} className={ESTILO_BOTON.secundario}>
          ← Día anterior
        </Link>
        {dia !== hoy ? (
          <Link href={`/panel/${slug}/agenda`} className={ESTILO_BOTON.secundario}>
            Hoy
          </Link>
        ) : null}
        <Link href={`/panel/${slug}/agenda?dia=${sumarDias(dia, 1)}`} className={ESTILO_BOTON.secundario}>
          Día siguiente →
        </Link>
      </nav>

      {filas.length ? (
        <ul className="space-y-3">
          {filas.map(({ clave, items }) => (
            <li key={clave}>
              <Tarjeta className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex gap-4">
                  <p className="w-14 shrink-0 font-titulo text-xl font-bold">{formatoHora.format(new Date(items[0].empieza))}</p>
                  <div>
                    <p className="font-semibold">
                      {items[0].servicio?.nombre}
                      {items[0].recurso ? <span className="font-normal text-suave"> · {items[0].recurso.nombre}</span> : null}
                      {items[0].puesto ? <span className="font-normal text-suave"> · {items[0].puesto.nombre}</span> : null}
                    </p>
                    {items[0].sesion_id ? (
                      <p className="text-sm text-suave">
                        {items.length} {items.length === 1 ? "persona apuntada" : "personas apuntadas"}: {items.map((r) => nombreCliente(r)).join(", ")}
                      </p>
                    ) : (
                      <Cliente reserva={items[0]} />
                    )}
                  </div>
                </div>
                {!items[0].sesion_id && items[0].empieza > ahora ? <BotonCancelar reserva={items[0].id} volver={volver} /> : null}
              </Tarjeta>
            </li>
          ))}
        </ul>
      ) : (
        <Tarjeta>
          <p className="text-suave">No hay reservas este día.</p>
        </Tarjeta>
      )}
      {canceladas ? <p className="mt-4 text-sm text-suave">{canceladas === 1 ? "1 reserva cancelada" : `${canceladas} reservas canceladas`} este día.</p> : null}

      <div className="mt-8">
        <Link href={`/panel/${slug}`} className={ESTILO_BOTON.secundario}>
          Volver al resumen
        </Link>
      </div>
    </>
  );
}

function nombreCliente(r: ReservaAgenda) {
  return r.cliente?.nombre || r.cliente?.email || "Cliente";
}

function Cliente({ reserva }: { reserva: ReservaAgenda }) {
  return (
    <p className="text-sm text-suave">
      {nombreCliente(reserva)}
      {reserva.cliente?.telefono ? ` · ${reserva.cliente.telefono}` : ""}
      {reserva.origen !== "web" ? ` · por ${reserva.origen}` : ""}
      {reserva.pago?.estado === "pendiente" ? <span className="text-aviso"> · Pendiente de pago</span> : null}
      {reserva.pago?.estado === "pagado" ? (
        <span className="text-bien">
          {" "}
          · Pagado {centimos(reserva.pago.importe_centimos)}
          {reserva.pago.concepto === "senal" ? " de señal" : ""}
        </span>
      ) : null}
    </p>
  );
}
