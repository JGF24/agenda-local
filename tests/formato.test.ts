import { describe, expect, it } from "vitest";
import { abiertoAhora, agrupar, ahoraEn, avisoCobro, centimos, duracion, etiquetaCobro, horaCorta, importeAlReservar, mayuscula, plazoCancelacion, precioServicio } from "../src/lib/formato";
import type { Tramo } from "../src/lib/tipos";

describe("precio de un servicio", () => {
  it("usa el texto propio si lo tiene", () => {
    expect(precioServicio({ precio: 75, precio_texto: "desde 75 €" })).toBe("desde 75 €");
  });
  it("si no, formatea el precio en euros", () => {
    expect(precioServicio({ precio: 28, precio_texto: "" })).toMatch(/^28\s€$/);
  });
  it("sin precio ni texto no enseña nada", () => {
    expect(precioServicio({ precio: null, precio_texto: "" })).toBe("");
  });
});

describe("duración", () => {
  it("escribe horas y minutos", () => {
    expect(duracion(45)).toBe("45 min");
    expect(duracion(60)).toBe("1 h");
    expect(duracion(150)).toBe("2 h 30 min");
    expect(duracion(null)).toBe("");
  });
});

describe("horario", () => {
  // Martes de 9:30 a 14:00 y de 16:00 a 20:00 (jornada partida).
  const horario: Tramo[] = [
    { dia_semana: 2, abre: "09:30:00", cierra: "14:00:00" },
    { dia_semana: 2, abre: "16:00:00", cierra: "20:00:00" },
  ];
  // 15 de diciembre de 2026 es martes. En invierno Madrid va una hora por delante de UTC.
  const martesA = (horaUtc: string) => new Date(`2026-12-15T${horaUtc}:00Z`);

  it("calcula el día y la hora en la zona del negocio, no en la del servidor", () => {
    expect(ahoraEn("Europe/Madrid", martesA("23:30"))).toEqual({ dia: 3, minutos: 30 });
  });

  it("está abierto dentro de un tramo y cerrado entre tramos", () => {
    expect(abiertoAhora(horario, "Europe/Madrid", martesA("09:00"))).toBe(true); // 10:00 en Madrid
    expect(abiertoAhora(horario, "Europe/Madrid", martesA("14:00"))).toBe(false); // 15:00, cerrado a mediodía
    expect(abiertoAhora(horario, "Europe/Madrid", martesA("18:59"))).toBe(true); // 19:59
  });

  it("a la hora de cerrar ya está cerrado", () => {
    expect(abiertoAhora(horario, "Europe/Madrid", martesA("19:00"))).toBe(false); // 20:00
  });

  it("un día sin tramos está cerrado", () => {
    expect(abiertoAhora(horario, "Europe/Madrid", new Date("2026-12-14T10:00:00Z"))).toBe(false); // lunes
  });

  it("acorta las horas", () => {
    expect(horaCorta("09:30:00")).toBe("9:30");
    expect(horaCorta("20:00:00")).toBe("20:00");
  });
});

describe("agrupar", () => {
  it("respeta el orden de aparición de cada grupo", () => {
    const r = agrupar([{ c: "Corte" }, { c: "Color" }, { c: "Corte" }], (x) => x.c);
    expect(r.map((g) => [g.clave, g.items.length])).toEqual([["Corte", 2], ["Color", 1]]);
  });
});

describe("mayúscula inicial", () => {
  it("solo cambia la primera letra", () => {
    expect(mayuscula("martes, 15 de diciembre")).toBe("Martes, 15 de diciembre");
    expect(mayuscula("ñu")).toBe("Ñu");
    expect(mayuscula("")).toBe("");
  });
});

describe("cobro al reservar", () => {
  const senal = { cobro: "senal" as const, senal_centimos: 2000, precio: 75 };
  const total = { cobro: "total" as const, senal_centimos: null, precio: 42.5 };
  const local = { cobro: "local" as const, senal_centimos: null, precio: 28 };

  it("calcula el importe en céntimos", () => {
    expect(importeAlReservar(senal)).toBe(2000);
    expect(importeAlReservar(total)).toBe(4250);
    expect(importeAlReservar(local)).toBe(0);
    expect(centimos(4250).replace(/\s/g, " ")).toBe("42,50 €");
  });

  it("explica qué se paga y cuándo se devuelve", () => {
    expect(etiquetaCobro(senal)?.replace(/\s/g, " ")).toBe("Señal 20 €");
    expect(etiquetaCobro(local)).toBeNull();
    expect(avisoCobro(senal, 24)).toContain("al menos 24 h");
    expect(avisoCobro(total, 0)).toContain("antes de que empiece");
    expect(avisoCobro(local, 24)).toBeNull();
    expect(plazoCancelacion(48)).toBe("2 días");
  });
});
