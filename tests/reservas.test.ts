import { describe, expect, it } from "vitest";
import { diaSemana, diasSiguientes, fechaEn, mensajeReserva, rutaSegura, sumarDias } from "../src/lib/formato";
import { esquemaCita, esquemaPlaza } from "../src/lib/validacion";

describe("fechas en la zona del negocio", () => {
  it("el día cambia a medianoche de Madrid, no a la del servidor", () => {
    expect(fechaEn("Europe/Madrid", new Date("2026-12-15T22:59:00Z"))).toBe("2026-12-15");
    expect(fechaEn("Europe/Madrid", new Date("2026-12-15T23:00:00Z"))).toBe("2026-12-16");
  });

  it("suma días cruzando meses, años y cambios de hora", () => {
    expect(sumarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(sumarDias("2027-03-27", 2)).toBe("2027-03-29");
  });

  it("sabe qué día de la semana es", () => {
    expect(diaSemana("2026-12-14")).toBe(1); // lunes
    expect(diaSemana("2026-12-20")).toBe(7); // domingo
  });

  it("da los próximos días empezando por hoy", () => {
    expect(diasSiguientes("Europe/Madrid", 3, new Date("2026-12-15T10:00:00Z"))).toEqual(["2026-12-15", "2026-12-16", "2026-12-17"]);
  });
});

describe("volver después de entrar", () => {
  it("acepta rutas de la propia web", () => {
    expect(rutaSegura("/n/lua-estudio/reservar?servicio=3&dia=2026-12-15")).toBe("/n/lua-estudio/reservar?servicio=3&dia=2026-12-15");
  });

  it("no deja salir a otra web", () => {
    for (const malo of ["//malo.com", "https://malo.com", "javascript:alert(1)", "/\\malo.com", "", null, 3, "/panel\n"]) {
      expect(rutaSegura(malo), String(malo)).toBe("/panel");
    }
  });
});

describe("datos de una reserva", () => {
  it("acepta una cita bien formada", () => {
    const r = esquemaCita.parse({ slug: "lua-estudio", servicio: "3", empieza: "2026-12-15T09:30:00.000Z", recurso: "" });
    expect(r).toEqual({ slug: "lua-estudio", servicio: 3, empieza: "2026-12-15T09:30:00.000Z", recurso: null });
  });

  it("rechaza fechas, servicios o recursos raros", () => {
    expect(esquemaCita.safeParse({ slug: "lua-estudio", servicio: "3", empieza: "mañana", recurso: "" }).success).toBe(false);
    expect(esquemaCita.safeParse({ slug: "lua-estudio", servicio: "-1", empieza: "2026-12-15T09:30:00Z", recurso: "" }).success).toBe(false);
    expect(esquemaCita.safeParse({ slug: "lua-estudio", servicio: "3", empieza: "2026-12-15T09:30:00Z", recurso: "x" }).success).toBe(false);
    expect(esquemaCita.safeParse({ slug: "../panel", servicio: "3", empieza: "2026-12-15T09:30:00Z", recurso: "" }).success).toBe(false);
  });

  it("una plaza necesita una sesión válida", () => {
    expect(esquemaPlaza.safeParse({ slug: "forja-gym", sesion: "12" }).success).toBe(true);
    expect(esquemaPlaza.safeParse({ slug: "forja-gym", sesion: "1.5" }).success).toBe(false);
  });
});

describe("mensajes", () => {
  it("traduce los códigos de la base de datos y tiene uno para lo desconocido", () => {
    expect(mensajeReserva("completa")).toBe("Esa clase está completa.");
    expect(mensajeReserva("algo_raro")).toMatch(/Inténtalo de nuevo/);
  });
});
