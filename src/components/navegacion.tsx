"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type Enlace = { href: string; texto: string };

/** Menú del panel. Marca con el color de la marca la sección en la que estás. */
export function Menu({ enlaces }: { enlaces: Enlace[] }) {
  const ruta = usePathname();
  return (
    <nav aria-label="Secciones del panel" className="flex gap-1 overflow-x-auto">
      {enlaces.map(({ href, texto }) => {
        // «Mis negocios» se queda marcado también dentro de cada negocio, salvo en «Mis reservas».
        const activo = href === "/panel" ? !ruta.startsWith("/panel/reservas") : ruta.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={activo ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
              activo ? "bg-marca/15 text-marca" : "text-suave hover:text-texto"
            }`}
          >
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
