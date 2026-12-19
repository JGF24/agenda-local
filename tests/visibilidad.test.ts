import { describe, expect, it } from "vitest";
import { datosEstructurados, enlaceResenas, fichaParaDirectorios, horarioEnTexto, jsonLd, revisarVisibilidad, textoLlms } from "../src/lib/visibilidad";
import type { FichaNegocio } from "../src/lib/tipos";

const servicio = (id: number, nombre: string, precio: number | null, reservable = true) => ({
  id,
  categoria: "",
  nombre,
  descripcion: "",
  precio,
  precio_texto: "",
  duracion_min: 45,
  reservable,
  tipo: "cita" as const,
  aforo: 1,
  orden: id,
  cobro: "local" as const,
  senal_centimos: null,
});

const negocio: FichaNegocio = {
  id: "n1",
  slug: "talleres-rodas",
  nombre: "Talleres Rodas",
  sector: "taller",
  ciudad: "Lugo",
  direccion: "Rúa do Exemplo 8, 27003 Lugo",
  telefono: "600 000 000",
  email: "taller@ejemplo.com",
  descripcion: "Taller mecánico en Lugo: revisiones, cambio de aceite, frenos, neumáticos, pre-ITV y diagnosis. Pide cita online.",
  zona_horaria: "Europe/Madrid",
  horas_cancelacion: 24,
  tema: {},
  contenido: { faq: [{ pregunta: "¿Cómo pago?", respuesta: "Con tarjeta o Bizum." }] },
  publicado: true,
  demo: false,
  servicios: [servicio(1, "Cambio de aceite", 69), servicio(2, "Pre-ITV", 35), servicio(3, "Reparación de averías", null, false)],
  recursos: [],
  horario: [
    { dia_semana: 1, abre: "15:30:00", cierra: "19:30:00" },
    { dia_semana: 1, abre: "08:30:00", cierra: "13:30:00" },
    { dia_semana: 6, abre: "09:00:00", cierra: "13:00:00" },
  ],
};

describe("visibilidad", () => {
  it("genera los datos estructurados de un taller con horario, precios y botón de reservar", () => {
    const [local, faq] = datosEstructurados(negocio, "https://demo.test");
    expect(local).toMatchObject({
      "@type": "AutoRepair",
      name: "Talleres Rodas",
      url: "https://demo.test/n/talleres-rodas",
      telephone: "600 000 000",
      address: { "@type": "PostalAddress", addressLocality: "Lugo", addressCountry: "ES" },
      potentialAction: { "@type": "ReserveAction", target: { urlTemplate: "https://demo.test/n/talleres-rodas/reservar" } },
    });
    expect(local.openingHoursSpecification).toContainEqual({ "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "09:00", closes: "13:00" });
    expect((local.hasOfferCatalog as { itemListElement: unknown[] }).itemListElement).toHaveLength(2);
    expect(faq).toMatchObject({ "@type": "FAQPage", mainEntity: [{ name: "¿Cómo pago?" }] });
  });

  it("no deja cerrar la etiqueta script desde los datos", () => {
    expect(jsonLd({ texto: "</script><script>alert(1)</script>" })).not.toContain("</script>");
  });

  it("escribe el horario por días, ordenado, y avisa en llms.txt si es de la demo", () => {
    expect(horarioEnTexto(negocio)[0]).toBe("Lunes: 08:30–13:30, 15:30–19:30");
    expect(horarioEnTexto(negocio)[6]).toBe("Domingo: cerrado");
    expect(textoLlms(negocio, "https://demo.test")).toContain("- Cambio de aceite: 69 € (45 min, se reserva online)");
    expect(textoLlms({ ...negocio, demo: true })).toContain("ficticio");
    expect(fichaParaDirectorios(negocio, "https://demo.test")).toContain("Enlace para reservar: https://demo.test/n/talleres-rodas/reservar");
  });

  it("solo hace el enlace de reseñas con un Place ID válido", () => {
    expect(enlaceResenas("ChIJN1t_tDeuEmsRUsoyG83frY4")).toBe("https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4");
    expect(enlaceResenas("abc&x=1")).toBeNull();
    expect(enlaceResenas(undefined)).toBeNull();
  });

  it("puntúa lo que tiene el negocio y dice qué le falta", () => {
    const { puntos, comprobaciones } = revisarVisibilidad(negocio);
    expect(puntos).toBeLessThan(100);
    expect(comprobaciones.find((c) => c.clave === "google")?.ok).toBe(false);
    expect(comprobaciones.find((c) => c.clave === "faq")?.ok).toBe(false);
    const completo = revisarVisibilidad({
      ...negocio,
      contenido: { faq: [1, 2, 3].map((i) => ({ pregunta: `P${i}`, respuesta: "R" })), google: { perfil: "https://g.page/x", placeId: "ChIJN1t_tDeuEmsRUsoyG83frY4" } },
    });
    expect(completo.puntos).toBe(100);
  });
});
