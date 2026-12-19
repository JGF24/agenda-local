"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { LIMITES } from "@/lib/asistente-instrucciones";

/**
 * Simulador de WhatsApp: un móvil con un chat al estilo de WhatsApp que habla
 * con el mismo asistente (/api/asistente con canal «simulador»). Las respuestas
 * llegan tal como las vería WhatsApp: negritas con *asteriscos* y enlaces
 * escritos como direcciones.
 */

type Linea = { de: "persona" | "negocio"; texto: string; hora: string; error?: boolean };

const ERRORES: Record<string, string> = {
  no_disponible: "El asistente no está disponible ahora mismo.",
  limite_conversacion: "Esta conversación ha llegado a su límite. Empieza otra.",
  limite_diario: "Por hoy se han acabado las preguntas al asistente de la demo. Vuelve mañana.",
  ocupado: "Espera a la respuesta anterior antes de escribir otra vez.",
};

const SUGERENCIAS = ["¿Qué horario tenéis?", "¿Cuánto cuesta?", "¿Tenéis hueco mañana?"];

const horaAhora = () => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(new Date());

export function SimuladorWhatsapp({ slug, nombre, saludo }: { slug: string; nombre: string; saludo: string }) {
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [conversacion, setConversacion] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const final = useRef<HTMLDivElement>(null);

  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [lineas, esperando]);

  async function enviar(evento?: FormEvent, sugerencia?: string) {
    evento?.preventDefault();
    const mensaje = (sugerencia ?? texto).trim();
    if (!mensaje || esperando) return;
    setTexto("");
    setLineas((l) => [...l, { de: "persona", texto: mensaje, hora: horaAhora() }]);
    setEsperando(true);
    try {
      const respuesta = await fetch("/api/asistente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, conversacion, mensaje, canal: "simulador" }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { conversacion?: string; respuesta?: string; error?: string };
      if (respuesta.ok && datos.respuesta && datos.conversacion) {
        setConversacion(datos.conversacion);
        setLineas((l) => [...l, { de: "negocio", texto: datos.respuesta!, hora: horaAhora() }]);
      } else {
        const aviso = ERRORES[datos.error ?? ""] ?? "No he podido responder. Inténtalo otra vez.";
        setLineas((l) => [...l, { de: "negocio", texto: aviso, hora: horaAhora(), error: true }]);
      }
    } catch {
      setLineas((l) => [...l, { de: "negocio", texto: "No hay conexión. Inténtalo otra vez.", hora: horaAhora(), error: true }]);
    } finally {
      setEsperando(false);
    }
  }

  function empezarOtra() {
    setConversacion(null);
    setLineas([]);
  }

  return (
    <div className="mx-auto w-full max-w-[24rem] rounded-[2.75rem] bg-neutral-900 p-3 shadow-2xl ring-1 ring-black/20">
      <section
        aria-label={`Chat de WhatsApp simulado con ${nombre}`}
        className="flex h-[min(46rem,calc(100dvh-7rem))] flex-col overflow-hidden rounded-[2.1rem] bg-[#efeae2]"
      >
        <header className="flex items-center gap-3 bg-[#0b6b5c] px-4 pt-5 pb-3 text-white">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white/20 text-lg font-bold">
            {nombre.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{nombre}</p>
            <p className="text-xs text-white/80" aria-live="polite">
              {esperando ? "escribiendo…" : "Cuenta de empresa · asistente con IA"}
            </p>
          </div>
          {lineas.length ? (
            <button type="button" onClick={empezarOtra} className="rounded-full px-2 py-1 text-xs text-white/85 hover:bg-white/10">
              Vaciar
            </button>
          ) : null}
        </header>

        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-4 text-[0.9rem] leading-snug" aria-live="polite">
          <p className="mx-auto w-fit rounded-lg bg-[#fff5c4] px-3 py-1.5 text-center text-xs text-neutral-700 shadow-sm">
            Simulador. Así contestaría el asistente si {nombre} lo conecta a su WhatsApp.
          </p>
          <Burbuja de="negocio" texto={saludo} hora="" />
          {lineas.map((l, i) => (
            <Burbuja key={i} {...l} />
          ))}
          {esperando ? (
            <div className="flex">
              <span className="rounded-lg rounded-tl-none bg-white px-3 py-2 text-neutral-500 shadow-sm">
                <span className="animate-pulse">● ● ●</span>
              </span>
            </div>
          ) : null}
          {!lineas.length && !esperando ? (
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {SUGERENCIAS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void enviar(undefined, s)}
                  className="rounded-full border border-[#0b6b5c]/30 bg-white px-3 py-1.5 text-xs text-[#0b6b5c] shadow-sm hover:bg-[#f6fffb]"
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          <div ref={final} />
        </div>

        <form onSubmit={enviar} className="flex items-end gap-2 bg-[#efeae2] px-2 pt-1 pb-4">
          <label htmlFor="simulador-texto" className="sr-only">
            Mensaje
          </label>
          <textarea
            id="simulador-texto"
            rows={1}
            maxLength={LIMITES.caracteres}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void enviar();
              }
            }}
            placeholder="Mensaje"
            className="max-h-28 min-h-11 flex-1 resize-none rounded-3xl bg-white px-4 py-2.5 text-[0.95rem] text-neutral-900 shadow-sm outline-none placeholder:text-neutral-400"
          />
          <button
            type="submit"
            disabled={esperando || !texto.trim()}
            aria-label="Enviar"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[#0b6b5c] text-white shadow-sm transition hover:bg-[#0a5c4f] disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" aria-hidden className="size-5 fill-current">
              <path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12l-11.5 1.9z" />
            </svg>
          </button>
        </form>
      </section>
    </div>
  );
}

function Burbuja({ de, texto, hora, error }: Linea) {
  const propia = de === "persona";
  return (
    <div className={`flex ${propia ? "justify-end" : "justify-start"}`}>
      <div
        className={`relative max-w-[85%] rounded-lg px-2.5 pt-1.5 pb-1 whitespace-pre-line shadow-sm ${
          propia ? "rounded-tr-none bg-[#d9fdd3] text-neutral-900" : `rounded-tl-none bg-white ${error ? "text-neutral-500 italic" : "text-neutral-900"}`
        }`}
      >
        <span>{propia ? texto : formatoWhatsapp(texto)}</span>
        {hora ? (
          <span className="float-right mt-1.5 ml-3 text-[0.68rem] text-neutral-500">
            {hora}
            {propia ? <span className="ml-1 text-[#53bdeb]">✓✓</span> : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Pinta *negritas* y convierte en enlace las direcciones de esta misma web; las demás se quedan como texto. */
function formatoWhatsapp(texto: string): ReactNode[] {
  const piezas: ReactNode[] = [];
  const patron = /(https?:\/\/[^\s]+)|\*([^*\n]+)\*/g;
  let desde = 0;
  for (const m of texto.matchAll(patron)) {
    const inicio = m.index ?? 0;
    if (inicio > desde) piezas.push(texto.slice(desde, inicio));
    if (m[1]) {
      const direccion = m[1].replace(/[.,;:)]+$/, "");
      const resto = m[1].slice(direccion.length);
      piezas.push(
        esDeEstaWeb(direccion) ? (
          <a key={inicio} href={direccion} className="break-all text-[#027eb5] underline underline-offset-2">
            {direccion}
          </a>
        ) : (
          direccion
        ),
      );
      if (resto) piezas.push(resto);
    } else {
      piezas.push(<strong key={inicio}>{m[2]}</strong>);
    }
    desde = inicio + m[0].length;
  }
  if (desde < texto.length) piezas.push(texto.slice(desde));
  return piezas;
}

function esDeEstaWeb(direccion: string): boolean {
  try {
    return typeof window !== "undefined" && new URL(direccion).origin === window.location.origin;
  } catch {
    return false;
  }
}
