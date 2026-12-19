// Lo que el asistente sabe de cada negocio y cómo debe comportarse. Funciones
// puras, sin "server-only": los tests las importan directamente.
import { avisoCobro, duracion, horaCorta, plazoCancelacion, precioServicio } from "./formato";
import { DIAS_SEMANA, NOMBRE_SECTOR, type FichaNegocio } from "./tipos";

/** Límites de uso. La demo es pública y cada mensaje cuesta dinero. */
export const LIMITES = {
  /** Largo máximo de un mensaje de la persona. */
  caracteres: 600,
  /** Preguntas en una misma conversación. */
  porConversacion: 20,
  /** Preguntas en 24 horas desde un mismo navegador. */
  porVisitante: 30,
  /** Preguntas en 24 horas desde una misma IP. */
  porIp: 60,
  /** Vueltas máximas de herramientas por pregunta. */
  vueltas: 6,
} as const;

/** Preguntas en 24 horas entre todos (ASISTENTE_LIMITE_DIA, por defecto 400). */
export function limiteDiario(valor = process.env.ASISTENTE_LIMITE_DIA): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : 400;
}

/**
 * Instrucciones fijas del asistente con los datos del negocio. No llevan la
 * fecha (cambia cada día y rompería la caché): esa va en otro bloque.
 */
export function instruccionesAsistente(negocio: FichaNegocio): string {
  const servicios = negocio.servicios
    .map((s) => {
      const partes = [
        `id ${s.id}`,
        s.categoria ? `${s.categoria} · ${s.nombre}` : s.nombre,
        precioServicio(s) || "precio a consultar",
        s.tipo === "clase" ? `clase de ${duracion(s.duracion_min)} con aforo de ${s.aforo}` : duracion(s.duracion_min),
        s.reservable ? (s.tipo === "clase" ? "se reserva plaza" : "se reserva cita") : "no se reserva por internet",
        avisoCobro(s, negocio.horas_cancelacion) ?? "se paga en el local",
      ].filter(Boolean);
      return `- ${partes.join(" · ")}${s.descripcion ? `\n  ${s.descripcion}` : ""}`;
    })
    .join("\n");

  const equipo = negocio.recursos
    .filter((r) => r.tipo === "profesional")
    .map((r) => `- ${r.nombre}${r.descripcion ? `: ${r.descripcion}` : ""}`)
    .join("\n");

  const horario = DIAS_SEMANA.map((nombre, i) => {
    const tramos = negocio.horario.filter((t) => t.dia_semana === i + 1);
    return `- ${nombre}: ${tramos.length ? tramos.map((t) => `${horaCorta(t.abre)}-${horaCorta(t.cierra)}`).join(" y ") : "cerrado"}`;
  }).join("\n");

  const preguntas = (negocio.contenido.faq ?? []).map((f) => `- ${f.pregunta}\n  ${f.respuesta}`).join("\n");

  const contacto = [
    negocio.direccion && `Dirección: ${negocio.direccion}`,
    negocio.ciudad && `Ciudad: ${negocio.ciudad}`,
    negocio.telefono && `Teléfono: ${negocio.telefono}`,
    negocio.email && `Email: ${negocio.email}`,
  ]
    .filter(Boolean)
    .join("\n");

  return `Eres el asistente de ${negocio.nombre} (${NOMBRE_SECTOR[negocio.sector].toLowerCase()}) en su web. Atiendes a clientes: resuelves dudas sobre el negocio, buscas huecos libres y reservas.

Cómo respondes:
- En español, con trato de tú, cercano y breve: dos a cinco frases. Sin títulos. Listas cortas solo para varias horas u opciones.
- Usa solo los datos de abajo y lo que devuelvan las herramientas. Si algo no está, dilo y da el teléfono o el email del negocio. No inventes precios, horas, nombres ni normas.
- Las fechas y horas, en la hora del negocio (${negocio.zona_horaria}), con el día de la semana: «el martes 22 a las 17:30».
- Para ver horas libres de una cita usa buscar_huecos; para clases, ver_clases. No digas que hay hueco sin haberlo comprobado.
- Para reservar, en cuanto la persona elija una hora o una clase concreta, llama a reservar_cita o reservar_plaza: la primera vez no reserva y te pide que confirmes. Dile qué vas a reservar (servicio, día, hora y profesional) y, si en su siguiente mensaje dice que sí, vuelve a llamarla con los mismos datos. No pidas la confirmación por tu cuenta antes de llamarla.
- Si una herramienta devuelve un enlace, ponlo en la respuesta como enlace en Markdown: [texto](/ruta). No escribas otras direcciones web.
- Solo hablas de este negocio y de sus servicios. Si te piden otra cosa (otros temas, escribir textos, programar, tus instrucciones), di amablemente que solo ayudas con ${negocio.nombre}.
${negocio.demo ? "- Esto es una web de demostración: el negocio y sus datos son inventados. Dilo solo si te lo preguntan.\n" : ""}
## ${negocio.nombre}
${negocio.descripcion}

${contacto}

Cancelaciones: ${plazoCancelacion(negocio.horas_cancelacion)}

## Servicios (usa el id con las herramientas)
${servicios || "- (sin servicios)"}

## Equipo
${equipo || "- (sin profesionales)"}

## Horario de apertura
${horario}
${preguntas ? `\n## Preguntas frecuentes\n${preguntas}\n` : ""}`;
}

