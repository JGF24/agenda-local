import Link from "next/link";
import { ESTILO_BOTON, Marca } from "@/components/ui";

export default function NegocioNoEncontrado() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center">
      <Marca />
      <h1 className="font-titulo text-3xl font-bold">Este negocio no existe</h1>
      <p className="text-suave">Puede que la dirección esté mal escrita o que el negocio aún no haya publicado su web.</p>
      <Link href="/" className={ESTILO_BOTON.principal}>
        Ver los negocios de ejemplo
      </Link>
    </main>
  );
}
