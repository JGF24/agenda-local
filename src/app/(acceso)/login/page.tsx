import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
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
    </Tarjeta>
  );
}
