import { DIAS_SEMANA, NOMBRE_SECTOR, type FichaNegocio, type Sector } from "./tipos";

/**
 * Visibilidad de cada negocio en buscadores (Google, Bing) y en asistentes de IA
 * (ChatGPT, Claude, Perplexity...). Funciones puras: datos estructurados de
 * schema.org, el resumen en texto (llms.txt), la ficha para directorios y la
 * revisión de lo que le falta a un negocio.
 */

/** Dirección pública de la web, sin barra final. */
export function sitioUrl(): string {
  return (process.env.SITIO_URL || "https://agenda-local.julian-dev-es.workers.dev").replace(/\/+$/, "");
}

/** Tipo de schema.org de cada sector. */
const TIPO_SCHEMA: Record<Sector, string> = {
  peluqueria: "HairSalon",
  fisioterapia: "Physiotherapy",
  taller: "AutoRepair",
  gimnasio: "ExerciseGym",
  otro: "LocalBusiness",
};

const DIAS_SCHEMA = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const hora = (h: string) => h.slice(0, 5);

/** Horario agrupado por día: «Lunes: 9:30–14:00, 16:00–20:00». */
export function horarioEnTexto(negocio: Pick<FichaNegocio, "horario">): string[] {
  return DIAS_SEMANA.map((nombre, i) => {
    const tramos = negocio.horario.filter((t) => t.dia_semana === i + 1).sort((a, b) => a.abre.localeCompare(b.abre));
    return `${nombre}: ${tramos.length ? tramos.map((t) => `${hora(t.abre)}–${hora(t.cierra)}`).join(", ") : "cerrado"}`;
  });
}

function precioEnTexto(s: FichaNegocio["servicios"][number]): string {
  if (s.precio_texto) return s.precio_texto;
  if (s.precio == null) return "";
  return `${s.precio.toLocaleString("es-ES", { minimumFractionDigits: Number.isInteger(s.precio) ? 0 : 2 })} €`;
}

/** Datos estructurados (JSON-LD) del negocio: lo que Google y Bing leen para entenderlo. */
export function datosEstructurados(negocio: FichaNegocio, sitio = sitioUrl()): Record<string, unknown>[] {
  const web = `${sitio}/n/${negocio.slug}`;
  const conPrecio = negocio.servicios.filter((s) => s.precio != null);
  const google = negocio.contenido.google?.perfil;
  const local: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": TIPO_SCHEMA[negocio.sector],
    "@id": `${web}#negocio`,
    name: negocio.nombre,
    description: negocio.descripcion || undefined,
    url: web,
    telephone: negocio.telefono || undefined,
    email: negocio.email || undefined,
    address: negocio.direccion
      ? { "@type": "PostalAddress", streetAddress: negocio.direccion, addressLocality: negocio.ciudad || undefined, addressCountry: "ES" }
      : undefined,
    openingHoursSpecification: negocio.horario.length
      ? negocio.horario.map((t) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: DIAS_SCHEMA[t.dia_semana - 1], opens: hora(t.abre), closes: hora(t.cierra) }))
      : undefined,
    hasOfferCatalog: conPrecio.length
      ? {
          "@type": "OfferCatalog",
          name: negocio.contenido.textosServicios?.titulo ?? "Servicios",
          itemListElement: conPrecio.map((s) => ({
            "@type": "Offer",
            price: s.precio,
            priceCurrency: "EUR",
            itemOffered: { "@type": "Service", name: s.nombre, description: s.descripcion || undefined },
          })),
        }
      : undefined,
    potentialAction: negocio.servicios.some((s) => s.reservable)
      ? { "@type": "ReserveAction", target: { "@type": "EntryPoint", urlTemplate: `${web}/reservar`, inLanguage: "es" } }
      : undefined,
    sameAs: google ? [google] : undefined,
  };
  const lista: Record<string, unknown>[] = [local];
  const faq = negocio.contenido.faq ?? [];
  if (faq.length) {
    lista.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.pregunta, acceptedAnswer: { "@type": "Answer", text: f.respuesta } })),
    });
  }
  return lista;
}

/** JSON para meter en <script type="application/ld+json"> sin que se pueda cerrar la etiqueta. */
export function jsonLd(datos: unknown): string {
  return JSON.stringify(datos).replace(/</g, "\\u003c");
}

/** Resumen del negocio en Markdown para asistentes de IA (/n/<negocio>/llms.txt). */
export function textoLlms(negocio: FichaNegocio, sitio = sitioUrl()): string {
  const web = `${sitio}/n/${negocio.slug}`;
  const lineas = [
    `# ${negocio.nombre}`,
    "",
    `> ${negocio.descripcion || `${NOMBRE_SECTOR[negocio.sector]} en ${negocio.ciudad}`}`,
    "",
    ...(negocio.demo ? ["Aviso: es un negocio ficticio de la demostración de Agenda Local. No existe.", ""] : []),
    "## Datos",
    `- Tipo: ${NOMBRE_SECTOR[negocio.sector]}`,
    ...(negocio.direccion ? [`- Dirección: ${negocio.direccion}${negocio.ciudad && !negocio.direccion.includes(negocio.ciudad) ? `, ${negocio.ciudad}` : ""}`] : []),
    ...(negocio.telefono ? [`- Teléfono: ${negocio.telefono}`] : []),
    ...(negocio.email ? [`- Email: ${negocio.email}`] : []),
    `- Web: ${web}`,
    `- Reservar online: ${web}/reservar`,
    "",
    "## Horario",
    ...horarioEnTexto(negocio).map((l) => `- ${l}`),
    "",
    `## ${negocio.contenido.textosServicios?.titulo ?? "Servicios"}`,
    ...negocio.servicios.map((s) => {
      const precio = precioEnTexto(s);
      const extra = [s.duracion_min ? `${s.duracion_min} min` : "", s.reservable ? "se reserva online" : ""].filter(Boolean).join(", ");
      return `- ${s.nombre}${precio ? `: ${precio}` : ""}${extra ? ` (${extra})` : ""}${s.descripcion ? `. ${s.descripcion}` : ""}`;
    }),
  ];
  const faq = negocio.contenido.faq ?? [];
  if (faq.length) lineas.push("", "## Preguntas frecuentes", ...faq.flatMap((f) => [`### ${f.pregunta}`, f.respuesta, ""]));
  return lineas.join("\n").trim() + "\n";
}

