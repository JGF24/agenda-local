import { describe, expect, it } from "vitest";
import { esquemaAsignacion, esquemaClase, esquemaDatosNegocio, esquemaEmpleado, esquemaRecurso, esquemaServicio, esquemaTramo } from "../src/lib/validacion";

const servicioBase = {
  id: "",
  nombre: " Corte ",
  categoria: "Corte",
  descripcion: "",
  precio: "18.5",
  precio_texto: "",
  duracion_min: "30",
  tipo: "cita",
  aforo: "12",
  reservable: "on",
  activo: "on",
  cobro: "local",
  senal: "",
};

describe("esquemaServicio", () => {
  it("convierte el formulario en un servicio", () => {
    expect(esquemaServicio.parse(servicioBase)).toEqual({
      id: null,
      nombre: "Corte",
      categoria: "Corte",
      descripcion: "",
      precio: 18.5,
      precio_texto: "",
      duracion_min: 30,
      tipo: "cita",
      aforo: 1, // una cita siempre es para una persona
      reservable: true,
      activo: true,
      cobro: "local",
      senal_centimos: null,
    });
  });

  it("deja el precio y la duración vacíos como null, y las casillas sin marcar como false", () => {
    const s = esquemaServicio.parse({ ...servicioBase, id: "7", precio: "", duracion_min: "", tipo: "clase", reservable: null, activo: undefined });
    expect(s).toMatchObject({ id: 7, precio: null, duracion_min: null, aforo: 12, reservable: false, activo: false });
  });

  it("rechaza precios negativos y duraciones fuera de rango", () => {
    expect(esquemaServicio.safeParse({ ...servicioBase, precio: "-1" }).success).toBe(false);
    expect(esquemaServicio.safeParse({ ...servicioBase, duracion_min: "2" }).success).toBe(false);
    expect(esquemaServicio.safeParse({ ...servicioBase, tipo: "mesa" }).success).toBe(false);
    expect(esquemaServicio.safeParse({ ...servicioBase, nombre: "  " }).success).toBe(false);
  });

  it("pasa la señal a céntimos y la ignora si se cobra en el local", () => {
    expect(esquemaServicio.parse({ ...servicioBase, cobro: "senal", senal: "5.5" })).toMatchObject({ cobro: "senal", senal_centimos: 550 });
    expect(esquemaServicio.parse({ ...servicioBase, cobro: "local", senal: "5" })).toMatchObject({ cobro: "local", senal_centimos: null });
    expect(esquemaServicio.parse({ ...servicioBase, cobro: "total" })).toMatchObject({ cobro: "total", senal_centimos: null });
  });

  it("exige una señal válida y un precio para cobrar al reservar", () => {
    expect(esquemaServicio.safeParse({ ...servicioBase, cobro: "senal", senal: "" }).error?.issues[0].path).toEqual(["senal"]);
    expect(esquemaServicio.safeParse({ ...servicioBase, cobro: "senal", senal: "0.2" }).success).toBe(false);
    expect(esquemaServicio.safeParse({ ...servicioBase, cobro: "senal", senal: "20" }).error?.issues[0].path).toEqual(["senal"]);
    expect(esquemaServicio.safeParse({ ...servicioBase, cobro: "total", precio: "" }).error?.issues[0].path).toEqual(["precio"]);
    expect(esquemaServicio.safeParse({ ...servicioBase, cobro: "regalo" }).success).toBe(false);
  });
});

describe("esquemaTramo", () => {
  it("acepta un tramo normal", () => {
    expect(esquemaTramo.parse({ dia_semana: "2", abre: "09:30", cierra: "14:00" })).toEqual({ dia_semana: 2, abre: "09:30", cierra: "14:00" });
  });
  it("exige cerrar después de abrir y un día de 1 a 7", () => {
    const r = esquemaTramo.safeParse({ dia_semana: "1", abre: "14:00", cierra: "09:00" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["cierra"]);
    expect(esquemaTramo.safeParse({ dia_semana: "8", abre: "09:00", cierra: "10:00" }).success).toBe(false);
    expect(esquemaTramo.safeParse({ dia_semana: "1", abre: "9", cierra: "10:00" }).success).toBe(false);
  });
});

describe("esquemaClase", () => {
  it("el profesional es opcional", () => {
    expect(esquemaClase.parse({ servicio: "3", dia_semana: "5", hora: "18:30", recurso: "" })).toEqual({ servicio: 3, dia_semana: 5, hora: "18:30", recurso: null });
  });
});

describe("esquemaRecurso y esquemaAsignacion", () => {
  it("valida el tipo de recurso", () => {
    const base = { id: "", tipo: "elevador", nombre: "Elevador 1", descripcion: "", capacidad: "1", activo: "on" };
    expect(esquemaRecurso.parse(base)).toMatchObject({ id: null, tipo: "elevador", capacidad: 1, activo: true });
    expect(esquemaRecurso.safeParse({ ...base, tipo: "mesa" }).success).toBe(false);
  });
  it("convierte las casillas marcadas en una lista de ids", () => {
    expect(esquemaAsignacion.parse({ recurso: "4", servicios: ["1", "2"] })).toEqual({ recurso: 4, servicios: [1, 2] });
    expect(esquemaAsignacion.parse({ recurso: "4", servicios: [] })).toEqual({ recurso: 4, servicios: [] });
    expect(esquemaAsignacion.safeParse({ recurso: "4", servicios: ["x"] }).success).toBe(false);
  });
});

describe("esquemaEmpleado y esquemaDatosNegocio", () => {
  it("normaliza el email", () => {
    expect(esquemaEmpleado.parse({ email: " Bea@Ejemplo.COM " })).toEqual({ email: "bea@ejemplo.com" });
  });
  it("permite dejar el email de contacto vacío", () => {
    const datos = { nombre: "Lúa", descripcion: "", ciudad: "Vigo", direccion: "", telefono: "", email: "", publicado: "on", horas_cancelacion: "24" };
    expect(esquemaDatosNegocio.parse(datos)).toMatchObject({ email: "", publicado: true, horas_cancelacion: 24 });
    expect(esquemaDatosNegocio.safeParse({ ...datos, horas_cancelacion: "200" }).success).toBe(false);
    expect(esquemaDatosNegocio.safeParse({ ...datos, telefono: "abc" }).success).toBe(false);
  });
});
