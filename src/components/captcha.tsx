"use client";

import { useEffect, useRef } from "react";

/**
 * Captcha de Cloudflare Turnstile para los formularios de entrar, registrarse y
 * la demo. Solo aparece si hay NEXT_PUBLIC_TURNSTILE_SITE_KEY; sin ella los
 * formularios funcionan igual que siempre.
 *
 * Turnstile mete en el formulario un campo oculto «cf-turnstile-response» con
 * el token. La acción del servidor se lo pasa a Supabase (captchaToken), que es
 * quien lo comprueba con la clave secreta, configurada en Supabase
 * (Authentication → Attack Protection). La mayoría de la gente no ve nada:
 * solo sale una casilla si Cloudflare tiene dudas.
 *
 * Cada token vale una sola vez: tras un intento fallido, cambia `key` para que
 * se genere otro.
 */

export const CLAVE_TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (contenedor: HTMLElement, opciones: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let cargando: Promise<Turnstile> | null = null;

function cargarTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  cargando ??= new Promise((resolver, rechazar) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolver(window.turnstile) : rechazar(new Error("Turnstile no ha cargado")));
    script.onerror = () => {
      cargando = null;
      rechazar(new Error("Turnstile no ha cargado"));
    };
    document.head.appendChild(script);
  });
  return cargando;
}

export function Captcha() {
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!CLAVE_TURNSTILE || !contenedor.current) return;
    let id: string | null = null;
    let activo = true;
    cargarTurnstile()
      .then((turnstile) => {
        if (activo && contenedor.current) {
          id = turnstile.render(contenedor.current, { sitekey: CLAVE_TURNSTILE, appearance: "interaction-only", language: "es" });
        }
      })
      .catch(() => {
        // Sin captcha el envío fallará en Supabase y el formulario lo dirá.
      });
    return () => {
      activo = false;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, []);

  if (!CLAVE_TURNSTILE) return null;
  return <div ref={contenedor} />;
}
