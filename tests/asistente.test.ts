import { beforeEach, describe, expect, it, vi } from "vitest";

// asistente.ts habla con Claude y con Supabase: aquí se sustituyen por dobles.
const rpc = vi.fn();
const huecosLibres = vi.fn();
const sesionesConPlazas = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/supabase/servicio", () => ({ servicioConfigurado: () => true, crearClienteServicio: () => ({ rpc }) }));
vi.mock("../src/lib/supabase/servidor", () => ({ crearClienteServidor: async () => ({ rpc }) }));
vi.mock("../src/lib/datos", () => ({ huecosLibres, sesionesConPlazas }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class {} }));

const { ejecutarHerramienta, HERRAMIENTAS } = await import("../src/lib/asistente");
const { contextoAhora, instruccionesAsistente, limiteDiario, trocearRespuesta } = await import("../src/lib/asistente-instrucciones");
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
    expect(salida).toMatchObject({ hecho: false, enlace: "/login?volver=%2Fn%2Flua-estudio" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lo que se paga al reservar se manda a la web, sin apartar el hueco", async () => {
    const salida = await ejecutarHerramienta("reservar_cita", { servicio_id: 4, empieza: "2030-01-07T17:00:00Z", recurso_id: 3 }, ctx);
    expect(salida).toMatchObject({ hecho: false, enlace: "/n/lua-estudio/reservar?servicio=4&dia=2030-01-07" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("reserva una cita que se paga en el local con la sesión de la persona", async () => {
    const salida = await ejecutarHerramienta("reservar_cita", { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 }, ctx);
    expect(rpc).toHaveBeenCalledWith("reservar_cita", { p_servicio: 1, p_empieza: "2030-01-07T09:30:00Z", p_recurso: 3 });
    expect(salida).toMatchObject({ hecho: true, enlace: "/panel/reservas" });
  });

  it("explica por qué no se ha podido reservar", async () => {
    rpc.mockResolvedValue({ data: "ocupado", error: null });
    expect(await ejecutarHerramienta("reservar_cita", { servicio_id: 1, empieza: "2030-01-07T09:30:00Z", recurso_id: 3 }, ctx)).toMatchObject({
      hecho: false,
      motivo: expect.stringMatching(/justo antes/),
    });
  });

  it("reserva plaza solo en clases de este negocio", async () => {
    sesionesConPlazas.mockResolvedValue([{ id: 50, empieza: "2030-01-07T18:00:00Z", duracion_min: 60, aforo: 12, ocupadas: 4, servicio_id: 7, servicio: "Yoga", recurso: "Sala", reservada: false }]);
    await expect(ejecutarHerramienta("reservar_plaza", { sesion_id: 51 }, ctx)).rejects.toThrow(/no existe/);
    expect(await ejecutarHerramienta("reservar_plaza", { sesion_id: 50 }, ctx)).toMatchObject({ hecho: true, clase: "Yoga" });
    expect(rpc).toHaveBeenCalledWith("reservar_plaza", { p_sesion: 50 });
  });

  it("rechaza herramientas que no existen", async () => {
    await expect(ejecutarHerramienta("borrar_todo", {}, ctx)).rejects.toThrow(/No existe/);
  });
});
