import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { preguntarAsistente } from "@/lib/asistente";
import { aWhatsapp, LIMITES, redIp } from "@/lib/asistente-instrucciones";
import { obtenerUsuario } from "@/lib/auth";
import { fichaNegocio } from "@/lib/datos";

/**
 * POST /api/asistente  { slug, conversacion?, mensaje, canal? }
 * Devuelve { conversacion, respuesta } o { error }.
 * Con canal «simulador» (el simulador de WhatsApp) la respuesta llega como la
 * vería WhatsApp: enlaces escritos como direcciones y negritas con un asterisco.
 * El navegador se identifica con la cookie «al_visitante» (aleatoria) para los límites de uso.
 */

const COOKIE = "al_visitante";

const esquema = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,60}$/),
  conversacion: z.string().uuid().nullish(),
  mensaje: z.string().trim().min(1).max(LIMITES.caracteres),
  canal: z.enum(["web", "simulador"]).default("web"),
});

/**
 * Huella de la IP para los límites, sin guardar la IP: HMAC-SHA-256 con un
 * secreto del servidor. Las IPv6 se agrupan por su /64 (lo que suele tener una
 * misma casa), para que cambiar de dirección dentro de ella no salte el límite.
 */
async function huella(ip: string): Promise<string> {
  if (!ip) return "";
  const secreto = process.env.SUPABASE_SECRET_KEY ?? "";
  const clave = await crypto.subtle.importKey("raw", new TextEncoder().encode(`asistente:${secreto}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, new TextEncoder().encode(redIp(ip))));
  return Array.from(firma, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function POST(request: NextRequest) {
  // Solo desde esta misma web.
  const origen = request.headers.get("origin");
  if (!origen || origen !== request.nextUrl.origin) return NextResponse.json({ error: "origen" }, { status: 403 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return NextResponse.json({ error: "datos" }, { status: 415 });

  const revisado = esquema.safeParse(await request.json().catch(() => null));
  if (!revisado.success) return NextResponse.json({ error: "datos" }, { status: 400 });
  const { slug, conversacion, mensaje, canal } = revisado.data;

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
    canal,
  });

  if (!resultado.ok) {
    const estado = { no_disponible: 503, limite_conversacion: 429, limite_diario: 429, ocupado: 409, fallo: 502 }[resultado.error];
    return NextResponse.json({ error: resultado.error }, { status: estado });
  }
  const respuesta = canal === "simulador" ? aWhatsapp(resultado.respuesta, request.nextUrl.origin) : resultado.respuesta;
  return NextResponse.json({ conversacion: resultado.conversacion, respuesta });
}
