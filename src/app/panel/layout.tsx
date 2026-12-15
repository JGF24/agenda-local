import { Suspense, type ReactNode } from "react";
import { cerrarSesion } from "@/app/acciones/auth";
import { Menu } from "@/components/navegacion";
import { Esqueleto, Marca, Tarjeta } from "@/components/ui";
import { exigirUsuario, obtenerUsuario } from "@/lib/auth";

/**
 * Marco del panel. La cabecera y el hueco de la página son fijos y cargan al
 * instante; lo que depende de quién ha iniciado sesión llega justo después,
 * dentro de <Suspense>.
 */
export default function MarcoPanel({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="border-b border-borde bg-panel">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
          <Marca href="/panel" />
          <Suspense fallback={<div className="h-9 w-40 animate-pulse rounded-lg bg-panel-2" aria-hidden="true" />}>
            <BarraUsuario />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-10">
        <Suspense fallback={null}>
          <AvisoDemo />
        </Suspense>
        <Suspense
          fallback={
            <Tarjeta>
              <Esqueleto lineas={4} />
            </Tarjeta>
          }
        >
          {children}
        </Suspense>
      </main>
    </>
  );
}

async function AvisoDemo() {
  const usuario = await obtenerUsuario();
  if (!usuario?.demo) return null;
  return (
    <p role="note" className="mb-6 rounded-lg border border-marca/40 bg-marca/5 px-4 py-3 text-sm text-suave">
      <strong className="text-texto">Cuenta de demostración.</strong> Los negocios, los clientes y las reservas son inventados, y cada noche se
      vuelve a dejar todo como al principio. Prueba lo que quieras.
    </p>
  );
}

async function BarraUsuario() {
  const usuario = await exigirUsuario();
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <Menu
        enlaces={[
          { href: "/panel", texto: "Mis negocios" },
          { href: "/panel/reservas", texto: "Mis reservas" },
        ]}
      />
      <div className="flex items-center gap-3">
        <span className="hidden text-sm text-suave sm:inline">{usuario.nombre || usuario.email}</span>
        <form action={cerrarSesion}>
          <button type="submit" className="rounded-lg border border-borde px-3 py-1.5 text-sm font-medium hover:border-marca">
            Salir
          </button>
        </form>
      </div>
    </div>
  );
}
