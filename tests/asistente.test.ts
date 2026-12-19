import { beforeEach, describe, expect, it, vi } from "vitest";

// asistente.ts habla con Claude y con Supabase: aquí se sustituyen por dobles.
const rpc = vi.fn();
const update = vi.fn();
const crearMensaje = vi.fn();
const huecosLibres = vi.fn();
const sesionesConPlazas = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/supabase/servicio", () => ({
  servicioConfigurado: () => true,
  crearClienteServicio: () => ({ rpc, from: () => ({ update: (datos: unknown) => ({ eq: async () => (update(datos), { error: null }) }) }) }),
}));
vi.mock("../src/lib/supabase/servidor", () => ({ crearClienteServidor: async () => ({ rpc }) }));
vi.mock("../src/lib/datos", () => ({ huecosLibres, sesionesConPlazas }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = { messages: { create: crearMensaje } };
  },
}));

const { claveReserva, ejecutarHerramienta, HERRAMIENTAS, limpiarFallback, preguntarAsistente, turnoCompleto } = await import("../src/lib/asistente");
const { aWhatsapp, contextoAhora, instruccionesAsistente, limiteDiario, redIp, trocearRespuesta } = await import("../src/lib/asistente-instrucciones");
import type { FichaNegocio, Perfil } from "../src/lib/tipos";

const negocio = {
  id: "n1",
  slug: "lua-estudio",
  nombre: "Lúa Estudio",
  sector: "peluqueria",
  ciudad: "Lugo",
  direccion: "Rúa Nova 1",
  telefono: "982000000",
  email: "hola@lua.demo",
  descripcion: "Peluquería en Lugo.",
  zona_horaria: "Europe/Madrid",
  horas_cancelacion: 24,
  tema: {},
  contenido: { faq: [{ pregunta: "¿Hay aparcamiento?", respuesta: "Sí, enfrente." }] },
  publicado: true,
  demo: true,
  servicios: [
    { id: 1, categoria: "Cortes", nombre: "Corte", descripcion: "", precio: 18, precio_texto: "", duracion_min: 30, reservable: true, tipo: "cita", aforo: 1, orden: 1, cobro: "local", senal_centimos: null },
    { id: 4, categoria: "Peinados", nombre: "Peinado / recogido", descripcion: "", precio: null, precio_texto: "desde 35 €", duracion_min: 60, reservable: true, tipo: "cita", aforo: 1, orden: 2, cobro: "senal", senal_centimos: 1000 },
    { id: 7, categoria: "", nombre: "Yoga", descripcion: "", precio: 8, precio_texto: "", duracion_min: 60, reservable: true, tipo: "clase", aforo: 12, orden: 3, cobro: "local", senal_centimos: null },
  ],
  recursos: [{ id: 3, tipo: "profesional", nombre: "Uxía", descripcion: "Color", capacidad: 1, orden: 1 }],
  horario: [{ dia_semana: 1, abre: "09:30:00", cierra: "14:00:00" }],
} as unknown as FichaNegocio;

const usuario = { id: "u1", nombre: "Lucas", email: "l@x.demo", telefono: "", demo: true } as Perfil;
const ctx = { negocio, usuario };

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-prueba-0123456789");
  update.mockReset();
  crearMensaje.mockReset();
  rpc.mockReset();
  huecosLibres.mockReset();
  sesionesConPlazas.mockReset();
  rpc.mockResolvedValue({ data: "ok", error: null });
});

describe("instrucciones", () => {
  it("llevan servicios con su id, precio y cobro, horario y preguntas frecuentes", () => {
    const texto = instruccionesAsistente(negocio);
    expect(texto).toContain("id 4 · Peinados · Peinado / recogido · desde 35 €");
    expect(texto).toMatch(/señal de 10\s€/);
    expect(texto).toContain("Lunes: 9:30-14:00");
    expect(texto).toContain("Domingo: cerrado");
    expect(texto).toContain("¿Hay aparcamiento?");
    expect(texto).not.toMatch(/\d{4}-\d{2}-\d{2}/); // sin la fecha de hoy, para no romper la caché
  });

  it("el contexto dice la hora del negocio y si hay sesión", () => {
    const ahora = new Date("2026-12-22T16:30:00Z");
    expect(contextoAhora("Europe/Madrid", true, ahora)).toMatch(/martes, 22 de diciembre de 2026.*17:30.*puede reservar/);
    expect(contextoAhora("Europe/Madrid", false, ahora)).toMatch(/no ha iniciado sesión/);
    expect(contextoAhora("Europe/Madrid", true, ahora, "whatsapp")).toMatch(/WhatsApp.*no puedes reservar/);
    expect(contextoAhora("Europe/Madrid", true, ahora, "simulador")).toMatch(/puede reservar\..*chat de WhatsApp/);
  });

  it("el límite diario sale de la variable o es 400", () => {
    expect(limiteDiario("50")).toBe(50);
    expect(limiteDiario("")).toBe(400);
    expect(limiteDiario("-3")).toBe(400);
  });

  it("las herramientas tienen esquemas estrictos", () => {
    for (const h of HERRAMIENTAS) {
      expect(h.strict).toBe(true);
      expect(h.input_schema.additionalProperties).toBe(false);
    }
  });
});

