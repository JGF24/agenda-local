import { beforeEach, describe, expect, it, vi } from "vitest";

// pagos.ts habla con Stripe y con Supabase: aquí se sustituyen los dos por dobles.
const rpc = vi.fn();
const crearDevolucion = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/supabase/servicio", () => ({
  servicioConfigurado: () => true,
  crearClienteServicio: () => ({ rpc }),
}));
vi.mock("stripe", () => {
  class StripeInvalidRequestError extends Error {
    code?: string;
  }
  class Stripe {
    static errors = { StripeInvalidRequestError };
    refunds = { create: crearDevolucion };
  }
  return { default: Stripe };
});

const { confirmarSesion, pagoDeLaSesion } = await import("../src/lib/pagos");

type Sesion = Parameters<typeof confirmarSesion>[0];
function sesion(cambios: Record<string, unknown> = {}): Sesion {
  return {
    id: "cs_test_1",
    payment_status: "paid",
    payment_intent: "pi_test_1",
    amount_total: 2000,
    metadata: { app: "agenda-local", pago: "7" },
    ...cambios,
  } as unknown as Sesion;
}

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_prueba");
  rpc.mockReset();
  crearDevolucion.mockReset();
  rpc.mockResolvedValue({ data: "ok", error: null });
  crearDevolucion.mockResolvedValue({ id: "re_1" });
});

describe("sesiones de Checkout", () => {
  it("solo reconoce las sesiones que crea esta web", () => {
    expect(pagoDeLaSesion({ metadata: { app: "agenda-local", pago: "7" } })).toBe(7);
    expect(pagoDeLaSesion({ metadata: { pago: "7" } })).toBeNull();
    expect(pagoDeLaSesion({ metadata: { app: "agenda-local", pago: "0" } })).toBeNull();
    expect(pagoDeLaSesion({ metadata: { app: "agenda-local", pago: "abc" } })).toBeNull();
    expect(pagoDeLaSesion({ metadata: null })).toBeNull();
  });

  it("no toca una sesión que no es suya, ni la devuelve", async () => {
    expect(await confirmarSesion(sesion({ metadata: { cliente: "otro-proyecto" } }))).toBe("ajena");
    expect(rpc).not.toHaveBeenCalled();
    expect(crearDevolucion).not.toHaveBeenCalled();
  });

  it("no confirma lo que Stripe aún no da por pagado", async () => {
    expect(await confirmarSesion(sesion({ payment_status: "unpaid" }))).toBe("pendiente");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("confirma con el importe que dice Stripe", async () => {
    expect(await confirmarSesion(sesion())).toBe("ok");
    expect(rpc).toHaveBeenCalledWith("confirmar_pago", { p_pago: 7, p_sesion: "cs_test_1", p_stripe_pago: "pi_test_1", p_importe: 2000 });
    expect(crearDevolucion).not.toHaveBeenCalled();
  });

  it("un aviso repetido no devuelve nada", async () => {
    rpc.mockResolvedValueOnce({ data: "ya", error: null });
    expect(await confirmarSesion(sesion())).toBe("ok");
    expect(crearDevolucion).not.toHaveBeenCalled();
  });

  it.each(["no_existe", "devolver", "importe"])("si la base de datos responde «%s», devuelve el dinero y lo apunta", async (respuesta) => {
    rpc.mockResolvedValueOnce({ data: respuesta, error: null });
    expect(await confirmarSesion(sesion())).toBe("devuelto");
    expect(crearDevolucion).toHaveBeenCalledWith({ payment_intent: "pi_test_1" }, { idempotencyKey: "devolucion-pago-7" });
    expect(rpc).toHaveBeenLastCalledWith("marcar_devuelto", { p_stripe_pago: "pi_test_1" });
  });

  it("si Stripe no puede devolver, responde fallo para que el aviso se reintente", async () => {
    rpc.mockResolvedValueOnce({ data: "devolver", error: null });
    crearDevolucion.mockRejectedValueOnce(new Error("Stripe caído"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await confirmarSesion(sesion())).toBe("fallo");
    expect(rpc).not.toHaveBeenCalledWith("marcar_devuelto", expect.anything());
  });

  it("si la base de datos falla, responde fallo", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "caída" } });
    expect(await confirmarSesion(sesion())).toBe("fallo");
  });
});
