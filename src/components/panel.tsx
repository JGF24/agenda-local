import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { ESTILO_BOTON } from "./ui";

/**
 * Piezas de los formularios del panel de gestión. Son formularios HTML normales
 * que mandan a una acción del servidor, así que funcionan sin JavaScript. En
 * una página hay muchos a la vez (uno por servicio, por tramo...), por eso cada
 * campo lleva un `prefijo` para que su id sea único.
 */

const CAJA =
  "w-full rounded-lg border border-borde bg-fondo px-3 py-2 text-sm text-texto placeholder:text-suave/60 focus:border-marca focus:outline-none";

type PropsCampo = ComponentProps<"input"> & { etiqueta: string; name: string; prefijo: string; className?: string };

export function CampoPanel({ etiqueta, name, prefijo, className = "", ...props }: PropsCampo) {
  const id = `${prefijo}-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-suave">
        {etiqueta}
      </label>
      <input id={id} name={name} className={CAJA} {...props} />
    </div>
  );
}

type PropsSelector = ComponentProps<"select"> & { etiqueta: string; name: string; prefijo: string; children: ReactNode; className?: string };

export function SelectorPanel({ etiqueta, name, prefijo, children, className = "", ...props }: PropsSelector) {
  const id = `${prefijo}-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-suave">
        {etiqueta}
      </label>
      <select id={id} name={name} className={CAJA} {...props}>
        {children}
      </select>
    </div>
  );
}

export function CasillaPanel({ etiqueta, name, prefijo, defaultChecked }: { etiqueta: string; name: string; prefijo: string; defaultChecked?: boolean }) {
  const id = `${prefijo}-${name}`;
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <input id={id} name={name} type="checkbox" defaultChecked={defaultChecked} className="h-4 w-4 accent-marca" />
      {etiqueta}
    </label>
  );
}

/** Campos ocultos que lleva cada formulario del panel: el negocio y, si hace falta, el id. */
export function Ocultos({ slug, id }: { slug: string; id?: number | string }) {
  return (
    <>
      <input type="hidden" name="slug" value={slug} />
      {id !== undefined ? <input type="hidden" name="id" value={id} /> : null}
    </>
  );
}

export function BotonGuardar({ children = "Guardar" }: { children?: ReactNode }) {
  return (
    <button type="submit" className={ESTILO_BOTON.principal}>
      {children}
    </button>
  );
}

