/** El token del captcha que llega en un formulario (ver components/captcha.tsx), o undefined. */
export function tokenCaptcha(datos: FormData): string | undefined {
  const token = datos.get("cf-turnstile-response");
  return typeof token === "string" && token.length > 0 && token.length <= 4096 ? token : undefined;
}
