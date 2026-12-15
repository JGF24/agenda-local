import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotonesDemo } from "@/components/demo";
import { AvisoDeEnlace, FormularioLogin } from "@/components/formularios-acceso";
import { Tarjeta } from "@/components/ui";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaLogin() {
  return (
    <Tarjeta>
      <h1 className="mb-5 font-titulo text-3xl font-bold">Entrar</h1>
      <div className="space-y-4">
        <Suspense fallback={null}>
          <AvisoDeEnlace />
        </Suspense>
        <Suspense fallback={null}>
          <FormularioLogin />
        </Suspense>
      </div>
      <p className="mt-6 text-sm text-suave">
        ¿Aún no tienes cuenta?{" "}
        <Link href="/registro" className="font-semibold text-marca hover:underline">
          Créala aquí
        </Link>
      </p>
      <div className="mt-6 border-t border-borde pt-6">
        <h2 className="font-semibold">¿Solo quieres mirar?</h2>
        <p className="mt-1 mb-4 text-sm text-suave">Entra en la demo sin registrarte. Todo es inventado y vuelve a empezar cada noche.</p>
        <BotonesDemo principal={null} />
      </div>
    </Tarjeta>
  );
}
