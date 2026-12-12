// Funciones puras para enseñar datos. Sin "server-only": los tests las importan directamente.
import type { Servicio, Tramo } from "./tipos";

// «28 €» y «12,50 €»: sin decimales cuando el precio es redondo.
const EUROS = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", trailingZeroDisplay: "stripIfInteger" });
export function euros(cantidad: number): string {
  return EUROS.format(cantidad);
}

/** Lo que se enseña como precio: el texto propio si lo tiene («desde 75 €»), si no el precio. */
export function precioServicio(servicio: Pick<Servicio, "precio" | "precio_texto">): string {
  if (servicio.precio_texto) return servicio.precio_texto;
  if (servicio.precio !== null) return euros(servicio.precio);
  return "";
}

/** 45 → «45 min», 60 → «1 h», 150 → «2 h 30 min». */
export function duracion(minutos: number | null): string {
  if (!minutos) return "";
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** «09:30:00» → «9:30» */
export function horaCorta(hora: string): string {
  const [h, m] = hora.split(":");
  return `${Number(h)}:${m}`;
}

/** Día de la semana (1 = lunes ... 7 = domingo) y minutos desde medianoche, en la zona del negocio. */
export function ahoraEn(zona: string, fecha = new Date()): { dia: number; minutos: number } {
  const partes = new Intl.DateTimeFormat("en-GB", { timeZone: zona, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(fecha)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {});
  const dias = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return { dia: dias.indexOf(partes.weekday) + 1, minutos: Number(partes.hour) * 60 + Number(partes.minute) };
}

function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** ¿Está abierto en este momento? `cierra` es exclusivo: a la hora de cerrar ya está cerrado. */
export function abiertoAhora(horario: Tramo[], zona: string, fecha = new Date()): boolean {
  const { dia, minutos } = ahoraEn(zona, fecha);
  return horario.some((t) => t.dia_semana === dia && minutos >= aMinutos(t.abre) && minutos < aMinutos(t.cierra));
}

/** Agrupa una lista por una clave, conservando el orden en que aparece cada grupo. */
export function agrupar<T>(lista: T[], clave: (item: T) => string): { clave: string; items: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const item of lista) {
    const k = clave(item);
    grupos.set(k, [...(grupos.get(k) ?? []), item]);
  }
  return [...grupos].map(([k, items]) => ({ clave: k, items }));
}
