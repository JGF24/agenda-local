"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LIMITES, trocearRespuesta } from "@/lib/asistente-instrucciones";

/**
 * Chat del asistente con IA en la web de un negocio: un botón abajo a la
 * derecha que abre la conversación. Habla con /api/asistente.
 */

type Linea = { de: "persona" | "asistente"; texto: string; error?: boolean };

const ERRORES: Record<string, string> = {
  no_disponible: "El asistente no está disponible ahora mismo.",
  limite_conversacion: "Esta conversación ha llegado a su límite. Empieza otra con el botón de arriba.",
  limite_diario: "Por hoy se han acabado las preguntas al asistente de la demo. Vuelve mañana.",
  ocupado: "Espera a la respuesta anterior antes de escribir otra vez.",
};

export function Asistente({ slug, nombre }: { slug: string; nombre: string }) {
  const clave = `asistente:${slug}`;
  const [abierto, setAbierto] = useState(false);
  // La conversación sigue al cambiar de página dentro de la web del negocio.
  // (Las líneas solo se pintan con el chat abierto, así que no chocan con lo que pinta el servidor.)
  const [guardada] = useState(() => leerGuardada(clave));
  const [lineas, setLineas] = useState<Linea[]>(guardada?.lineas ?? []);
  const [conversacion, setConversacion] = useState<string | null>(guardada?.conversacion ?? null);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const final = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!conversacion) return;
    try {
      sessionStorage.setItem(clave, JSON.stringify({ conversacion, lineas }));
    } catch {}
  }, [clave, conversacion, lineas]);

  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [lineas, esperando, abierto]);

  useEffect(() => {
    if (abierto) entrada.current?.focus();
  }, [abierto]);

  function empezarOtra() {
    setConversacion(null);
    setLineas([]);
    try {
      sessionStorage.removeItem(clave);
    } catch {}
  }

  async function enviar(evento?: FormEvent) {
    evento?.preventDefault();
    const mensaje = texto.trim();
    if (!mensaje || esperando) return;
    setTexto("");
    setLineas((l) => [...l, { de: "persona", texto: mensaje }]);
    setEsperando(true);
    try {
      const respuesta = await fetch("/api/asistente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug, conversacion, mensaje }),
      });
      const datos = (await respuesta.json().catch(() => ({}))) as { conversacion?: string; respuesta?: string; error?: string };
      if (respuesta.ok && datos.respuesta && datos.conversacion) {
        setConversacion(datos.conversacion);
        setLineas((l) => [...l, { de: "asistente", texto: datos.respuesta! }]);
      } else {
        setLineas((l) => [...l, { de: "asistente", texto: ERRORES[datos.error ?? ""] ?? "No he podido responder. Inténtalo otra vez.", error: true }]);
      }
    } catch {
      setLineas((l) => [...l, { de: "asistente", texto: "No hay conexión. Inténtalo otra vez.", error: true }]);
    } finally {
      setEsperando(false);
    }
  }

  return (
    <div className="fixed right-4 bottom-4 z-20 flex flex-col items-end gap-3">
      {abierto ? (
        <section
          aria-label={`Asistente de ${nombre}`}
          className="flex h-[min(34rem,calc(100dvh-6rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[var(--n-borde)] bg-[var(--n-fondo)] shadow-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-[var(--n-borde)] bg-[var(--n-superficie)] px-4 py-3">
            <div>
              <p className="font-semibold">Asistente de {nombre}</p>
              <p className="text-xs text-[var(--n-suave)]">Con IA. Puede equivocarse: confirma lo importante.</p>
            </div>
            <div className="flex items-center gap-1">
              {lineas.length ? (
                <button type="button" onClick={empezarOtra} className="rounded-full px-2 py-1 text-xs text-[var(--n-suave)] hover:text-[var(--n-texto)]">
                  Nueva
                </button>
              ) : null}
              <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar el asistente" className="rounded-full px-2 py-1 text-lg leading-none text-[var(--n-suave)] hover:text-[var(--n-texto)]">
                ×
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm" aria-live="polite">
            <Burbuja de="asistente" texto={`¡Hola! Soy el asistente de ${nombre}. Pregúntame por servicios, precios u horario, o dime qué quieres reservar y busco hueco.`} />
            {lineas.map((l, i) => (
              <Burbuja key={i} {...l} />
            ))}
            {esperando ? <p className="text-[var(--n-suave)]">Escribiendo…</p> : null}
            <div ref={final} />
          </div>

          <form onSubmit={enviar} className="flex items-end gap-2 border-t border-[var(--n-borde)] p-3">
            <label htmlFor="asistente-texto" className="sr-only">
              Tu mensaje
            </label>
            <textarea
              id="asistente-texto"
              ref={entrada}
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
              placeholder="Escribe tu pregunta…"
              className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-[var(--n-borde)] bg-[var(--n-fondo)] px-3 py-2 text-sm outline-none focus:border-[var(--n-primario)]"
            />
            <button
              type="submit"
              disabled={esperando || !texto.trim()}
              className="rounded-full bg-[var(--n-primario)] px-4 py-2 text-sm font-semibold text-[var(--n-sobre-primario)] transition hover:opacity-90 disabled:opacity-50"
            >
              Enviar
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="rounded-full bg-[var(--n-primario)] px-5 py-3 text-sm font-semibold text-[var(--n-sobre-primario)] shadow-lg transition hover:opacity-90"
      >
        {abierto ? "Cerrar" : "Pregunta al asistente"}
      </button>
    </div>
  );
}

function leerGuardada(clave: string): { conversacion: string; lineas: Linea[] } | null {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(sessionStorage.getItem(clave) ?? "null") as { conversacion: string; lineas: Linea[] } | null;
  } catch {
    // Sin sessionStorage (modo privado estricto): se empieza de cero.
    return null;
  }
}

function Burbuja({ de, texto, error }: Linea) {
  const propia = de === "persona";
  return (
    <div className={`flex ${propia ? "justify-end" : "justify-start"}`}>
      <p
        className={`max-w-[85%] rounded-2xl px-3 py-2 whitespace-pre-line ${
          propia
            ? "bg-[var(--n-primario)] text-[var(--n-sobre-primario)]"
            : error
              ? "border border-[var(--n-borde)] text-[var(--n-suave)]"
              : "bg-[var(--n-superficie)]"
        }`}
      >
        {propia
          ? texto
          : trocearRespuesta(texto).map((t, i) =>
              t.tipo === "enlace" ? (
                <Link key={i} href={t.ruta} className="font-semibold underline underline-offset-2">
                  {t.texto}
                </Link>
              ) : (
                <span key={i}>{t.texto}</span>
              ),
            )}
      </p>
    </div>
  );
}
