import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { fechaEn, mensajeReserva } from "./formato";
import { huecosLibres, sesionesConPlazas } from "./datos";
import { contextoAhora, instruccionesAsistente, LIMITES, limiteDiario, type Canal } from "./asistente-instrucciones";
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
      "Horas libres de un servicio de cita en un día concreto, con el profesional de cada hora (y, en un taller, el elevador que quedaría ocupado). Úsala antes de proponer o reservar una hora.",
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
      "Reserva una cita para la persona que escribe. Llámala en cuanto elija una hora concreta, sin pedirle tú la confirmación antes: la primera vez la herramienta no reserva y te dice que confirmes; si en su siguiente mensaje dice que sí, vuelve a llamarla igual. Usa el «empieza» y el «recurso_id» exactos que devolvió buscar_huecos.",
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
    description: "Reserva una plaza en una clase para la persona que escribe. Llámala en cuanto elija una clase, sin pedirle tú la confirmación antes: la primera vez la herramienta no reserva y te dice que confirmes; si en su siguiente mensaje dice que sí, vuelve a llamarla igual. Usa el «sesion_id» de ver_clases.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { sesion_id: { type: "integer" } },
      required: ["sesion_id"],
      additionalProperties: false,
    },
  },
];

/**
 * Lo que una herramienta necesita saber del turno. «propuesta» es la reserva que
 * el asistente propuso en el turno anterior: solo esa se puede hacer ahora, así
 * que la persona ha tenido que contestar en medio. En cada turno se hace como
 * mucho una reserva.
 */
export type Contexto = {
  negocio: FichaNegocio;
  usuario: Perfil | null;
  propuesta?: string | null;
  /** Por dónde escribe: se guarda en la reserva como su origen. Por defecto, el chat de la web. */
  canal?: Canal;
  turno?: { nuevaPropuesta: string | null; reservas: string[] };
};

/** Clave de una reserva, para comparar la propuesta con lo que se pide reservar. */
export function claveReserva(nombre: string, datos: Record<string, unknown>): string {
  return nombre === "reservar_plaza"
    ? JSON.stringify(["plaza", Number(datos.sesion_id)])
    : JSON.stringify(["cita", Number(datos.servicio_id), new Date(String(datos.empieza ?? "")).getTime(), Number(datos.recurso_id)]);
}

const horaLocal = (instante: string, zona: string) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(
    new Date(instante),
  );