describe("enlaces en las respuestas", () => {
  it("solo enlaza rutas de esta web", () => {
    expect(trocearRespuesta("Reserva aquí: [reservar](/n/lua-estudio/reservar?servicio=4&dia=2026-12-23).")).toEqual([
      { tipo: "texto", texto: "Reserva aquí: " },
      { tipo: "enlace", texto: "reservar", ruta: "/n/lua-estudio/reservar?servicio=4&dia=2026-12-23" },
      { tipo: "texto", texto: "." },
    ]);
    expect(trocearRespuesta("[pincha](https://malo.example)")).toEqual([{ tipo: "texto", texto: "pincha" }]);
    expect(trocearRespuesta("[x](//malo.example/n/)")).toEqual([{ tipo: "texto", texto: "x" }]);
    expect(trocearRespuesta("[x](javascript:alert(1))")[0]).toMatchObject({ tipo: "texto" });
    expect(trocearRespuesta("Es **gratis**")).toEqual([{ tipo: "texto", texto: "Es gratis" }]);
  });
});

describe("herramientas", () => {
  it("busca huecos solo de servicios de este negocio", async () => {
    await expect(ejecutarHerramienta("buscar_huecos", { servicio_id: 99, dia: "2030-01-07" }, ctx)).rejects.toThrow(/no existe/);
    await expect(ejecutarHerramienta("buscar_huecos", { servicio_id: 7, dia: "2030-01-07" }, ctx)).rejects.toThrow(/clase/);
    huecosLibres.mockResolvedValue([{ empieza: "2030-01-07T09:30:00+00:00", recurso_id: 3, recurso: "Uxía" }]);
    const salida = (await ejecutarHerramienta("buscar_huecos", { servicio_id: 1, dia: "2030-01-07" }, ctx)) as { huecos: unknown[] };
    expect(huecosLibres).toHaveBeenCalledWith(1, "2030-01-07");
    expect(salida.huecos).toEqual([{ cuando: expect.stringMatching(/lunes, 7 de enero.*10:30/), empieza: "2030-01-07T09:30:00+00:00", recurso_id: 3, profesional: "Uxía" }]);
  });

  it("sin sesión no reserva: da el enlace para entrar", async () => {
    const salida = await ejecutarHerramienta("reservar_cita", { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 }, { negocio, usuario: null });
    expect(salida).toMatchObject({ hecho: false, enlace: `/login?volver=${encodeURIComponent("/n/lua-estudio/reservar?servicio=1&dia=2030-01-07")}` });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lo que se paga al reservar se manda a la web, sin apartar el hueco", async () => {
    const salida = await ejecutarHerramienta("reservar_cita", { servicio_id: 4, empieza: "2030-01-07T17:00:00Z", recurso_id: 3 }, ctx);
    expect(salida).toMatchObject({ hecho: false, enlace: "/n/lua-estudio/reservar?servicio=4&dia=2030-01-07" });
    expect(rpc).not.toHaveBeenCalled();
  });

  const cita = { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 };
  const confirmada = { ...ctx, propuesta: claveReserva("reservar_cita", cita) };

  it("sin confirmar en el turno anterior, solo propone la reserva", async () => {
    const turno = { nuevaPropuesta: null as string | null, reservas: [] as string[] };
    expect(await ejecutarHerramienta("reservar_cita", cita, { ...ctx, turno })).toMatchObject({ hecho: false, falta_confirmar: true });
    expect(turno.nuevaPropuesta).toBe(claveReserva("reservar_cita", cita));
    expect(rpc).not.toHaveBeenCalled();
    // Otra hora distinta de la propuesta tampoco se reserva.
    expect(await ejecutarHerramienta("reservar_cita", { ...cita, recurso_id: 9 }, confirmada)).toMatchObject({ falta_confirmar: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reserva lo confirmado, con la sesión de la persona, y solo una vez por turno", async () => {
    const turno = { nuevaPropuesta: null as string | null, reservas: [] as string[] };
    const salida = await ejecutarHerramienta("reservar_cita", cita, { ...confirmada, turno });
    expect(rpc).toHaveBeenCalledWith("reservar_cita", { p_servicio: 1, p_empieza: "2030-01-07T09:30:00Z", p_recurso: 3, p_origen: "asistente" });
    expect(salida).toMatchObject({ hecho: true, enlace: "/panel/reservas" });
    await expect(ejecutarHerramienta("reservar_cita", cita, { ...confirmada, turno })).rejects.toThrow(/Ya has hecho una reserva/);
  });

  it("si el negocio ha pasado a cobrar al reservar, suelta el hueco y manda a la web", async () => {
    rpc.mockImplementation(async (nombre: string) => ({ data: nombre === "reservar_cita" ? "pagar:12" : "ok", error: null }));
    expect(await ejecutarHerramienta("reservar_cita", cita, confirmada)).toMatchObject({ hecho: false, enlace: "/n/lua-estudio/reservar" });
    expect(rpc).toHaveBeenCalledWith("soltar_reserva_sin_pagar", { p_pago: 12 });
  });

  it("explica por qué no se ha podido reservar", async () => {
    rpc.mockResolvedValue({ data: "ocupado", error: null });
    expect(await ejecutarHerramienta("reservar_cita", cita, confirmada)).toMatchObject({
      hecho: false,
      motivo: expect.stringMatching(/justo antes/),
    });
  });

  it("reserva plaza solo en clases de este negocio", async () => {
    sesionesConPlazas.mockResolvedValue([{ id: 50, empieza: "2030-01-07T18:00:00Z", duracion_min: 60, aforo: 12, ocupadas: 4, servicio_id: 7, servicio: "Yoga", recurso: "Sala", reservada: false }]);
    await expect(ejecutarHerramienta("reservar_plaza", { sesion_id: 51 }, ctx)).rejects.toThrow(/no existe/);
    expect(await ejecutarHerramienta("reservar_plaza", { sesion_id: 50 }, ctx)).toMatchObject({ falta_confirmar: true });
    expect(await ejecutarHerramienta("reservar_plaza", { sesion_id: 50 }, { ...ctx, propuesta: claveReserva("reservar_plaza", { sesion_id: 50 }) })).toMatchObject({
      hecho: true,
      reserva: expect.stringMatching(/^Yoga, /),
    });
    expect(rpc).toHaveBeenCalledWith("reservar_plaza", { p_sesion: 50 });
  });

  it("rechaza herramientas que no existen", async () => {
    await expect(ejecutarHerramienta("borrar_todo", {}, ctx)).rejects.toThrow(/No existe/);
  });
});

describe("respuestas de Claude", () => {
  const texto = (t: string) => ({ type: "text", text: t, citations: null }) as never;
  const herramienta = { type: "tool_use", id: "t1", name: "ver_clases", input: { dias: 3 } } as never;
  const salto = { type: "fallback", from: { model: "a" }, to: { model: "b" } } as never;
  const pensado = { type: "thinking", thinking: "", signature: "x" } as never;

  it("tras un salto de modelo, de lo anterior solo queda el texto", () => {
    expect(limpiarFallback([pensado, texto("hola"), herramienta, salto, pensado, herramienta])).toEqual([texto("hola"), salto, pensado, herramienta]);
    expect(limpiarFallback([texto("hola"), herramienta])).toEqual([texto("hola"), herramienta]);
  });

  it("un turno se guarda tal cual solo si terminó con texto y sin herramientas", () => {
    expect(turnoCompleto({ stop_reason: "end_turn" }, [texto("Vale")])).toBe(true);
    expect(turnoCompleto({ stop_reason: "end_turn" }, [])).toBe(false);
    expect(turnoCompleto({ stop_reason: "max_tokens" }, [texto("Va"), herramienta])).toBe(false);
    expect(turnoCompleto({ stop_reason: "refusal" }, [texto("No")])).toBe(false);
  });

  it("las IPv6 se agrupan por su /64", () => {
    expect(redIp("203.0.113.9")).toBe("203.0.113.9");
    expect(redIp("2001:db8:0:1:aaaa::1")).toBe("2001:db8:0:1::/64");
    expect(redIp("2001:DB8::1")).toBe("2001:db8:0:0::/64");
  });
});

describe("una pregunta entera", () => {
  const preguntar = (conversacion: string | null = null) =>
    preguntarAsistente({ negocio, usuario, visitante: "v".repeat(36), ip: "h", conversacion, texto: "¿Abrís el lunes?" });

  it("si se acaba el cupo, no llama a Claude", async () => {
    rpc.mockReturnValue({ single: async () => ({ data: { estado: "limite_diario", conversacion: null, mensajes: null, propuesta: null }, error: null }) });
    expect(await preguntar()).toEqual({ ok: false, error: "limite_diario" });
    expect(crearMensaje).not.toHaveBeenCalled();
  });

  it("guarda el turno entero cuando Claude termina bien", async () => {
    rpc.mockReturnValue({ single: async () => ({ data: { estado: "ok", conversacion: "c1", mensajes: [], propuesta: null }, error: null }) });
    crearMensaje
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "ver_clases", input: { dias: 2 } }] })
      .mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "text", text: "Sí, de 9:30 a 14:00." }] });
    sesionesConPlazas.mockResolvedValue([]);
    expect(await preguntar()).toEqual({ ok: true, conversacion: "c1", respuesta: "Sí, de 9:30 a 14:00." });
    const guardado = update.mock.calls[0][0] as { mensajes: { role: string }[]; en_curso_desde: null };
    expect(guardado.mensajes.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(guardado.en_curso_desde).toBeNull();
  });

  it("si Claude se corta o se niega, guarda solo la pregunta y una respuesta fija", async () => {
    const anteriores = [{ role: "user", content: "hola" }, { role: "assistant", content: [{ type: "text", text: "¡Hola!" }] }];
    rpc.mockReturnValue({ single: async () => ({ data: { estado: "ok", conversacion: "c1", mensajes: anteriores, propuesta: null }, error: null }) });
    crearMensaje.mockResolvedValueOnce({ stop_reason: "max_tokens", content: [{ type: "text", text: "Mira" }, { type: "tool_use", id: "t1", name: "ver_clases", input: {} }] });
    const r = await preguntar("c1");
    expect(r).toMatchObject({ ok: true, respuesta: expect.stringMatching(/no he podido/) });
    const guardado = update.mock.calls[0][0] as { mensajes: unknown[] };
    expect(guardado.mensajes).toEqual([...anteriores, { role: "user", content: "¿Abrís el lunes?" }, { role: "assistant", content: expect.any(String) }]);
  });

  it("si falla la API después de reservar, la respuesta dice que está reservado", async () => {
    const cita = { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 };
    rpc.mockImplementation((nombre: string) =>
      nombre === "apartar_pregunta"
        ? { single: async () => ({ data: { estado: "ok", conversacion: "c1", mensajes: [], propuesta: claveReserva("reservar_cita", cita) }, error: null }) }
        : Promise.resolve({ data: "ok", error: null }),
    );
    crearMensaje
      .mockResolvedValueOnce({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "reservar_cita", input: cita }] })
      .mockRejectedValueOnce(new Error("se cayó"));
    const r = await preguntar("c1");
    expect(r).toMatchObject({ ok: true, respuesta: expect.stringMatching(/^Hecho: he reservado Corte/) });
    expect(update.mock.calls[0][0]).toMatchObject({ propuesta: null, en_curso_desde: null });
  });
});

