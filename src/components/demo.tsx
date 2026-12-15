import { entrarEnLaDemo } from "@/app/acciones/demo";
import { ESTILO_BOTON } from "./ui";

/**
 * Botones para entrar en la demostración sin registrarse: como la dueña de los
 * negocios de ejemplo (panel, agenda, clientes, estadísticas) o como un cliente
 * (sus reservas y reservar en cualquiera de ellos).
 */
export function BotonesDemo({ principal = "duenio" }: { principal?: "duenio" | "cliente" | null }) {
  return (
    <div className="flex flex-wrap gap-3">
      <form action={entrarEnLaDemo}>
        <input type="hidden" name="papel" value="duenio" />
        <button type="submit" className={principal === "duenio" ? ESTILO_BOTON.principal : ESTILO_BOTON.secundario}>
          Probar como dueño de un negocio
        </button>
      </form>
      <form action={entrarEnLaDemo}>
        <input type="hidden" name="papel" value="cliente" />
        <button type="submit" className={principal === "cliente" ? ESTILO_BOTON.principal : ESTILO_BOTON.secundario}>
          Probar como cliente
        </button>
      </form>
    </div>
  );
}
