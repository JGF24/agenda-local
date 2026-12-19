"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { iniciarSesion, registrarse } from "@/app/acciones/auth";
import type { EstadoFormulario } from "@/lib/tipos";
import { Captcha } from "./captcha";
import { Aviso, BotonEnviar, Campo } from "./formulario";

const INICIAL: EstadoFormulario = {};

/** Adónde volver después de entrar (?volver=...). El servidor vuelve a comprobar que sea de esta web. */
function CampoVolver() {
  const volver = useSearchParams().get("volver");
  return volver ? <input type="hidden" name="volver" value={volver} /> : null;
}

export function FormularioLogin() {
  const [estado, accion] = useActionState(iniciarSesion, INICIAL);
  return (
    <form action={accion} className="space-y-4" noValidate>
      <CampoVolver />
      <Aviso estado={estado} />
      <Campo
        etiqueta="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={estado.valores?.email}
        error={estado.errores?.email}
      />
      <Campo
        etiqueta="Contraseña"
        name="clave"
        type="password"
        autoComplete="current-password"
        required
        error={estado.errores?.clave}
      />
      {/* Cada intento gasta el token: tras un error se crea otro captcha. */}
      <Captcha key={JSON.stringify(estado)} />
      <BotonEnviar enviando="Entrando…">Entrar</BotonEnviar>
    </form>
  );
}

export function FormularioRegistro() {
  const [estado, accion] = useActionState(registrarse, INICIAL);

  if (estado.ok) {
    return <Aviso estado={estado} />;
  }
  return (
    <form action={accion} className="space-y-4" noValidate>
      <CampoVolver />
      <Aviso estado={estado} />
      <Campo
        etiqueta="Nombre y apellidos"
        name="nombre"
        autoComplete="name"
        required
        maxLength={80}
        defaultValue={estado.valores?.nombre}
        error={estado.errores?.nombre}
      />
      <Campo
        etiqueta="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={estado.valores?.email}
        error={estado.errores?.email}
      />
      <Campo
        etiqueta="Contraseña"
        name="clave"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        ayuda="Mínimo 8 caracteres."
        error={estado.errores?.clave}
      />
      <Captcha key={JSON.stringify(estado)} />
      <BotonEnviar enviando="Creando tu cuenta…">Crear cuenta</BotonEnviar>
    </form>
  );
}

/** Aviso que llega en la dirección, por ejemplo /login?aviso=enlace */
export function AvisoDeEnlace() {
  const aviso = useSearchParams().get("aviso");
  if (aviso === "confirmado") {
    return <Aviso estado={{ ok: true, mensaje: "Email confirmado. Ya puedes entrar con tu email y tu contraseña." }} />;
  }
  if (aviso === "demo") {
    return <Aviso estado={{ mensaje: "No se ha podido entrar en la demo. Inténtalo de nuevo en un momento." }} />;
  }
  if (aviso === "enlace") {
    return <Aviso estado={{ mensaje: "El enlace de confirmación no es válido o ha caducado. Inicia sesión o regístrate de nuevo." }} />;
  }
  return null;
}
