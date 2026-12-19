import type { MetadataRoute } from "next";
import { sitioUrl } from "@/lib/visibilidad";

/**
 * robots.txt: las webs de los negocios se pueden leer (Google, Bing y los
 * buscadores de ChatGPT, Claude, Perplexity...). El panel, la API y las
 * páginas de cuenta, no.
 */
export default function robots(): MetadataRoute.Robots {
  const privado = ["/panel", "/api/", "/login", "/registro", "/pagos"];
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: privado },
      // Buscadores de asistentes de IA: se nombran para dejar claro que pueden entrar.
      { userAgent: ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"], allow: "/", disallow: privado },
    ],
    sitemap: `${sitioUrl()}/sitemap.xml`,
  };
}
