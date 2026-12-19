import type { NextConfig } from "next";

/**
 * Cabeceras de seguridad para todas las páginas:
 *   · nadie puede meter la web dentro de un iframe de otra (clickjacking),
 *   · el navegador no adivina tipos de archivo,
 *   · al salir a otra web solo se manda el dominio, no la ruta,
 *   · ni cámara, ni micrófono, ni ubicación.
 *   · y siempre por HTTPS (HSTS), también con un dominio propio.
 */
const CABECERAS_SEGURIDAD = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
];

const nextConfig: NextConfig = {
  // Sin «x-powered-by: Next.js».
  poweredByHeader: false,
  headers() {
    return [{ source: "/:path*", headers: CABECERAS_SEGURIDAD }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
