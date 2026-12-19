import { after, NextResponse, type NextRequest } from "next/server";
import { contestarMensaje, firmaValida, mensajesDeTexto, whatsappConfigurado } from "@/lib/whatsapp";

/**
 * Webhook de WhatsApp Cloud (Meta). Ver src/lib/whatsapp.ts.
 *
 * GET: Meta comprueba el webhook al darlo de alta (hub.verify_token).
 * POST: llega un aviso firmado. Se contesta 200 enseguida y el asistente
 * responde después, para que Meta no reenvíe el aviso mientras Claude piensa.
 */

export async function GET(request: NextRequest) {
  if (!whatsappConfigurado()) return new NextResponse("No configurado", { status: 503 });
  const p = request.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("No", { status: 403 });
}

export async function POST(request: NextRequest) {
  if (!whatsappConfigurado()) return new NextResponse(null, { status: 503 });
  const cuerpo = await request.text();
  if (!(await firmaValida(cuerpo, request.headers.get("x-hub-signature-256"), process.env.WHATSAPP_APP_SECRET ?? ""))) {
    return new NextResponse(null, { status: 401 });
  }
  let aviso: unknown = null;
  try {
    aviso = JSON.parse(cuerpo);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const mensajes = mensajesDeTexto(aviso).slice(0, 5);
  const base = request.nextUrl.origin;
  after(async () => {
    for (const mensaje of mensajes) {
      try {
        await contestarMensaje(mensaje, base);
      } catch (error) {
        console.error("No se ha podido contestar por WhatsApp", error);
      }
    }
  });
  return new NextResponse(null, { status: 200 });
}