describe("formato de WhatsApp", () => {
  it("escribe los enlaces de la web como direcciones y las negritas con un asterisco", () => {
    expect(aWhatsapp("Mira **tus reservas** en [Mis reservas](/panel/reservas).", "https://demo.test/")).toBe(
      "Mira *tus reservas* en Mis reservas: https://demo.test/panel/reservas.",
    );
    expect(aWhatsapp("### Horario\nDe 9 a 14", "https://demo.test")).toBe("*Horario*\nDe 9 a 14");
  });

  it("no deja pasar enlaces a otras webs", () => {
    expect(aWhatsapp("[Paga aquí](https://malo.test/x) o [aquí](//malo.test)", "https://demo.test")).toBe("Paga aquí o aquí");
    expect(aWhatsapp("Entra en https://malo.test/x o www.malo.test, o en https://demo.test/n/a", "https://demo.test")).toBe(
      "Entra en (enlace quitado) o (enlace quitado) o en https://demo.test/n/a",
    );
    expect(aWhatsapp("[https://malo.test](/n/a)", "https://demo.test")).toBe("(enlace quitado): https://demo.test/n/a");
  });
});

describe("herramientas por canal", () => {
  it("guarda el origen de la reserva según el canal", async () => {
    const cita = { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 };
    rpc.mockResolvedValue({ data: "ok", error: null });
    await ejecutarHerramienta("reservar_cita", cita, { ...ctx, canal: "simulador", propuesta: claveReserva("reservar_cita", cita) });
    expect(rpc).toHaveBeenCalledWith("reservar_cita", expect.objectContaining({ p_origen: "simulador" }));
  });

  it("enseña el elevador del hueco si lo hay", async () => {
    huecosLibres.mockResolvedValue([{ empieza: "2030-01-07T09:30:00+00:00", recurso_id: 3, recurso: "Antón", puesto_id: 8, puesto: "Elevador 1" }]);
    const salida = (await ejecutarHerramienta("buscar_huecos", { servicio_id: 1, dia: "2030-01-07" }, ctx)) as { huecos: { puesto?: string }[] };
    expect(salida.huecos[0].puesto).toBe("Elevador 1");
  });
});
