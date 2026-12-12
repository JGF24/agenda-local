"use client";

import { useActionState, useState } from "react";
import { crearNegocio } from "@/app/acciones/negocios";
import { NOMBRE_SECTOR, SECTORES, type EstadoFormulario } from "@/lib/tipos";
import { slugDesdeNombre } from "@/lib/validacion";
import { Aviso, BotonEnviar, Campo, Selector } from "./formulario";

const INICIAL: EstadoFormulario = {};

export function FormularioNuevoNegocio() {
  const [estado, accion] = useActionState(crearNegocio, INICIAL);
  const [slug, setSlug] = useState(estado.valores?.slug ?? "");
  // Mientras no se toque a mano, la dirección sigue al nombre.
  const [slugTocado, setSlugTocado] = useState(false);

  return (
    <form action={accion} className="space-y-4" noValidate>
      <Aviso estado={estado} />
      <Campo
        etiqueta="Nombre del negocio"
        name="nombre"
        required
        maxLength={80}
        defaultValue={estado.valores?.nombre}
        error={estado.errores?.nombre}
        onChange={(e) => {
          if (!slugTocado) setSlug(slugDesdeNombre(e.target.value));
        }}
      />
      <Campo
        etiqueta="Dirección de su web"
        name="slug"
        required
        maxLength={40}
        value={slug}
        onChange={(e) => {
          setSlugTocado(true);
          setSlug(e.target.value);
        }}
        ayuda={`Quedará en /n/${slug || "tu-negocio"}`}
        error={estado.errores?.slug}
      />
      <Selector etiqueta="Sector" name="sector" defaultValue={estado.valores?.sector ?? "otro"} error={estado.errores?.sector}>
        {SECTORES.map((s) => (
          <option key={s} value={s}>
            {NOMBRE_SECTOR[s]}
          </option>
        ))}
      </Selector>
      <BotonEnviar enviando="Creando…">Crear negocio</BotonEnviar>
    </form>
  );
}
