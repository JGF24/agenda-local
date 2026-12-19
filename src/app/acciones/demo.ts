"use server";

import { redirect } from "next/navigation";
import { crearClienteServidor } from "@/lib/supabase/servidor";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { tokenCaptcha } from "@/lib/captcha";

/**
 * Entrar en la demostración sin registrarse. Las dos cuentas las comparte todo
 * el mundo y su clave es pública a propósito (está en la migración de la demo):
 * lo que las protege es la base de datos, que no les deja cambiar nada salvo
 * reservar y cancelar, y el reinicio de cada noche.
 */
const CUENTAS = {
  duenio: { email: "demo.duenio@agendalocal.demo", destino: "/panel/lua-estudio" },
  cliente: { email: "demo.cliente@agendalocal.demo", destino: "/panel/reservas" },
} as const;
const CLAVE_DEMO = "agenda-local-demo";

export async function entrarEnLaDemo(datos: FormData) {
  const papel = datos.get("papel") === "cliente" ? "cliente" : "duenio";
  if (!supabaseConfigurado()) redirect("/login?aviso=demo");

  const supabase = await crearClienteServidor();
  const { error } = await supabase.auth.signInWithPassword({
    email: CUENTAS[papel].email,
    password: CLAVE_DEMO,
    options: { captchaToken: tokenCaptcha(datos) },
  });
  if (error) redirect("/login?aviso=demo");
  redirect(CUENTAS[papel].destino);
}