/** Ficha con los mismos datos para Google Business, Bing Places, Apple y directorios: que coincidan en todos lados. */
export function fichaParaDirectorios(negocio: FichaNegocio, sitio = sitioUrl()): string {
  return [
    `Nombre: ${negocio.nombre}`,
    `Categoría: ${NOMBRE_SECTOR[negocio.sector]}`,
    `Dirección: ${negocio.direccion || "(falta)"}`,
    `Teléfono: ${negocio.telefono || "(falta)"}`,
    `Web: ${sitio}/n/${negocio.slug}`,
    `Enlace para reservar: ${sitio}/n/${negocio.slug}/reservar`,
    "",
    "Horario:",
    ...horarioEnTexto(negocio),
    "",
    "Descripción:",
    negocio.descripcion || "(falta)",
  ].join("\n");
}

/** Enlace que abre directamente «Escribir una reseña» en Google, a partir del Place ID. */
export function enlaceResenas(placeId: string | undefined): string | null {
  const id = (placeId ?? "").trim();
  return /^[A-Za-z0-9_-]{10,200}$/.test(id) ? `https://search.google.com/local/writereview?placeid=${id}` : null;
}

export type Comprobacion = { clave: string; ok: boolean; titulo: string; consejo: string; peso: number };

/** Lo que tiene y lo que le falta a un negocio para que lo encuentren, con una puntuación de 0 a 100. */
export function revisarVisibilidad(negocio: FichaNegocio): { puntos: number; comprobaciones: Comprobacion[] } {
  const servicios = negocio.servicios;
  const faq = negocio.contenido.faq ?? [];
  const comprobaciones: Comprobacion[] = [
    { clave: "publicada", ok: negocio.publicado, titulo: "Web publicada", consejo: "Publícala en «Datos y web»: si no, nadie puede encontrarla.", peso: 15 },
    {
      clave: "contacto",
      ok: Boolean(negocio.direccion && negocio.ciudad && negocio.telefono),
      titulo: "Dirección, ciudad y teléfono",
      consejo: "Rellénalos en «Datos y web», igual que en tu perfil de Google: los buscadores comparan que coincidan.",
      peso: 15,
    },
    {
      clave: "descripcion",
      ok: negocio.descripcion.length >= 80,
      titulo: "Descripción con lo que haces y dónde",
      consejo: "Escribe al menos dos frases con tus servicios y tu ciudad (por ejemplo «Peluquería en A Coruña: corte, color…»).",
      peso: 10,
    },
    { clave: "horario", ok: negocio.horario.length > 0, titulo: "Horario de apertura", consejo: "Añádelo en «Horario». Es lo que más se pregunta.", peso: 10 },
    {
      clave: "precios",
      ok: servicios.length >= 3 && servicios.filter((s) => s.precio != null || s.precio_texto).length >= Math.ceil(servicios.length / 2),
      titulo: "Servicios con precio",
      consejo: "Pon al menos tres servicios y el precio de la mayoría. Los asistentes de IA citan precios concretos.",
      peso: 10,
    },
    {
      clave: "faq",
      ok: faq.length >= 3,
      titulo: "Al menos tres preguntas frecuentes",
      consejo: "Responde lo que te preguntan siempre (aparcamiento, formas de pago, si hace falta cita). Es el formato que más citan los asistentes de IA.",
      peso: 10,
    },
    {
      clave: "reservas",
      ok: servicios.some((s) => s.reservable),
      titulo: "Reserva online",
      consejo: "Marca algún servicio como reservable: Google puede enseñar el botón «Reservar» con tu enlace.",
      peso: 10,
    },
    {
      clave: "google",
      ok: Boolean(negocio.contenido.google?.perfil),
      titulo: "Perfil de Google Business enlazado",
      consejo: "Crea o reclama tu perfil en business.google.com, verifícalo y pega aquí su enlace.",
      peso: 15,
    },
    {
      clave: "resenas",
      ok: Boolean(enlaceResenas(negocio.contenido.google?.placeId)),
      titulo: "Enlace para pedir reseñas",
      consejo: "Pega el Place ID de tu negocio para tener el enlace directo a «Escribir una reseña».",
      peso: 5,
    },
  ];
  const total = comprobaciones.reduce((n, c) => n + c.peso, 0);
  const puntos = Math.round((comprobaciones.filter((c) => c.ok).reduce((n, c) => n + c.peso, 0) / total) * 100);
  return { puntos, comprobaciones };
}
