import { connection } from "next/server";
import { negociosPublicados } from "@/lib/datos";
import { NOMBRE_SECTOR } from "@/lib/tipos";
import { sitioUrl } from "@/lib/visibilidad";

/** /llms.txt: qué es Agenda Local y qué negocios tiene, para asistentes de IA. */
export async function GET() {
  await connection(); // Se lee en cada visita: los negocios cambian.
  const sitio = sitioUrl();
  const negocios = await negociosPublicados();
  const texto = [
    "# Agenda Local",
    "",
    "> Plataforma para negocios locales: web propia, reservas online, cobros, clientes y un asistente con IA (en la web y por WhatsApp).",
    "",
    "Los negocios marcados como demo son ficticios y no existen.",
    "",
    "## Negocios",
    ...negocios.map((n) => `- [${n.nombre}](${sitio}/n/${n.slug}/llms.txt): ${NOMBRE_SECTOR[n.sector]}${n.ciudad ? ` en ${n.ciudad}` : ""}. ${n.descripcion}`),
    "",
  ].join("\n");
  return new Response(texto, { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
