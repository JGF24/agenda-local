import { fichaNegocio } from "@/lib/datos";
import { textoLlms } from "@/lib/visibilidad";

/** /n/<negocio>/llms.txt: el negocio resumido en Markdown, para asistentes de IA. */
export async function GET(_request: Request, { params }: RouteContext<"/n/[slug]/llms.txt">) {
  const negocio = await fichaNegocio((await params).slug);
  if (!negocio) return new Response("No existe", { status: 404 });
  return new Response(textoLlms(negocio), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      ...(negocio.demo ? { "X-Robots-Tag": "noindex" } : {}),
    },
  });
}
