import { z } from "zod";
import { SECTORES } from "./tipos";

const email = z.string().trim().toLowerCase().email("Escribe un email válido").max(120);
const nombre = z.string().trim().min(2, "Escribe tu nombre").max(80, "Máximo 80 caracteres");
const telefono = z
  .string()
  .trim()
  .max(20, "Máximo 20 caracteres")
  .regex(/^[0-9 +()-]*$/, "Solo números, espacios y + ( ) -");

export const esquemaLogin = z.object({
  email,
  clave: z.string().min(1, "Escribe tu contraseña").max(72),
});

export const esquemaRegistro = z.object({
  nombre,
  email,
  clave: z.string().min(8, "Mínimo 8 caracteres").max(72, "Máximo 72 caracteres"),
});

export const esquemaPerfil = z.object({ nombre, telefono });

/** Dirección de la web de un negocio: /n/<slug>. Igual que la regla de la base de datos. */
export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo 3 caracteres")
  .max(40, "Máximo 40 caracteres")
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo letras sin acentos, números y guiones (por ejemplo, lua-estudio)");

export const esquemaNuevoNegocio = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del negocio").max(80, "Máximo 80 caracteres"),
  slug,
  sector: z.enum(SECTORES, "Elige un sector"),
});

/** Propone una dirección a partir del nombre: «Lúa Estudio» → «lua-estudio». */
export function slugDesdeNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Convierte los errores de zod en { campo: "mensaje" } para pintarlos en el formulario. */
export function erroresPorCampo(error: z.ZodError): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const fallo of error.issues) {
    const campo = String(fallo.path[0] ?? "");
    if (campo && !salida[campo]) salida[campo] = fallo.message;
  }
  return salida;
}

const id = z.coerce.number().int().positive();

/** Reservar una cita: el servicio, el hueco (instante exacto) y, si se eligió, el profesional. */
export const esquemaCita = z.object({
  slug,
  servicio: id,
  empieza: z.iso.datetime({ offset: true }),
  // "" significa «con quien esté libre»
  recurso: z.union([z.literal("").transform(() => null), id]),
});

export const esquemaPlaza = z.object({ slug, sesion: id });

export const esquemaCancelar = z.object({ reserva: id });
