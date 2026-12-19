import "server-only";
import { preguntarAsistente } from "./asistente";
import { aWhatsapp } from "./asistente-instrucciones";
import { fichaNegocio } from "./datos";
import { crearClienteServicio } from "./supabase/servicio";

/**
 * Asistente por WhatsApp (API de WhatsApp Cloud, de Meta).
 *
 * Meta manda cada mensaje a /api/whatsapp. Se comprueba la firma, se busca el
 * negocio por el número que lo ha recibido y se contesta con el mismo
 * asistente que el de la web. Por WhatsApp nadie ha iniciado sesión, así que el
 * asistente informa y busca huecos, y para reservar manda el enlace a la web.
 *
 * Variables (todas en el servidor):
 *   WHATSAPP_TOKEN          token de acceso de la app de Meta
 *   WHATSAPP_APP_SECRET     secreto de la app, para comprobar la firma de cada aviso
 *   WHATSAPP_VERIFY_TOKEN   texto que se pone en Meta al dar de alta el webhook
 *   WHATSAPP_NEGOCIOS       qué número es de qué negocio: «idDelNumero:slug,otroId:otroSlug»
 *   WHATSAPP_API_VERSION    versión de la API Graph (por defecto v24.0)
 */

export function whatsappConfigurado(): boolean {
  return Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_NEGOCIOS);
}

/** El slug del negocio que tiene ese número de WhatsApp, o null. */
export function negocioDelNumero(numero: string, lista = process.env.WHATSAPP_NEGOCIOS ?? ""): string | null {
  for (const par of lista.split(",")) {
    const [id, slug] = par.split(":").map((t) => t.trim());
    if (id && slug && id === numero && /^[a-z0-9-]{1,60}$/.test(slug)) return slug;
  }
  return null;
}

async function hmacHex(secreto: string, texto: string): Promise<string> {
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(texto)));
  return Array.from(firma, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comprueba la cabecera X-Hub-Signature-256 («sha256=<hex>») con el secreto de la app, en tiempo constante. */
export async function firmaValida(cuerpo: string, cabecera: string | null, secreto: string): Promise<boolean> {
  if (!cabecera?.startsWith("sha256=") || !secreto) return false;
  const esperada = await hmacHex(secreto, cuerpo);
  const recibida = cabecera.slice("sha256=".length).toLowerCase();
  if (recibida.length !== esperada.length) return false;
  let diferencia = 0;
  for (let i = 0; i < esperada.length; i++) diferencia |= esperada.charCodeAt(i) ^ recibida.charCodeAt(i);
  return diferencia === 0;
}

export type MensajeEntrante = { numeroNegocio: string; de: string; id: string; texto: string };

/** Los mensajes de texto de un aviso de Meta. Lo demás (estados, fotos, audios...) se ignora. */
export function mensajesDeTexto(aviso: unknown): MensajeEntrante[] {
  const salida: MensajeEntrante[] = [];
  const entradas = (aviso as { entry?: unknown[] } | null)?.entry;
  if (!Array.isArray(entradas)) return salida;
  for (const entrada of entradas) {
    const cambios = (entrada as { changes?: unknown[] })?.changes;
    if (!Array.isArray(cambios)) continue;
    for (const cambio of cambios) {
      const valor = (cambio as { value?: Record<string, unknown> })?.value;
      const numeroNegocio = String((valor?.metadata as { phone_number_id?: unknown })?.phone_number_id ?? "");
      const mensajes = valor?.messages;
      if (!numeroNegocio || !Array.isArray(mensajes)) continue;
      for (const m of mensajes as Record<string, unknown>[]) {
        const texto = (m.text as { body?: unknown })?.body;
        if (m.type !== "text" || typeof texto !== "string" || typeof m.from !== "string" || typeof m.id !== "string") continue;
        if (!/^\d{6,20}$/.test(m.from)) continue;
        salida.push({ numeroNegocio, de: m.from, id: m.id, texto: texto.trim() });
      }
    }
  }
  return salida;
}

/** Envía un mensaje de texto por la API de WhatsApp Cloud. */
async function enviar(numeroNegocio: string, a: string, texto: string): Promise<void> {
  const version = process.env.WHATSAPP_API_VERSION || "v24.0";
  const respuesta = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(numeroNegocio)}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: a, type: "text", text: { body: texto.slice(0, 4000), preview_url: true } }),
  });
  if (!respuesta.ok) console.error("WhatsApp no ha aceptado el mensaje", respuesta.status, await respuesta.text().catch(() => ""));
}

const AVISOS: Record<string, string> = {
  limite_conversacion: "Esta conversación ya es muy larga. Escríbenos más tarde o reserva en la web.",
  limite_diario: "Hoy ya no puedo contestar más. Mañana vuelvo a estar disponible.",
  ocupado: "Un momento, todavía estoy con tu mensaje anterior.",
  no_disponible: "Ahora mismo el asistente no está disponible.",
  fallo: "Perdona, ha habido un problema. ¿Me lo escribes otra vez?",
};

/** Contesta un mensaje: busca el negocio y la conversación de ese número (de las últimas 24 horas) y pregunta al asistente. */
export async function contestarMensaje(mensaje: MensajeEntrante, base: string): Promise<void> {
  const slug = negocioDelNumero(mensaje.numeroNegocio);
  if (!slug || !mensaje.texto) return;
  const negocio = await fichaNegocio(slug);
  if (!negocio) return;

  // El número no se guarda: solo su huella, con un secreto del servidor.
  const visitante = await hmacHex(`whatsapp:${process.env.SUPABASE_SECRET_KEY ?? ""}`, mensaje.de);
  const { data: anterior } = await crearClienteServicio()
    .from("conversaciones_asistente")
    .select("id")
    .eq("negocio_id", negocio.id)
    .eq("visitante", visitante)
    .gte("actualizada", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .order("actualizada", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string }>();

  const resultado = await preguntarAsistente({
    negocio,
    usuario: null,
    visitante,
    ip: "",
    conversacion: anterior?.id ?? null,
    texto: mensaje.texto.slice(0, 600),
    canal: "whatsapp",
  });
  const texto = resultado.ok ? aWhatsapp(resultado.respuesta, base) : AVISOS[resultado.error];
  await enviar(mensaje.numeroNegocio, mensaje.de, texto);
}
