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

/** Fecha «AAAA-MM-DD» de un instante en la zona horaria del negocio. */
export function fechaEn(zona: string, fecha = new Date()): string {
  // «en-CA» escribe las fechas como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);
}

/** Suma días a una fecha «AAAA-MM-DD» (sin horas, así que no le afectan los cambios de hora). */
export function sumarDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Día de la semana de una fecha «AAAA-MM-DD»: 1 = lunes ... 7 = domingo. */
export function diaSemana(dia: string): number {
  return ((new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
}

/** Los próximos `n` días a partir de hoy en la zona del negocio, como «AAAA-MM-DD». */
export function diasSiguientes(zona: string, n: number, ahora = new Date()): string[] {
  const hoy = fechaEn(zona, ahora);
  return Array.from({ length: n }, (_, i) => sumarDias(hoy, i));
}

/**
 * Adónde volver después de entrar: solo rutas de esta misma web («/algo»).
 * Cualquier otra cosa («//otra-web.com», «https://...», «javascript:») se cambia por el panel.
 */
export function rutaSegura(volver: unknown, porDefecto = "/panel"): string {
  if (typeof volver !== "string") return porDefecto;
  if (!volver.startsWith("/") || volver.startsWith("//") || volver.startsWith("/\\")) return porDefecto;
  if (/[\u0000-\u001f]/.test(volver)) return porDefecto;
  return volver;
}

/** Qué decir al cliente según lo que contesta la base de datos al reservar o cancelar. */
export const MENSAJE_RESERVA: Record<string, string> = {
  ok: "Reserva hecha.",
  sin_sesion: "Entra en tu cuenta para reservar.",
  no_existe: "Esa reserva o ese servicio ya no existe.",
  hueco_no_valido: "Ese hueco ya no está libre. Elige otro.",
  ocupado: "Alguien ha reservado ese hueco justo antes que tú. Elige otro.",
  cancelada: "Esa clase se ha cancelado.",
  pasada: "Ya ha empezado, así que no se puede cambiar.",
  ya_reservada: "Ya tenías plaza en esa clase.",
  completa: "Esa clase está completa.",
  limite: "Ya tienes 5 reservas pendientes en este negocio. Cancela alguna para reservar otra.",
  demo: "Las cuentas de demostración no pueden reservar.",
  pago_cancelado: "No has terminado de pagar, así que no se ha hecho la reserva. El hueco vuelve a estar libre.",
  pagos_no_disponibles: "Este servicio se paga al reservar y ahora mismo el pago con tarjeta no está disponible. Llama al negocio para reservar.",
  pago_fallo: "No se ha podido completar el pago. Inténtalo de nuevo.",
  pago_pendiente: "Stripe todavía no ha confirmado el pago. Si se confirma, verás la reserva aquí en unos minutos.",
  pago_tarde: "El pago llegó cuando la reserva ya no estaba apartada, así que te hemos devuelto el dinero. Vuelve a reservar.",
};

export function mensajeReserva(codigo: string | null | undefined): string {
  return (codigo && MENSAJE_RESERVA[codigo]) || "No se ha podido completar. Inténtalo de nuevo.";
}

/** Pone en mayúscula solo la primera letra ("martes, 15 de diciembre" → "Martes, 15 de diciembre"). */
export function mayuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** 2050 céntimos → «20,50 €». */
export function centimos(cantidad: number): string {
  return euros(cantidad / 100);
}

/** El plazo para cancelar con devolución: «24 h», «2 días», o «hasta que empiece» si es 0. */
export function plazoCancelacion(horas: number): string {
  if (horas <= 0) return "hasta que empiece";
  if (horas % 24 === 0 && horas >= 48) return `${horas / 24} días`;
  return `${horas} h`;
}

/** Lo que se paga con tarjeta al reservar, en céntimos (0 si se paga en el local). */
export function importeAlReservar(servicio: Pick<Servicio, "cobro" | "senal_centimos" | "precio">): number {
  if (servicio.cobro === "senal") return servicio.senal_centimos ?? 0;
  if (servicio.cobro === "total") return Math.round((servicio.precio ?? 0) * 100);
  return 0;
}

/** Etiqueta corta para la lista de servicios: «Señal 20 €», «Pago online» o null. */
export function etiquetaCobro(servicio: Pick<Servicio, "cobro" | "senal_centimos" | "precio">): string | null {
  if (servicio.cobro === "senal") return `Señal ${centimos(importeAlReservar(servicio))}`;
  if (servicio.cobro === "total") return "Pago online";
  return null;
}

/** Explicación para el cliente antes de reservar un servicio que se paga al reservar (o null si se paga en el local). */
export function avisoCobro(servicio: Pick<Servicio, "cobro" | "senal_centimos" | "precio">, horasCancelacion: number): string | null {
  const importe = importeAlReservar(servicio);
  if (!importe) return null;
  const que = servicio.cobro === "senal" ? `una señal de ${centimos(importe)} (el resto, en el local)` : `el total, ${centimos(importe)}`;
  return `Para reservar se paga con tarjeta ${que}. ${avisoDevolucion(horasCancelacion)}`;
}

/** «Si cancelas con al menos 24 h de antelación, te lo devolvemos.» */
export function avisoDevolucion(horasCancelacion: number): string {
  return horasCancelacion > 0
    ? `Si cancelas con al menos ${plazoCancelacion(horasCancelacion)} de antelación, te lo devolvemos.`
    : "Si cancelas antes de que empiece, te lo devolvemos.";
}
