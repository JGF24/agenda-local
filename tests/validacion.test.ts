import { describe, expect, it } from "vitest";
import { erroresPorCampo, esquemaLogin, esquemaNuevoNegocio, esquemaPerfil, esquemaRegistro, slugDesdeNombre } from "../src/lib/validacion";

describe("registro", () => {
  it("acepta datos correctos y limpia el email", () => {
    const r = esquemaRegistro.parse({ nombre: "  Ana López ", email: " ANA@Ejemplo.com ", clave: "secreta123" });
    expect(r).toEqual({ nombre: "Ana López", email: "ana@ejemplo.com", clave: "secreta123" });
  });

  it("rechaza contraseñas cortas y emails mal escritos, con un mensaje por campo", () => {
    const r = esquemaRegistro.safeParse({ nombre: "A", email: "no-es-email", clave: "123" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errores = erroresPorCampo(r.error);
      expect(Object.keys(errores).sort()).toEqual(["clave", "email", "nombre"]);
      expect(errores.clave).toBe("Mínimo 8 caracteres");
    }
  });
});

describe("login", () => {
  it("pide la contraseña", () => {
    expect(esquemaLogin.safeParse({ email: "ana@ejemplo.com", clave: "" }).success).toBe(false);
  });
});

describe("perfil", () => {
  it("acepta el teléfono vacío o con prefijo", () => {
    expect(esquemaPerfil.safeParse({ nombre: "Ana", telefono: "" }).success).toBe(true);
    expect(esquemaPerfil.safeParse({ nombre: "Ana", telefono: "+34 600 123 456" }).success).toBe(true);
  });

  it("rechaza letras en el teléfono", () => {
    expect(esquemaPerfil.safeParse({ nombre: "Ana", telefono: "llámame" }).success).toBe(false);
  });
});

describe("nuevo negocio", () => {
  it("acepta un negocio correcto y pasa la dirección a minúsculas", () => {
    const r = esquemaNuevoNegocio.parse({ nombre: "Lúa Estudio", slug: "Lua-Estudio", sector: "peluqueria" });
    expect(r.slug).toBe("lua-estudio");
  });

  it("rechaza direcciones con espacios, acentos, guiones al principio o al final", () => {
    for (const malo of ["lua estudio", "lúa", "-lua", "lua-", "lua--estudio", "ab"]) {
      expect(esquemaNuevoNegocio.safeParse({ nombre: "Lúa", slug: malo, sector: "otro" }).success, malo).toBe(false);
    }
  });

  it("rechaza sectores que no existen", () => {
    expect(esquemaNuevoNegocio.safeParse({ nombre: "Lúa", slug: "lua", sector: "restaurante" }).success).toBe(false);
  });

  it("propone la dirección a partir del nombre", () => {
    expect(slugDesdeNombre("Lúa Estudio")).toBe("lua-estudio");
    expect(slugDesdeNombre("  Talleres Rodas & Cía. ")).toBe("talleres-rodas-cia");
  });
});