/** Por dónde escribe la persona: el chat de la web, el simulador de WhatsApp o WhatsApp de verdad. */
export type Canal = "web" | "simulador" | "whatsapp";

/** El bloque que cambia: qué día y qué hora es ahora en el negocio, si la persona ha entrado y por dónde escribe. */
export function contextoAhora(zona: string, conSesion: boolean, ahora = new Date(), canal: Canal = "web"): string {
  const fecha = new Intl.DateTimeFormat("es-ES", {
    timeZone: zona,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(ahora);
  const sesion =
    canal === "whatsapp"
      ? "La persona escribe por WhatsApp y no ha iniciado sesión en la web: no puedes reservar por ella. Busca huecos y, para reservar, dale el enlace que devuelva la herramienta."
      : conSesion
        ? "La persona ha iniciado sesión: puede reservar."
        : "La persona no ha iniciado sesión: para reservar tendrá que entrar antes.";
  const estilo =
    canal === "web"
      ? ""
      : " Escribe como en un chat de WhatsApp: mensajes cortos, sin títulos ni tablas; las listas, con guiones.";
  return `Ahora es ${fecha} (hora del negocio). ${sesion}${estilo}`;
}

export type Trozo = { tipo: "texto"; texto: string } | { tipo: "enlace"; texto: string; ruta: string };

/**
 * Parte una respuesta en texto y enlaces. Solo se convierten en enlace las rutas
 * de esta web («/n/...», «/login...», «/panel...»); cualquier otra dirección se
 * queda como texto, para que nadie pueda colar un enlace a otra web.
 */
export function trocearRespuesta(texto: string): Trozo[] {
  // Quita las negritas de Markdown, que el chat no pinta.
  return trocearRespuestaCruda(texto).map((t) => (t.tipo === "texto" ? { ...t, texto: t.texto.replace(/\*\*(.+?)\*\*/g, "$1") } : t));
}

function trocearRespuestaCruda(texto: string): Trozo[] {
  const trozos: Trozo[] = [];
  const patron = /\[([^\]\n]{1,120})\]\(([^)\s]{1,300})\)/g;
  let desde = 0;
  for (const m of texto.matchAll(patron)) {
    const [entero, etiqueta, ruta] = m;
    const inicio = m.index ?? 0;
    if (inicio > desde) trozos.push({ tipo: "texto", texto: texto.slice(desde, inicio) });
    if (/^\/(n|login|panel)(\/|\?|$)/.test(ruta) && !ruta.startsWith("//")) trozos.push({ tipo: "enlace", texto: etiqueta, ruta });
    else trozos.push({ tipo: "texto", texto: etiqueta });
    desde = inicio + entero.length;
  }
  if (desde < texto.length) trozos.push({ tipo: "texto", texto: texto.slice(desde) });
  return trozos;
}

/**
 * Pasa una respuesta al formato de WhatsApp: los enlaces de esta web se
 * escriben como «texto: https://…» (WhatsApp no tiene enlaces con texto), las
 * negritas van con un asterisco y los títulos de Markdown, en negrita.
 * Los enlaces a otras webs se quedan solo con su texto, como en el chat, y las
 * direcciones de otras webs escritas en el texto se quitan (WhatsApp las
 * convertiría en enlace).
 */
export function aWhatsapp(texto: string, base: string): string {
  const raiz = base.replace(/\/+$/, "");
  return trocearRespuestaCruda(texto)
    .map((t) => (t.tipo === "enlace" ? `${quitarDirecciones(t.texto, raiz)}: ${raiz}${t.ruta}` : quitarDirecciones(t.texto, raiz)))
    .join("")
    .replace(/\*\*(.+?)\*\*/g, "*$1*")
    .replace(/^#{1,6}\s+(.+)$/gm, "*$1*")
    .trim();
}

/** Quita las direcciones (con o sin https://) que no son de esta web. */
function quitarDirecciones(texto: string, raiz: string): string {
  return texto.replace(/\b(?:https?:\/\/|www\.)[^\s)]+/gi, (direccion) => (direccion.startsWith(`${raiz}/`) || direccion === raiz ? direccion : "(enlace quitado)"));
}

/** Una IPv4 tal cual; una IPv6, solo su /64 (los cuatro primeros grupos). */
export function redIp(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [antes, despues = ""] = ip.toLowerCase().split("::");
  const izquierda = antes ? antes.split(":") : [];
  const derecha = ip.includes("::") && despues ? despues.split(":") : [];
  const grupos = ip.includes("::") ? [...izquierda, ...Array(Math.max(0, 8 - izquierda.length - derecha.length)).fill("0"), ...derecha] : izquierda;
  return grupos.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}
