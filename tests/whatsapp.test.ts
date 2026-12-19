import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

// whatsapp.ts usa el asistente, Supabase y la API de Meta: aquí se sustituyen por dobles.
const preguntarAsistente = vi.fn();
const fichaNegocio = vi.fn();
const maybeSingle = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/asistente", () => ({ preguntarAsistente }));
vi.mock("../src/lib/datos", () => ({ fichaNegocio }));
vi.mock("../src/lib/supabase/servicio", () => {
  const consulta = { select: () => consulta, eq: () => consulta, gte: () => consulta, order: () => consulta, limit: () => consulta, maybeSingle };
  return { crearClienteServicio: () => ({ from: () => consulta }) };
});

const { contestarMensaje, firmaValida, mensajesDeTexto, negocioDelNumero } = await import("../src/lib/whatsapp");

const aviso = (mensajes: unknown[]) => ({
  object: "whatsapp_business_account",
  entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "111" }, messages: mensajes } }] }],
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.WHATSAPP_NEGOCIOS = "111:talleres-rodas, 222:lua-estudio";
  process.env.WHATSAPP_TOKEN = "token-de-prueba";
});

describe("webhook de WhatsApp", () => {
  it("acepta solo avisos firmados con el secreto de la app", async () => {
    const cuerpo = JSON.stringify(aviso([]));
    const firma = "sha256=" + createHmac("sha256", "secreto").update(cuerpo).digest("hex");
    expect(await firmaValida(cuerpo, firma, "secreto")).toBe(true);
    expect(await firmaValida(cuerpo + " ", firma, "secreto")).toBe(false);
    expect(await firmaValida(cuerpo, firma, "otro")).toBe(false);
    expect(await firmaValida(cuerpo, null, "secreto")).toBe(false);
    expect(await firmaValida(cuerpo, firma, "")).toBe(false);
  });

  it("saca solo los mensajes de texto válidos", () => {
    const mensajes = mensajesDeTexto(
      aviso([
        { from: "34600111222", id: "wamid.1", type: "text", text: { body: " ¿Abrís el sábado? " } },
        { from: "34600111222", id: "wamid.2", type: "image", image: {} },
        { from: "no-es-un-numero", id: "wamid.3", type: "text", text: { body: "hola" } },
      ]),
    );
    expect(mensajes).toEqual([{ numeroNegocio: "111", de: "34600111222", id: "wamid.1", texto: "¿Abrís el sábado?" }]);
    expect(mensajesDeTexto(null)).toEqual([]);
    expect(mensajesDeTexto({ entry: [{ changes: [{ value: { statuses: [] } }] }] })).toEqual([]);
  });

  it("cada número va a su negocio", () => {
    expect(negocioDelNumero("111")).toBe("talleres-rodas");
    expect(negocioDelNumero("222")).toBe("lua-estudio");
    expect(negocioDelNumero("333")).toBeNull();
    expect(negocioDelNumero("1", "1:Mal Slug")).toBeNull();
  });

  it("contesta por WhatsApp sin sesión, sigue la conversación del día y no guarda el número", async () => {
    const enviar = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    fichaNegocio.mockResolvedValue({ id: "n3", slug: "talleres-rodas" });
    maybeSingle.mockResolvedValue({ data: { id: "c1" } });
    preguntarAsistente.mockResolvedValue({ ok: true, conversacion: "c1", respuesta: "Reserva aquí: [cita](/n/talleres-rodas/reservar)" });

    await contestarMensaje({ numeroNegocio: "111", de: "34600111222", id: "wamid.1", texto: "Quiero cita" }, "https://demo.test");

    const pregunta = preguntarAsistente.mock.calls[0][0];
    expect(pregunta).toMatchObject({ usuario: null, conversacion: "c1", canal: "whatsapp", texto: "Quiero cita" });
    expect(pregunta.visitante).toMatch(/^[0-9a-f]{64}$/);
    expect(pregunta.visitante).not.toContain("600111222");
    const [url, opciones] = enviar.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/graph\.facebook\.com\/v\d+\.\d+\/111\/messages$/);
    expect(JSON.parse(String(opciones.body))).toMatchObject({ to: "34600111222", text: { body: "Reserva aquí: cita: https://demo.test/n/talleres-rodas/reservar" } });
    enviar.mockRestore();
  });

  it("no contesta a un número que no es de ningún negocio", async () => {
    await contestarMensaje({ numeroNegocio: "999", de: "34600111222", id: "wamid.1", texto: "hola" }, "https://demo.test");
    expect(fichaNegocio).not.toHaveBeenCalled();
    expect(preguntarAsistente).not.toHaveBeenCalled();
  });
});
