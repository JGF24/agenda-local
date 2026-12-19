import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { fechaEn, mensajeReserva } from "./formato";
import { huecosLibres, sesionesConPlazas } from "./datos";
import { contextoAhora, instruccionesAsistente, LIMITES, limiteDiario } from "./asistente-instrucciones";
import { crearClienteServicio, servicioConfigurado } from "./supabase/servicio";
import { crearClienteServidor } from "./supabase/servidor";
import type { FichaNegocio, Perfil } from "./tipos";

/**
 * Asistente con IA de la web de cada negocio (API de Claude).
 *
 * El servidor guarda la conversación entera en conversaciones_asistente y la
 * reenvía tal cual en cada pregunta (la API de Claude pide que el historial no
 * cambie). El navegador solo manda el texto nuevo y recibe el de la respuesta.
 *
 * Las herramientas van con la sesión de quien escribe: la base de datos aplica
 * las mismas reglas que en la web (huecos públicos, reservar solo con sesión).
 */

type Mensaje = Anthropic.Beta.Messages.BetaMessageParam;
type Bloque = Anthropic.Beta.Messages.BetaContentBlock;
type ResultadoHerramienta = Anthropic.Beta.Messages.BetaToolResultBlockParam;

const MODELO = process.env.ASISTENTE_MODELO || "claude-opus-5-5";

export function asistenteConfigurado(): boolean {
  return (process.env.ANTHROPIC_API_KEY ?? "").length > 20 && servicioConfigurado();
}

let cliente: Anthropic | null = null;
function claude(): Anthropic {
  cliente ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60_000 });
  return cliente;
}

// ---------------------------------------------------------------------------
// Herramientas
// ---------------------------------------------------------------------------

export const HERRAMIENTAS: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: "buscar_huecos",
    description:
      "Horas libres de un servicio de cita en un día concreto, con el profesional de cada hora. Úsala antes de proponer o reservar una hora.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        servicio_id: { type: "integer", description: "id del servicio (de la lista de servicios)" },
        dia: { type: "string", description: "Día en formato AAAA-MM-DD, en la hora del negocio" },
      },
      required: ["servicio_id", "dia"],
      additionalProperties: false,
    },
  },
  {
    name: "ver_clases",
    description: "Próximas clases del negocio con las plazas libres de cada una. Úsala antes de proponer o reservar una plaza.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { dias: { type: "integer", description: "Cuántos días mirar desde hoy, de 1 a 14" } },
      required: ["dias"],
      additionalProperties: false,
    },
  },
  {
    name: "reservar_cita",
    description:
      "Reserva una cita para la persona que escribe. Solo después de que haya confirmado servicio, día, hora y profesional. Usa el «empieza» y el «recurso_id» exactos que devolvió buscar_huecos.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        servicio_id: { type: "integer" },
        empieza: { type: "string", description: "Instante exacto devuelto por buscar_huecos" },
        recurso_id: { type: "integer", description: "id del profesional devuelto por buscar_huecos" },
      },
      required: ["servicio_id", "empieza", "recurso_id"],
      additionalProperties: false,
    },
  },
  {
    name: "reservar_plaza",
    description: "Reserva una plaza en una clase para la persona que escribe. Solo después de que la haya confirmado. Usa el «sesion_id» de ver_clases.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { sesion_id: { type: "integer" } },
      required: ["sesion_id"],
      additionalProperties: false,
    },
  },
];

type Contexto = { negocio: FichaNegocio; usuario: Perfil | null };

