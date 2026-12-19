// Tipos de los datos de Agenda Local. Siguen las tablas de supabase/migrations.

export const ROLES = ["duenio", "empleado", "cliente"] as const;
/** Papel de una persona dentro de un negocio. */
export type Rol = (typeof ROLES)[number];

export const SECTORES = ["peluqueria", "fisioterapia", "taller", "gimnasio", "otro"] as const;
export type Sector = (typeof SECTORES)[number];

/** cita: con un profesional o un recurso (p. ej. un elevador del taller) · clase: plazas con aforo */
export type TipoReserva = "cita" | "clase";

/** profesional: una persona del equipo · sala: un espacio con aforo · elevador: un puesto del taller */
export type TipoRecurso = "profesional" | "sala" | "elevador";

export type Perfil = {
  id: string;
  nombre: string;
  email: string;
  telefono: string;
  /** Cuenta de demostración: solo ve datos inventados y no puede cambiar los suyos. */
  demo: boolean;
};

/** Colores y tipografía de la web pública de un negocio. */
export type Tema = {
  primario: string;
  acento: string;
  fondo: string;
  superficie: string;
  texto: string;
  suave: string;
  borde: string;
  textoSobrePrimario: string;
  fuenteTitulos: "serif" | "fraunces" | "display";
};

/** Textos de la web pública de un negocio (columna «contenido»). Todo es opcional. */
export type Contenido = {
  hero?: { etiqueta: string; titulo: string; subtitulo: string; cta: string; destacados: string[] };
  sobre?: { titulo: string; texto: string[]; datos: { valor: string; etiqueta: string }[] };
  opiniones?: { autor: string; texto: string; estrellas: number }[];
  faq?: { pregunta: string; respuesta: string }[];
  reserva?: { titulo: string; texto: string };
  textosServicios?: { titulo: string; subtitulo: string; nota: string };
  /** Perfil del negocio en Google (lo rellena el dueño en la pestaña Visibilidad). */
  google?: { perfil?: string; placeId?: string };
};

export type Negocio = {
  id: string;
  slug: string;
  nombre: string;
  sector: Sector;
  ciudad: string;
  direccion: string;
  telefono: string;
  email: string;
  descripcion: string;
  zona_horaria: string;
  /** Horas de antelación para cancelar una reserva pagada y que se devuelva el dinero. */
  horas_cancelacion: number;
  tema: Partial<Tema>;
  contenido: Contenido;
  publicado: boolean;
  demo: boolean;
  /** Agenda Local ha revisado el negocio y puede publicar su web. */
  aprobado?: boolean;
  /** El dueño ha pedido publicar y espera la aprobación. */
  pide_publicar?: boolean;
};

/** Lo que sale en el directorio de la portada. */
export type NegocioResumen = Pick<Negocio, "id" | "slug" | "nombre" | "sector" | "ciudad" | "descripcion" | "tema">;

export type Servicio = {
  id: number;
  categoria: string;
  nombre: string;
  descripcion: string;
  precio: number | null;
  precio_texto: string;
  duracion_min: number | null;
  reservable: boolean;
  tipo: TipoReserva;
  aforo: number;
  orden: number;
  /** Cómo se cobra: en el local, una señal al reservar o el total al reservar. */
  cobro: Cobro;
  /** Señal en céntimos (solo si cobro = «senal»). */
  senal_centimos: number | null;
};

export type Cobro = "local" | "senal" | "total";

export type Recurso = {
  id: number;
  tipo: TipoRecurso;
  nombre: string;
  descripcion: string;
  capacidad: number;
  orden: number;
};

/** Un tramo de apertura. dia_semana: 1 = lunes ... 7 = domingo. Horas «HH:MM:SS». */
export type Tramo = { dia_semana: number; abre: string; cierra: string };

/** Todo lo que necesita la web pública de un negocio. */
export type FichaNegocio = Negocio & { servicios: Servicio[]; recursos: Recurso[]; horario: Tramo[] };

/** Un negocio del que el usuario es miembro, con su papel. */
export type MiNegocio = Pick<Negocio, "id" | "slug" | "nombre" | "sector" | "publicado" | "demo"> & { rol: Rol };

export const NOMBRE_ROL: Record<Rol, string> = {
  duenio: "Dueño",
  empleado: "Equipo",
  cliente: "Cliente",
};

export const NOMBRE_SECTOR: Record<Sector, string> = {
  peluqueria: "Peluquería",
  fisioterapia: "Fisioterapia",
  taller: "Taller mecánico",
  gimnasio: "Gimnasio",
  otro: "Otro",
};

export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"] as const;

/** Estado que devuelven las acciones de los formularios. */
export type EstadoFormulario = {
  ok?: boolean;
  mensaje?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
};

/** Un hueco libre para una cita. */
/** Una hora libre con su profesional y, si el negocio usa puestos (elevadores), el puesto que ocuparía. */
export type Hueco = { empieza: string; recurso_id: number; recurso: string; puesto_id: number | null; puesto: string | null };

