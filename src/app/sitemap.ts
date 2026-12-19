import { connection } from "next/server";
import type { MetadataRoute } from "next";
import { negociosPublicados } from "@/lib/datos";
import { sitioUrl } from "@/lib/visibilidad";

/** sitemap.xml: la portada y la web y la página de reservas de cada negocio real (los de la demo no se indexan). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // Se lee en cada visita: los negocios cambian.
  const sitio = sitioUrl();
  const todos = await negociosPublicados();
  const demo = new Set((await negociosPublicados({ soloDemo: true })).map((n) => n.id));
  const reales = todos.filter((n) => !demo.has(n.id));
  return [
    { url: sitio, changeFrequency: "weekly", priority: 1 },
    ...reales.flatMap((n) => [
      { url: `${sitio}/n/${n.slug}`, changeFrequency: "weekly" as const, priority: 0.8 },
      { url: `${sitio}/n/${n.slug}/reservar`, changeFrequency: "daily" as const, priority: 0.6 },
    ]),
  ];
}
