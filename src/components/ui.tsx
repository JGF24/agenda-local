import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { NOMBRE_ROL, type Rol } from "@/lib/tipos";

export function Marca({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="font-titulo text-xl font-bold tracking-tight">
      Agenda<span className="text-marca">Local</span>
    </Link>
  );
}

const BOTON =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";
export const ESTILO_BOTON = {
  principal: `${BOTON} bg-marca text-white hover:bg-marca-osc`,
  secundario: `${BOTON} border border-borde text-texto hover:border-marca`,
};

export function Tarjeta({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-2xl border border-borde bg-panel p-5 sm:p-6 ${className}`} {...props} />;
}

export function Titulo({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="font-titulo text-3xl font-bold sm:text-4xl">{children}</h1>
      {sub ? <p className="mt-1 text-suave">{sub}</p> : null}
    </header>
  );
}

const COLOR_ROL: Record<Rol, string> = {
  duenio: "bg-marca/15 text-marca",
  empleado: "bg-sky-400/15 text-sky-300",
  cliente: "bg-panel-2 text-suave",
};

export function EtiquetaRol({ rol }: { rol: Rol }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${COLOR_ROL[rol]}`}>{NOMBRE_ROL[rol]}</span>;
}

export function Esqueleto({ lineas = 3 }: { lineas?: number }) {
  return (
    <div className="animate-pulse space-y-3" aria-hidden="true">
      {Array.from({ length: lineas }, (_, i) => (
        <div key={i} className="h-4 rounded bg-panel-2" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

const FECHA = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
export function fecha(iso: string) {
  return FECHA.format(new Date(iso));
}

const HORA = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
export function hora(iso: string) {
  return HORA.format(new Date(iso));
}

const DIA = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Madrid" });
/** Por ejemplo «Lunes, 30 de noviembre». */
export function dia(iso: string) {
  const texto = DIA.format(new Date(iso));
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