/** Ejecuta una herramienta y devuelve lo que se le contesta a Claude (JSON). Lanza un Error si la petición no vale. */
export async function ejecutarHerramienta(nombre: string, entrada: unknown, contexto: Contexto): Promise<unknown> {
  const { negocio, usuario } = contexto;
  const turno = contexto.turno ?? { nuevaPropuesta: null, reservas: [] };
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
        huecos: huecos.slice(0, 40).map((h) => ({ cuando: horaLocal(h.empieza, negocio.zona_horaria), empieza: h.empieza, recurso_id: h.recurso_id, profesional: h.recurso, ...(h.puesto ? { puesto: h.puesto } : {}) })),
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
        // Se le manda a la página de reservar (con el servicio y el día, si es una cita), pasando antes por entrar.
        const servicio = negocio.servicios.find((s) => s.id === datos.servicio_id);
        const empieza = Date.parse(String(datos.empieza ?? ""));
        const destino =
          nombre === "reservar_cita" && servicio && !Number.isNaN(empieza)
            ? `${paraReservar}?servicio=${servicio.id}&dia=${fechaEn(negocio.zona_horaria, new Date(empieza))}`
            : nombre === "reservar_plaza"
              ? `${paraReservar}?clases=1`
              : `/n/${negocio.slug}`;
        return { hecho: false, motivo: "Tiene que entrar en su cuenta en la web para reservar.", enlace: `/login?volver=${encodeURIComponent(destino)}` };
      }
      if (turno.reservas.length) throw new Error("Ya has hecho una reserva en este turno. Cuéntaselo a la persona antes de hacer otra.");
      const supabase = await crearClienteServidor();

      // Primero se comprueba qué es y si se puede hacer desde aquí.
      let resumen: string;
      if (nombre === "reservar_cita") {
        const servicio = servicioDe(datos.servicio_id);
        const empieza = String(datos.empieza ?? "");
        if (Number.isNaN(Date.parse(empieza))) throw new Error("«empieza» tiene que ser el instante que devolvió buscar_huecos.");
        // Lo que se paga al reservar se termina en la web, con Stripe: aquí no se aparta el hueco.
        if (servicio.cobro !== "local") {
          const dia = fechaEn(negocio.zona_horaria, new Date(empieza));
          return { hecho: false, motivo: "Este servicio se paga con tarjeta al reservar; se termina en la web.", enlace: `${paraReservar}?servicio=${servicio.id}&dia=${dia}` };
        }
        resumen = `${servicio.nombre}, ${horaLocal(empieza, negocio.zona_horaria)}`;
      } else {
        const clase = (await sesionesConPlazas(negocio.id, 14)).find((s) => s.id === Number(datos.sesion_id));
        if (!clase) throw new Error("Esa clase no existe o ya ha pasado. Usa un sesion_id de ver_clases.");
        if (servicioDe(clase.servicio_id).cobro !== "local") {
          return { hecho: false, motivo: "Esta clase se paga con tarjeta al reservar; se termina en la web.", enlace: `${paraReservar}?clases=1` };
        }
        resumen = `${clase.servicio}, ${horaLocal(clase.empieza, negocio.zona_horaria)}`;
      }

      // Sin confirmar en el turno anterior, solo se apunta como propuesta.
      const clave = claveReserva(nombre, datos);
      if (contexto.propuesta !== clave) {
        turno.nuevaPropuesta = clave;
        return {
          hecho: false,
          falta_confirmar: true,
          motivo: `Todavía no está reservado. Pregunta a la persona si confirma (${resumen}) y, si dice que sí en su próximo mensaje, vuelve a llamar a esta herramienta con los mismos datos.`,
        };
      }

      const { data, error } =
        nombre === "reservar_cita"
          ? await supabase.rpc("reservar_cita", { p_servicio: Number(datos.servicio_id), p_empieza: String(datos.empieza), p_recurso: Number(datos.recurso_id), p_origen: contexto.canal === "simulador" || contexto.canal === "whatsapp" ? contexto.canal : "asistente" })
          : await supabase.rpc("reservar_plaza", { p_sesion: Number(datos.sesion_id) });
      const codigo = error ? "fallo" : String(data);
      if (codigo.startsWith("pagar:")) {
        // El negocio ha cambiado el cobro entre medias: se suelta el hueco y se manda a la web a pagar.
        await supabase.rpc("soltar_reserva_sin_pagar", { p_pago: Number(codigo.slice("pagar:".length)) });
        return { hecho: false, motivo: "Ahora se paga con tarjeta al reservar; se termina en la web.", enlace: paraReservar };
      }
      if (codigo !== "ok") return { hecho: false, motivo: mensajeReserva(codigo) };
      turno.reservas.push(resumen);
      return { hecho: true, reserva: resumen, enlace: "/panel/reservas" };
    }

    default:
      throw new Error(`No existe la herramienta ${nombre}.`);
  }
}

// ---------------------------------------------------------------------------
// Conversación
// ---------------------------------------------------------------------------

export type ResultadoAsistente =
  | { ok: true; conversacion: string; respuesta: string }
  | { ok: false; error: "no_disponible" | "limite_conversacion" | "limite_diario" | "ocupado" | "fallo" };

type Apartado = { estado: string; conversacion: string | null; mensajes: Mensaje[] | null; propuesta: string | null };

/** Texto de las respuestas de Claude en una lista de bloques. */
export function textoDe(bloques: Bloque[]): string {
  return bloques
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n\n")
    .trim();
}

/**
 * Si otro modelo ha seguido la respuesta (bloque «fallback»), lo de antes del
 * último salto no se ejecuta ni se reenvía salvo el texto: así lo pide la API
 * (guía «refusals and fallback», continuing the conversation).
 */
export function limpiarFallback(bloques: Bloque[]): Bloque[] {
  const ultimo = bloques.findLastIndex((b) => b.type === "fallback");
  if (ultimo < 0) return bloques;
  return bloques.filter((b, i) => i >= ultimo || b.type === "text" || b.type === "fallback");
}

/** Un turno se puede guardar tal cual si Claude terminó de hablar y no dejó herramientas a medias. */
export function turnoCompleto(mensaje: Pick<Anthropic.Beta.Messages.BetaMessage, "stop_reason">, bloques: Bloque[]): boolean {
  return (
    (mensaje.stop_reason === "end_turn" || mensaje.stop_reason === "stop_sequence") &&
    bloques.length > 0 &&
    !bloques.some((b) => b.type === "tool_use") &&
    textoDe(bloques).length > 0
  );
}

