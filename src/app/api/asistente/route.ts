import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { preguntarAsistente } from "@/lib/asistente";
import { LIMITES } from "@/lib/asistente-instrucciones";
import { obtenerUsuario } from "@/lib/auth";
import { fichaNegocio } from "@/lib/datos";

/**
 * POST /api/asistente  { slug, conversacion?, mensaje }
 * Devuelve { conversacion, respuesta, restantes } o { error }.
 * El navegador se identifica con la cookie «al_visitante» (aleatoria) para los límites de uso.
 */

const COOKIE = "al_visitante";

const esquema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
  conversacion: z.string().uuid().nullish(),
  mensaje: z.string().trim().min(1).max(LIMITES.caracteres),
});

/** Huella de la IP: sha-256 en hexadecimal, para no guardar la IP tal cual. */
async function huella(ip: string): Promise<string> {
  if (!ip) return "";
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`agenda-local:${ip}`)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function POST(request: NextRequest) {
  // Solo desde esta misma web.
  const origen = request.headers.get("origin");
  if (origen && origen !== request.nextUrl.origin) return NextResponse.json({ error: "origen" }, { status: 403 });

  const revisado = esquema.safeParse(await request.json().catch(() => null));
  if (!revisado.success) return NextResponse.json({ error: "datos" }, { status: 400 });
  const { slug, conversacion, mensaje } = revisado.data;

  const negocio = await fichaNegocio(slug);
  if (!negocio) return NextResponse.json({ error: "no_existe" }, { status: 404 });

  const almacen = await cookies();
  let visitante = almacen.get(COOKIE)?.value ?? "";
  if (!/^[0-9a-f-]{36}$/.test(visitante)) {
    visitante = crypto.randomUUID();
    almacen.set(COOKIE, visitante, { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 365 });
  }
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";

  const resultado = await preguntarAsistente({
    negocio,
    usuario: await obtenerUsuario(),
    visitante,
    ip: await huella(ip),
    conversacion: conversacion ?? null,
    texto: mensaje,
  });

  if (!resultado.ok) {
    const estado = { no_disponible: 503, limite_conversacion: 429, limite_diario: 429, ocupado: 409, fallo: 502 }[resultado.error];
    return NextResponse.json({ error: resultado.error }, { status: estado });
  }
  return NextResponse.json({ conversacion: resultado.conversacion, respuesta: resultado.respuesta, restantes: resultado.restantes });
}