const horaLocal = (instante: string, zona: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(
    new Date(instante),
  );

/** Ejecuta una herramienta y devuelve lo que se le contesta a Claude (JSON). Lanza un Error si la petición no vale. */
export async function ejecutarHerramienta(nombre: string, entrada: unknown, { negocio, usuario }: Contexto): Promise<unknown> {
  const datos = (entrada ?? {}) as Record<string, unknown>;
  const servicioDe = (id: unknown) => {
    const servicio = negocio.servicios.find((s) => s.id === id);
    if (!servicio) throw new Error("Ese servicio no existe en este negocio. Usa un id de la lista.");
    return servicio;
  };
  const paraReservar = `/n/${negocio.slug}/reservar`;

  switch (nombre) {
    case "buscar_huecos": {
      const servicio = servicioDe(datos.servicio_id);
      if (servicio.tipo !== "cita") throw new Error("Ese servicio es una clase: usa ver_clases.");
      if (!servicio.reservable) return { reservable: false, aviso: "Este servicio no se reserva por internet." };
      const dia = String(datos.dia ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("El día tiene que ir como AAAA-MM-DD.");
      if (dia < fechaEn(negocio.zona_horaria)) return { huecos: [], aviso: "Ese día ya ha pasado." };
      const huecos = await huecosLibres(servicio.id, dia);
      return {
        servicio: servicio.nombre,
        dia,
        huecos: huecos.slice(0, 40).map((h) => ({ cuando: horaLocal(h.empieza, negocio.zona_horaria), empieza: h.empieza, recurso_id: h.recurso_id, profesional: h.recurso })),
        ...(huecos.length > 40 ? { aviso: `Hay ${huecos.length} huecos; solo se enseñan los 40 primeros.` } : {}),
        ...(huecos.length === 0 ? { aviso: "No hay huecos libres ese día." } : {}),
      };
    }

    case "ver_clases": {
      const dias = Math.min(14, Math.max(1, Number(datos.dias) || 7));
      const sesiones = await sesionesConPlazas(negocio.id, dias);
      return {
        clases: sesiones.slice(0, 60).map((s) => ({
          sesion_id: s.id,
          clase: s.servicio,
          cuando: horaLocal(s.empieza, negocio.zona_horaria),
          sala: s.recurso,
          plazas_libres: Math.max(0, s.aforo - s.ocupadas),
          ya_tiene_plaza: s.reservada,
        })),
      };
    }

    case "reservar_cita":
    case "reservar_plaza": {
      if (!usuario) {
        return { hecho: false, motivo: "Tiene que entrar en su cuenta para reservar.", enlace: `/login?volver=${encodeURIComponent(`/n/${negocio.slug}`)}` };
      }
      const supabase = await crearClienteServidor();
      if (nombre === "reservar_cita") {
        const servicio = servicioDe(datos.servicio_id);
        const empieza = String(datos.empieza ?? "");
        if (Number.isNaN(Date.parse(empieza))) throw new Error("«empieza» tiene que ser el instante que devolvió buscar_huecos.");
        // Lo que se paga al reservar se termina en la web, con Stripe: aquí no se aparta el hueco.
        if (servicio.cobro !== "local") {
          const dia = fechaEn(negocio.zona_horaria, new Date(empieza));
          return { hecho: false, motivo: "Este servicio se paga con tarjeta al reservar; se termina en la web.", enlace: `${paraReservar}?servicio=${servicio.id}&dia=${dia}` };
        }
        const { data, error } = await supabase.rpc("reservar_cita", { p_servicio: servicio.id, p_empieza: empieza, p_recurso: Number(datos.recurso_id) });
        const codigo = error ? "fallo" : String(data);
        return codigo === "ok"
          ? { hecho: true, cuando: horaLocal(empieza, negocio.zona_horaria), enlace: "/panel/reservas" }
          : { hecho: false, motivo: mensajeReserva(codigo) };
      }
      const sesion = Number(datos.sesion_id);
      const clase = (await sesionesConPlazas(negocio.id, 14)).find((s) => s.id === sesion);
      if (!clase) throw new Error("Esa clase no existe o ya ha pasado. Usa un sesion_id de ver_clases.");
      if (servicioDe(clase.servicio_id).cobro !== "local") {
        return { hecho: false, motivo: "Esta clase se paga con tarjeta al reservar; se termina en la web.", enlace: `${paraReservar}?clases=1` };
      }
      const { data, error } = await supabase.rpc("reservar_plaza", { p_sesion: sesion });
      const codigo = error ? "fallo" : String(data);
      return codigo === "ok"
        ? { hecho: true, clase: clase.servicio, cuando: horaLocal(clase.empieza, negocio.zona_horaria), enlace: "/panel/reservas" }
        : { hecho: false, motivo: mensajeReserva(codigo) };
    }

    default:
      throw new Error(`No existe la herramienta ${nombre}.`);
  }
}

// ---------------------------------------------------------------------------
// Conversación
// ---------------------------------------------------------------------------

export type ResultadoAsistente =
  | { ok: true; conversacion: string; respuesta: string; restantes: number }
  | { ok: false; error: "no_disponible" | "limite_conversacion" | "limite_diario" | "ocupado" | "fallo" };

type Fila = { id: string; mensajes: Mensaje[]; preguntas: number };

/** Texto de las respuestas de Claude en una lista de bloques. */
export function textoDe(bloques: Bloque[]): string {
  return bloques
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n\n")
    .trim();
}

/** Una pregunta de la persona: la manda a Claude, ejecuta sus herramientas y guarda la conversación. */
export async function preguntarAsistente(opciones: {
  negocio: FichaNegocio;
  usuario: Perfil | null;
  visitante: string;
  ip: string;
  conversacion: string | null;
  texto: string;
}): Promise<ResultadoAsistente> {
  const { negocio, usuario, visitante, ip, texto } = opciones;
  if (!asistenteConfigurado()) return { ok: false, error: "no_disponible" };
  const db = crearClienteServicio();

  // La conversación tiene que ser de este negocio y de este navegador; si no, se empieza otra.
  let fila: Fila | null = null;
  if (opciones.conversacion && /^[0-9a-f-]{36}$/.test(opciones.conversacion)) {
    const { data } = await db
      .from("conversaciones_asistente")
      .select("id, mensajes, preguntas")
      .eq("id", opciones.conversacion)
      .eq("negocio_id", negocio.id)
      .eq("visitante", visitante)
      .maybeSingle();
    fila = (data as Fila | null) ?? null;
  }
  if (fila && fila.preguntas >= LIMITES.porConversacion) return { ok: false, error: "limite_conversacion" };

  const { data: uso, error: errorUso } = await db.rpc("uso_asistente", { p_visitante: visitante, p_ip: ip }).single<{ visitante: number; ip: number; total: number }>();
  if (errorUso || !uso) {
    console.error("No se ha podido leer el uso del asistente", errorUso);
    return { ok: false, error: "fallo" };
  }
  if (uso.visitante >= LIMITES.porVisitante || uso.ip >= LIMITES.porIp || uso.total >= limiteDiario()) return { ok: false, error: "limite_diario" };

  if (!fila) {
    const { data, error } = await db
      .from("conversaciones_asistente")
      .insert({ negocio_id: negocio.id, usuario_id: usuario?.id ?? null, visitante, ip })
      .select("id, mensajes, preguntas")
      .single();
    if (error || !data) {
      console.error("No se ha podido empezar la conversación", error);
      return { ok: false, error: "fallo" };
    }
    fila = data as Fila;
  }

  const anteriores = fila.mensajes.length;
  const mensajes: Mensaje[] = [...fila.mensajes, { role: "user", content: texto }];
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
    { type: "text", text: instruccionesAsistente(negocio), cache_control: { type: "ephemeral" } },
    { type: "text", text: contextoAhora(negocio.zona_horaria, Boolean(usuario)) },
  ];

  let respuesta = "";
  try {
    for (let vuelta = 0; vuelta < LIMITES.vueltas; vuelta++) {
      const mensaje = await claude().beta.messages.create({
        model: MODELO,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        // Si Claude rechaza la petición por seguridad, la API la reintenta con otro modelo.
        fallbacks: "default",
        output_config: { effort: "low" },
        system,
        tools: HERRAMIENTAS,
        // Caché del historial: cada vuelta reaprovecha la anterior.
        cache_control: { type: "ephemeral" },
        messages: mensajes,
      });
      mensajes.push({ role: "assistant", content: mensaje.content });

      if (mensaje.stop_reason === "refusal") {
        respuesta = "Con eso no puedo ayudarte. Si tienes alguna duda sobre el negocio o quieres reservar, dime.";
        break;
      }
      if (mensaje.stop_reason !== "tool_use") {
        respuesta = textoDe(mensaje.content);
        break;
      }

      const llamadas = mensaje.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
      const resultados: ResultadoHerramienta[] = await Promise.all(
        llamadas.map(async (llamada): Promise<ResultadoHerramienta> => {
          try {
            const salida = await ejecutarHerramienta(llamada.name, llamada.input, { negocio, usuario });
            return { type: "tool_result", tool_use_id: llamada.id, content: JSON.stringify(salida) };
          } catch (error) {
            const motivo = error instanceof Error ? error.message : "No se ha podido hacer.";
            return { type: "tool_result", tool_use_id: llamada.id, content: motivo, is_error: true };
          }
        }),
      );
      mensajes.push({ role: "user", content: resultados });
    }
  } catch (error) {
    console.error("Fallo al hablar con Claude", error);
    return { ok: false, error: "fallo" };
  }

  // Si se acabaron las vueltas a mitad de herramientas, el historial no puede
  // terminar en resultados sin respuesta: se guarda solo hasta la pregunta.
  const ultimo = mensajes[mensajes.length - 1];
  const terminado = ultimo.role === "assistant";
  if (!respuesta) respuesta = "Perdona, me he liado. ¿Me lo puedes preguntar de otra forma?";
  const guardar = terminado ? mensajes : [...mensajes.slice(0, anteriores), { role: "user" as const, content: texto }, { role: "assistant" as const, content: respuesta }];

  // Solo guarda si nadie ha escrito en esta conversación mientras tanto.
  const { data: guardada, error } = await db
    .from("conversaciones_asistente")
    .update({ mensajes: guardar, preguntas: fila.preguntas + 1, actualizada: new Date().toISOString(), usuario_id: usuario?.id ?? null })
    .eq("id", fila.id)
    .eq("preguntas", fila.preguntas)
    .select("id");
  if (error) {
    console.error("No se ha podido guardar la conversación", error);
    return { ok: false, error: "fallo" };
  }
  if (!guardada?.length) return { ok: false, error: "ocupado" };

  return { ok: true, conversacion: fila.id, respuesta, restantes: LIMITES.porConversacion - fila.preguntas - 1 };
}