/** Botón pequeño para borrar o quitar algo. Va en su propio formulario. */
export function BotonQuitar({
  accion,
  slug,
  id,
  extra,
  children = "Borrar",
  etiqueta,
}: {
  accion: (datos: FormData) => Promise<void>;
  slug: string;
  id?: number;
  extra?: Record<string, string>;
  children?: ReactNode;
  /** Texto para lectores de pantalla, p. ej. «Borrar Corte de pelo». */
  etiqueta?: string;
}) {
  return (
    <form action={accion}>
      <Ocultos slug={slug} id={id} />
      {Object.entries(extra ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button
        type="submit"
        aria-label={etiqueta}
        className="rounded-lg border border-borde px-3 py-1.5 text-sm font-medium hover:border-mal hover:text-mal"
      >
        {children}
      </button>
    </form>
  );
}

const OK: Record<string, string> = {
  creado: "Añadido.",
  guardado: "Cambios guardados.",
  borrado: "Borrado.",
  anadido: "Vuelve a tener acceso al panel de este negocio.",
  invitado: "Invitación guardada. Cuando esa persona entre en Agenda Local con ese email, la verá en su panel y podrá aceptarla.",
  retirada: "Invitación retirada.",
  pendiente: "Datos guardados. Tu web se publicará en cuanto la revisemos; te avisaremos.",
  quitado: "Ya no tiene acceso al panel de este negocio.",
  devuelto: "Devolución hecha. El cliente la verá en su tarjeta en unos días.",
};

const ERROR: Record<string, string> = {
  demo: "Los negocios y las cuentas de demostración no se pueden cambiar.",
  datos: "Revisa los datos del formulario.",
  con_reservas: "Tiene reservas, así que no se puede borrar. Desactívalo y dejará de salir en la web.",
  solape: "Ese tramo se pisa con otro del mismo día.",
  repetida: "Esa clase ya está en el horario ese día a esa hora.",
  demasiadas: "Tienes demasiadas invitaciones sin aceptar. Retira alguna antes de invitar a más gente.",
  ya_es: "Esa persona ya es de tu equipo.",
  tu_mismo: "Ese es tu propio email.",
  devolucion: "Stripe no ha podido hacer la devolución. Prueba otra vez más tarde.",
  fallo: "No se ha podido guardar. Inténtalo de nuevo.",
};

const NOMBRE_CAMPO: Record<string, string> = {
  nombre: "Nombre",
  categoria: "Categoría",
  descripcion: "Descripción",
  precio: "Precio",
  precio_texto: "Precio como texto",
  duracion_min: "Duración",
  tipo: "Tipo",
  aforo: "Plazas",
  dia_semana: "Día",
  abre: "Abre",
  cierra: "Cierra",
  hora: "Hora",
  servicio: "Clase",
  capacidad: "Capacidad",
  email: "Email",
  telefono: "Teléfono",
  ciudad: "Ciudad",
  direccion: "Dirección",
  cobro: "Cobro",
  senal: "Señal",
  horas_cancelacion: "Horas para cancelar con devolución",
};

/** Resultado de la última acción, que llega en la dirección (?ok=... o ?error=...&campo=...). */
export function AvisoPanel({ busqueda }: { busqueda: Record<string, string | string[] | undefined> }) {
  const ok = typeof busqueda.ok === "string" ? OK[busqueda.ok] : undefined;
  const codigo = typeof busqueda.error === "string" ? busqueda.error : undefined;
  const campo = typeof busqueda.campo === "string" ? NOMBRE_CAMPO[busqueda.campo] : undefined;
  const mensaje = ok ?? (codigo ? (codigo === "datos" && campo ? `Revisa el campo «${campo}».` : (ERROR[codigo] ?? ERROR.fallo)) : undefined);
  if (!mensaje) return null;
  return (
    <p
      role={ok ? "status" : "alert"}
      className={`mb-6 rounded-lg border px-4 py-3 text-sm ${ok ? "border-bien/40 bg-bien/10 text-bien" : "border-mal/40 bg-mal/10 text-mal"}`}
    >
      {mensaje}
    </p>
  );
}

/** Aviso fijo para los negocios de la demo, que se ven pero no se cambian. */
export function AvisoSoloLectura() {
  return (
    <p role="note" className="mb-6 rounded-lg border border-marca/40 bg-marca/5 px-4 py-3 text-sm text-suave">
      Este es un negocio de demostración: puedes verlo todo, pero los cambios no se guardan.
    </p>
  );
}

export type PestanaNegocio = "resumen" | "agenda" | "clientes" | "estadisticas" | "cobros" | "servicios" | "horario" | "equipo" | "datos" | "visibilidad";

const PESTANAS: { clave: PestanaNegocio; texto: string; ruta: string; soloDuenio: boolean }[] = [
  { clave: "resumen", texto: "Resumen", ruta: "", soloDuenio: false },
  { clave: "agenda", texto: "Agenda", ruta: "/agenda", soloDuenio: false },
  { clave: "clientes", texto: "Clientes", ruta: "/clientes", soloDuenio: false },
  { clave: "estadisticas", texto: "Estadísticas", ruta: "/estadisticas", soloDuenio: true },
  { clave: "cobros", texto: "Cobros", ruta: "/cobros", soloDuenio: true },
  { clave: "servicios", texto: "Servicios", ruta: "/servicios", soloDuenio: true },
  { clave: "horario", texto: "Horario", ruta: "/horario", soloDuenio: true },
  { clave: "equipo", texto: "Equipo", ruta: "/equipo", soloDuenio: true },
  { clave: "datos", texto: "Datos y web", ruta: "/datos", soloDuenio: true },
  { clave: "visibilidad", texto: "Visibilidad", ruta: "/visibilidad", soloDuenio: true },
];

/** Pestañas de un negocio en el panel. Las de gestión solo las ve el dueño. */
export function PestanasNegocio({ slug, actual, esDuenio }: { slug: string; actual: PestanaNegocio; esDuenio: boolean }) {
  return (
    <nav aria-label="Secciones del negocio" className="-mt-2 mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-borde">
      {PESTANAS.filter((p) => esDuenio || !p.soloDuenio).map((p) => (
        <Link
          key={p.clave}
          href={`/panel/${slug}${p.ruta}`}
          aria-current={p.clave === actual ? "page" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${
            p.clave === actual ? "border-marca text-marca" : "border-transparent text-suave hover:text-texto"
          }`}
        >
          {p.texto}
        </Link>
      ))}
    </nav>
  );
}