/** Una sesión de clase con sus plazas (función sesiones_con_plazas). */
export type SesionConPlazas = {
  id: number;
  empieza: string;
  duracion_min: number;
  aforo: number;
  ocupadas: number;
  servicio_id: number;
  servicio: string;
  recurso: string;
  /** true si quien consulta ya tiene plaza */
  reservada: boolean;
};

export type EstadoReserva = "confirmada" | "cancelada";

export type EstadoPago = "pendiente" | "pagado" | "por_devolver" | "devuelto";

/** El pago con tarjeta de una reserva (si el servicio se cobra al reservar). */
export type PagoReserva = {
  id: number;
  concepto: "senal" | "total";
  importe_centimos: number;
  estado: EstadoPago;
  stripe_url: string | null;
};

/** Un cobro en la lista del panel. */
export type CobroNegocio = PagoReserva & {
  creado: string;
  pagado_en: string | null;
  devuelto_en: string | null;
  reserva: { empieza: string; estado: EstadoReserva; servicio: { nombre: string } | null } | null;
  cliente: { nombre: string; email: string } | null;
};

/** Una reserva tal como la ve su cliente en «Mis reservas». */
export type MiReserva = {
  id: number;
  empieza: string;
  termina: string;
  estado: EstadoReserva;
  /** Si no es null, la reserva espera el pago hasta esa hora. */
  pago_pendiente_hasta: string | null;
  pago: PagoReserva | null;
  negocio: { nombre: string; slug: string; zona_horaria: string; horas_cancelacion: number } | null;
  servicio: { nombre: string } | null;
  recurso: { nombre: string } | null;
  /** El puesto que ocupa la cita (p. ej. un elevador), si el negocio los usa. */
  puesto: { nombre: string } | null;
};

/** Una reserva en la agenda del equipo. */
export type ReservaAgenda = {
  id: number;
  empieza: string;
  termina: string;
  estado: EstadoReserva;
  origen: string;
  sesion_id: number | null;
  pago_pendiente_hasta: string | null;
  pago: Pick<PagoReserva, "concepto" | "importe_centimos" | "estado"> | null;
  servicio: { nombre: string } | null;
  recurso: { nombre: string } | null;
  puesto: { nombre: string } | null;
  cliente: { nombre: string; email: string; telefono: string } | null;
};

// ---------------------------------------------------------------------------
// Panel del negocio
// ---------------------------------------------------------------------------

/** Un servicio tal como lo edita el dueño (también los desactivados). */
export type ServicioPanel = Servicio & { activo: boolean };

/** Un profesional, sala o elevador tal como lo edita el dueño, con los servicios que hace. */
export type RecursoPanel = Recurso & { activo: boolean; servicios: number[] };

export type TramoPanel = Tramo & { id: number };

/** Una clase del horario semanal tipo. */
export type ClaseSemanal = { id: number; servicio_id: number; recurso_id: number | null; dia_semana: number; hora: string };

/** Una invitación al equipo que aún no se ha aceptado (la ve el dueño). */
export type InvitacionEquipo = { id: number; email: string; creada: string };

/** Una invitación que ha recibido quien ha entrado (función mis_invitaciones). */
export type MiInvitacion = { id: number; negocio: string; creada: string };

/** Una persona del equipo (dueño o empleado). */
export type MiembroEquipo = { usuario_id: string; rol: Rol; activo: boolean; perfil: { nombre: string; email: string; telefono: string } | null };

export const NOMBRE_TIPO_RECURSO: Record<TipoRecurso, string> = {
  profesional: "Profesional",
  sala: "Sala",
  elevador: "Elevador",
};

/** Un cliente del negocio con el resumen de sus reservas (función clientes_negocio). */
export type ClienteNegocio = {
  usuario_id: string;
  nombre: string;
  email: string;
  telefono: string;
  cliente_desde: string;
  visitas: number;
  proximas: number;
  canceladas: number;
  ultima_visita: string | null;
  proxima_cita: string | null;
  /** Suma del precio de las visitas ya pasadas (estimación, sin cobros reales). */
  facturado: number;
};

/** Cifras de un periodo (función estadisticas_negocio). Fechas «AAAA-MM-DD» en la zona del negocio. */
export type EstadisticasNegocio = {
  dias: number;
  desde: string;
  hasta: string;
  reservas: number;
  canceladas: number;
  facturado: number;
  clientes_activos: number;
  clientes_nuevos: number;
  proximas: number;
  ocupacion: { sesiones: number; plazas: number; ocupadas: number };
  por_dia: { fecha: string; reservas: number }[];
  por_servicio: { nombre: string; reservas: number; facturado: number }[];
  por_profesional: { nombre: string; reservas: number }[];
  por_dia_semana: { dia: number; reservas: number }[];
};
