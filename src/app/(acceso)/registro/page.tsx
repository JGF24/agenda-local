import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormularioRegistro } from "@/components/formularios-acceso";
import { Tarjeta } from "@/components/ui";

export const metadata: Metadata = { title: "Crear cuenta" };

export default function PaginaRegistro() {
  return (
    <Tarjeta>
      <h1 className="mb-5 font-titulo text-3xl font-bold">Crear cuenta</h1>
      <Suspense fallback={null}>
        <FormularioRegistro />
      </Suspense>
      <p className="mt-6 text-sm text-suave">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="font-semibold text-marca hover:underline">
          Entra aquí
        </Link>
      </p>
    </Tarjeta>
  );
}