/** Una pregunta de la persona: aparta el cupo, la manda a Claude, ejecuta sus herramientas y guarda la conversación. */
export async function preguntarAsistente(opciones: {
  negocio: FichaNegocio;
  usuario: Perfil | null;
  visitante: string;
  ip: string;
  conversacion: string | null;
  texto: string;
  canal?: Canal;
}): Promise<ResultadoAsistente> {
  const { negocio, usuario, visitante, ip, texto } = opciones;
  const canal = opciones.canal ?? "web";
  if (!asistenteConfigurado()) return { ok: false, error: "no_disponible" };
  const db = crearClienteServicio();

  // Cupo apartado en la base de datos antes de gastar nada (ver apartar_pregunta).
  const { data: apartado, error: errorApartar } = await db
    .rpc("apartar_pregunta", {
      p_negocio: negocio.id,
      p_conversacion: opciones.conversacion && /^[0-9a-f-]{36}$/.test(opciones.conversacion) ? opciones.conversacion : null,
      p_visitante: visitante,
      p_ip: ip,
      p_usuario: usuario?.id ?? null,
      p_por_conversacion: LIMITES.porConversacion,
      p_por_visitante: LIMITES.porVisitante,
      p_por_ip: LIMITES.porIp,
      p_total: limiteDiario(),
    })
    .single<Apartado>();
  if (errorApartar || !apartado) {
    console.error("No se ha podido apartar la pregunta", errorApartar);
    return { ok: false, error: "fallo" };
  }
  if (apartado.estado !== "ok" || !apartado.conversacion) {
    const error = apartado.estado === "ocupado" || apartado.estado === "limite_conversacion" ? apartado.estado : "limite_diario";
    return { ok: false, error };
  }
  const id = apartado.conversacion;
  const anteriores: Mensaje[] = apartado.mensajes ?? [];

  const mensajes: Mensaje[] = [...anteriores, { role: "user", content: texto }];
  const system: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
    { type: "text", text: instruccionesAsistente(negocio), cache_control: { type: "ephemeral" } },
    { type: "text", text: contextoAhora(negocio.zona_horaria, Boolean(usuario), new Date(), canal) },
  ];
  const turno: NonNullable<Contexto["turno"]> = { nuevaPropuesta: null, reservas: [] };

  let completo = false;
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
      const bloques = limpiarFallback(mensaje.content);

      if (turnoCompleto(mensaje, bloques)) {
        mensajes.push({ role: "assistant", content: bloques });
        completo = true;
        break;
      }
      if (mensaje.stop_reason !== "tool_use") break; // rechazo, respuesta vacía o cortada: no se guarda

      const llamadas = bloques.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
      if (!llamadas.length) break;
      mensajes.push({ role: "assistant", content: bloques });
      // Una detrás de otra: así nunca se hacen dos reservas a la vez.
      const resultados: ResultadoHerramienta[] = [];
      for (const llamada of llamadas) {
        try {
          const salida = await ejecutarHerramienta(llamada.name, llamada.input, { negocio, usuario, propuesta: apartado.propuesta, turno, canal });
          resultados.push({ type: "tool_result", tool_use_id: llamada.id, content: JSON.stringify(salida) });
        } catch (error) {
          const motivo = error instanceof Error ? error.message : "No se ha podido hacer.";
          resultados.push({ type: "tool_result", tool_use_id: llamada.id, content: motivo, is_error: true });
        }
      }
      mensajes.push({ role: "user", content: resultados });
    }
  } catch (error) {
    console.error("Fallo al hablar con Claude", error);
  }

  // Si el turno no terminó bien, se guarda solo la pregunta y una respuesta fija
  // (el historial tiene que seguir siendo válido para la API). Si se llegó a
  // reservar, la respuesta lo dice.
  let respuesta: string;
  let guardar: Mensaje[];
  if (completo) {
    respuesta = textoDe(mensajes[mensajes.length - 1].content as Bloque[]);
    guardar = mensajes;
  } else {
    respuesta = turno.reservas.length
      ? `Hecho: he reservado ${turno.reservas.join(" y ")}. La tienes en [Mis reservas](/panel/reservas).`
      : "Perdona, no he podido responder a eso. ¿Me lo preguntas de otra forma?";
    guardar = [...anteriores, { role: "user", content: texto }, { role: "assistant", content: respuesta }];
  }

  const { error } = await db
    .from("conversaciones_asistente")
    .update({
      mensajes: guardar,
      en_curso_desde: null,
      // Si en este turno se reservó, la propuesta ya no vale; si se propuso otra, queda esa.
      propuesta: turno.reservas.length ? null : turno.nuevaPropuesta,
      actualizada: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) console.error("No se ha podido guardar la conversación", error);

  return { ok: true, conversacion: id, respuesta };
}
