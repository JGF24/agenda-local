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

// ---------------------------------------------------------------------------
// Panel del negocio
// ---------------------------------------------------------------------------

/** Casilla de un formulario: viene "on" si está marcada y no viene si no. */
const casilla = z.preprocess((v) => v === "on" || v === "true", z.boolean());
/** Número opcional: un campo vacío es null. */
const numeroOpcional = (esquema: z.ZodNumber) => z.preprocess((v) => (v === "" || v === null || v === undefined ? null : v), z.coerce.number().pipe(esquema).nullable());
const texto = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres`);
/** Hora «HH:MM» (los <input type="time"> la mandan así). */
const horaDelDia = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Escribe una hora válida");
const diaDeLaSemana = z.coerce.number().int().min(1, "Elige un día").max(7, "Elige un día");

export const esquemaServicio = z
  .object({
    id: z.union([z.literal("").transform(() => null), id]),
    nombre: z.string().trim().min(1, "Escribe el nombre").max(80, "Máximo 80 caracteres"),
    categoria: texto(60),
    descripcion: texto(300),
    precio: numeroOpcional(z.number().min(0, "El precio no puede ser negativo").max(999999, "Precio demasiado alto")),
    precio_texto: texto(40),
    duracion_min: numeroOpcional(z.number().int("Minutos enteros").min(5, "Mínimo 5 minutos").max(600, "Máximo 600 minutos")),
    tipo: z.enum(["cita", "clase"], "Elige cómo se reserva"),
    aforo: z.coerce.number().int("Un número entero").min(1, "Mínimo 1").max(100, "Máximo 100"),
    reservable: casilla,
    activo: casilla,
    cobro: z.enum(["local", "senal", "total"], "Elige cómo se cobra"),
    senal: numeroOpcional(z.number().min(0.5, "La señal mínima es de 0,50 €").max(999999, "Señal demasiado alta")),
  })
  .refine((s) => s.cobro !== "senal" || s.senal !== null, { path: ["senal"], message: "Escribe la señal" })
  .refine((s) => s.cobro !== "senal" || s.senal === null || s.precio === null || s.senal <= s.precio, {
    path: ["senal"],
    message: "La señal no puede ser mayor que el precio",
  })
  .refine((s) => s.cobro !== "total" || (s.precio !== null && s.precio >= 0.5), { path: ["precio"], message: "Para cobrar al reservar pon el precio" })
  .transform(({ senal, ...s }) => ({
    ...s,
    aforo: s.tipo === "cita" ? 1 : s.aforo,
    // Los importes de Stripe van en céntimos enteros.
    senal_centimos: s.cobro === "senal" && senal !== null ? Math.round(senal * 100) : null,
  }));

export const esquemaTramo = z
  .object({ dia_semana: diaDeLaSemana, abre: horaDelDia, cierra: horaDelDia })
  .refine((t) => t.cierra > t.abre, { path: ["cierra"], message: "Tiene que cerrar después de abrir" });

export const esquemaClase = z.object({
  servicio: id,
  dia_semana: diaDeLaSemana,
  hora: horaDelDia,
  recurso: z.union([z.literal("").transform(() => null), id]),
});

export const esquemaRecurso = z.object({
  id: z.union([z.literal("").transform(() => null), id]),
  tipo: z.enum(["profesional", "sala", "elevador"], "Elige el tipo"),
  nombre: z.string().trim().min(1, "Escribe el nombre").max(80, "Máximo 80 caracteres"),
  descripcion: texto(160),
  capacidad: z.coerce.number().int("Un número entero").min(1, "Mínimo 1").max(100, "Máximo 100"),
  activo: casilla,
});

/** Los servicios que hace un recurso (casillas con name="servicios"). */
export const esquemaAsignacion = z.object({ recurso: id, servicios: z.array(id).max(200) });

export const esquemaEmpleado = z.object({ email });

export const esquemaMiembro = z.object({ usuario: z.uuid() });

export const esquemaDatosNegocio = z.object({
  nombre: z.string().trim().min(2, "Escribe el nombre del negocio").max(80, "Máximo 80 caracteres"),
  descripcion: texto(300),
  ciudad: texto(60),
  direccion: texto(160),
  telefono,
  email: z.union([z.literal(""), email]),
  publicado: casilla,
  horas_cancelacion: z.coerce.number().int("Horas enteras").min(0, "Mínimo 0").max(168, "Máximo 168 horas (una semana)"),
});

/** Un id suelto que llega en un formulario (para borrar o desactivar algo). */
export const esquemaId = z.object({ id });

/** Perfil de Google del negocio (pestaña Visibilidad). Vacío = quitarlo. */
export const esquemaGoogle = z.object({
  perfil: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === "" || /^https:\/\/([a-z0-9-]+\.)*(google\.[a-z.]+|goo\.gl|g\.page|maps\.app\.goo\.gl)\//i.test(v), "Pega el enlace de tu perfil de Google"),
  placeId: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || /^[A-Za-z0-9_-]{10,200}$/.test(v), "El Place ID solo lleva letras, números, - y _"),
});
