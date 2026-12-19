"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { tokenCaptcha } from "@/lib/captcha";
import { rutaSegura } from "@/lib/formato";
import type { EstadoFormulario } from "@/lib/tipos";
import { erroresPorCampo, esquemaLogin, esquemaRegistro } from "@/lib/validacion";

const SIN_CONFIGURAR: EstadoFormulario = {
  mensaje: "Falta conectar la base de datos. Sigue los pasos del README para configurar Supabase.",
};

const MENSAJE_CAPTCHA = "No hemos podido comprobar que no eres un robot. Espera un momento y vuelve a intentarlo.";

/** Supabase rechaza el intento porque falta el captcha o no es válido. */
function esErrorCaptcha(error: { code?: string; message: string }): boolean {
  return error.code === "captcha_failed" || /captcha/i.test(error.message);
}

export async function iniciarSesion(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  if (!supabaseConfigurado()) return SIN_CONFIGURAR;

  const email = String(datos.get("email") ?? "");
  const revisado = esquemaLogin.safeParse({ email, clave: datos.get("clave") });
  if (!revisado.success) {
    return { errores: erroresPorCampo(revisado.error), valores: { email } };
  }

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: revisado.data.email,
    password: revisado.data.clave,
    options: { captchaToken: tokenCaptcha(datos) },
  });

  if (error) {
    if (esErrorCaptcha(error)) return { mensaje: MENSAJE_CAPTCHA, valores: { email } };
    const sinConfirmar = error.code === "email_not_confirmed";
    return {
      mensaje: sinConfirmar
        ? "Aún no has confirmado tu email. Abre el enlace que te enviamos al registrarte."
        : "Email o contraseña incorrectos.",
      valores: { email },
    };
  }

  redirect(rutaSegura(datos.get("volver")));
}

export async function registrarse(_previo: EstadoFormulario, datos: FormData): Promise<EstadoFormulario> {
  if (!supabaseConfigurado()) return SIN_CONFIGURAR;

  const valores = { nombre: String(datos.get("nombre") ?? ""), email: String(datos.get("email") ?? "") };
  const revisado = esquemaRegistro.safeParse({ ...valores, clave: datos.get("clave") });
  if (!revisado.success) {
    return { errores: erroresPorCampo(revisado.error), valores };
  }

  const origen = (await headers()).get("origin") ?? "";
  const supabase = await crearClienteServidor();
  const { data, error } = await supabase.auth.signUp({
    email: revisado.data.email,
    password: revisado.data.clave,
    options: {
      data: { nombre: revisado.data.nombre },
      emailRedirectTo: origen ? `${origen}/auth/confirmar` : undefined,
      captchaToken: tokenCaptcha(datos),
    },
  });

  if (error) {
    if (esErrorCaptcha(error)) return { mensaje: MENSAJE_CAPTCHA, valores };
    const mensaje =
      error.code === "weak_password"
        ? "Esa contraseña es demasiado fácil. Prueba con otra más larga."
        : error.code === "email_address_not_authorized"
          ? "Esta demostración no envía emails de confirmación a direcciones de fuera. Para probarla, entra con una cuenta de demostración."
        : error.code === "over_email_send_rate_limit"
          ? "Se han enviado demasiados emails seguidos. Espera un poco y vuelve a intentarlo."
          : "No se ha podido crear la cuenta. Inténtalo de nuevo.";
    return { mensaje, valores };
  }

  // Si el proyecto no pide confirmar el email, ya hay sesión y entramos directos.
  if (data.session) redirect(rutaSegura(datos.get("volver")));

  return {
    ok: true,
    mensaje: "Te hemos enviado un email. Abre el enlace que trae para activar tu cuenta.",
  };
}

export async function cerrarSesion() {
  if (supabaseConfigurado()) {
    const supabase = await crearClienteServidor();
    // «local»: cierra solo esta sesión. Sin esto se cerrarían todas las de la
    // cuenta, y las de demostración las usan varias personas a la vez.
    await supabase.auth.signOut({ scope: "local" });
  }
  redirect("/");
}
