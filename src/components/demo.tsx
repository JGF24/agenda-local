import { entrarEnLaDemo } from "@/app/acciones/demo";
import { Captcha } from "./captcha";
import { ESTILO_BOTON } from "./ui";

/**
 * Botones para entrar en la demostración sin registrarse: como la dueña de los
 * negocios de ejemplo (panel, agenda, clientes, estadísticas) o como un cliente
 * (sus reservas y reservar en cualquiera de ellos). Un solo formulario, para
 * que haya un solo captcha.
 */
export function BotonesDemo({ principal = "duenio" }: { principal?: "duenio" | "cliente" | null }) {
  return (
    <form action={entrarEnLaDemo} className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <button type="submit" name="papel" value="duenio" className={principal === "duenio" ? ESTILO_BOTON.principal : ESTILO_BOTON.secundario}>
          Probar como dueño de un negocio
        </button>
        <button type="submit" name="papel" value="cliente" className={principal === "cliente" ? ESTILO_BOTON.principal : ESTILO_BOTON.secundario}>
          Probar como cliente
        </button>
      </div>
      <Captcha />
    </form>
  );
}
