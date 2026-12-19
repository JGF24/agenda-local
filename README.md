# Agenda Local

> **English:** A multi-business platform for local businesses (hair salons, clinics, car repair shops, gyms): each business gets its own themed public website, online bookings, payments, a staff panel and an AI assistant. Built with Next.js 16, TypeScript, Supabase (row-level security for tenant isolation) and Stripe, deployed on Cloudflare. The demo uses four fictional businesses. Live demo: https://agenda-local.julian-dev-es.workers.dev (one click, no sign-up). Work in progress; the rest of this README is in Spanish.

Una sola aplicación para muchos negocios locales. Cada negocio tiene su **web propia** con sus colores, su catálogo y su horario, y (según se vayan terminando los módulos) **reservas online**, **cobros**, **panel del negocio** y **asistente con IA**.

**Demo en vivo:** [agenda-local.julian-dev-es.workers.dev](https://agenda-local.julian-dev-es.workers.dev). Pulsa «Probar como dueño» o «Probar como cliente» para entrar sin registrarte.

Es la evolución de [Forja Gestión](https://github.com/JGF24/forja-gestion): de «la app de un gimnasio» a «la plataforma que monto para tu negocio».

## Capturas

| Estadísticas del negocio | Agenda del día |
|---|---|
| ![Estadísticas de Lúa Estudio en los últimos 30 días](docs/capturas/estadisticas.jpg) | ![Agenda del día de Lúa Estudio](docs/capturas/agenda.jpg) |
| **Clientes** | **Reservar desde la web del negocio** |
| ![Lista de clientes con visitas, próxima cita y facturado](docs/capturas/clientes.jpg) | ![Elegir día y hora para un corte en Lúa Estudio](docs/capturas/reservar.jpg) |

![Web pública de Lúa Estudio](docs/capturas/web.jpg)

## Estado

| Módulo | Estado |
|---|---|
| Base multi-negocio: cuentas, negocios, papeles (dueño, equipo, cliente) y seguridad por filas | ✅ Hecho |
| Web pública de cada negocio (`/n/<negocio>`) con su tema, catálogo, equipo, horario y «abierto ahora» | ✅ Hecho |
| Panel: mis negocios, crear un negocio, resumen, mis reservas y agenda del día | ✅ Primera versión |
| Reservas: citas con un profesional y plazas en clases, sin solapes ni pasarse del aforo | ✅ Hecho |
| Panel del negocio: servicios, horario de apertura y de clases, equipo, acceso al panel y datos de la web, editables por el dueño | ✅ Hecho |
| Panel del negocio: clientes (con visitas y próximas citas) y estadísticas por periodo | ✅ Hecho |
| Reservar a la vez un profesional y un puesto (mecánico + elevador) | ✅ Hecho |
| Cobros con Stripe (modo prueba): pago o señal al reservar, devolución si se cancela a tiempo y pestaña de cobros | ✅ Hecho |
| Asistente con IA (Claude) en la web de cada negocio: dudas, huecos libres y reservas | ✅ Hecho |
| Asistente por WhatsApp (con un simulador) | ✅ Hecho |
| Visibilidad en Google y en asistentes de IA: datos estructurados, mapa del sitio, llms.txt y pestaña «Visibilidad» con la ficha para Google Business | ✅ Hecho |
| Demo pública sin registro (entrar como dueño o como cliente), con dos meses de reservas inventadas y reinicio cada noche | ✅ Hecho |

## Negocios de la demo

Todos son ficticios. Lúa Estudio y FisioMar salen de [webs-negocio](https://github.com/JGF24/webs-negocio) y Forja Gym de Forja Gestión:

| Negocio | Sector | Cómo reserva |
|---|---|---|
| Lúa Estudio | Peluquería | Cita con un profesional (Uxía, Brais o Noa) |
| FisioMar | Fisioterapia | Cita con un fisioterapeuta |
| Talleres Rodas | Taller mecánico | Cita con un mecánico (Iria, Manuel…) y un elevador libre a la vez, para lo que dura el trabajo |
| Forja Gym | Gimnasio | Plaza en una clase con aforo |

### Probar la demo

En la portada y en la página de entrar hay dos botones que entran sin registrarse:

- **Probar como dueño**: la cuenta de Marta, dueña de los cuatro negocios. Ve el panel de cada uno (agenda, clientes, estadísticas, servicios, horario y equipo), pero no puede cambiar nada.
- **Probar como cliente**: la cuenta de Lucas, que ya tiene algunas reservas y puede reservar y cancelar en cualquiera de los cuatro.

Cada negocio tiene unos 80 clientes inventados y reservas de los últimos 60 días y de las dos próximas semanas. Cada noche (`rellenar_demo`, con `pg_cron`) se borra todo lo de la demo y se vuelve a generar alrededor de la fecha del día.

Las cuentas de demostración las comparte todo el mundo y su clave es pública. Las protege la base de datos, no la clave:
- un trigger en cada tabla del negocio les impide escribir, venga de la web, de la API o de una función, y solo pueden reservar y cancelar;
- no pueden cambiar su contraseña ni su email (el trigger `fijar_cuentas_demo` de `auth.users` lo impide, porque su clave es pública; para cambiarla tú, desactívalo un momento),
- solo ven perfiles de demostración: si una persona real reserva en un negocio de ejemplo, quien pruebe la demo no ve su email ni su teléfono.

### Cobros con Stripe

Cada servicio dice cómo se cobra: en el local, con una **señal** al reservar o con el **pago completo** al reservar. En la demo piden pago las mechas, el alisado y el recogido de Lúa Estudio, la primera visita de FisioMar y la revisión oficial de Talleres Rodas. Se paga con la tarjeta de prueba `4242 4242 4242 4242` (cualquier fecha futura y cualquier CVC).

- Al elegir hora, la reserva se guarda **apartando el hueco 35 minutos** y el cliente pasa a Stripe Checkout (la sesión caduca a los 31). Si no paga, la reserva se borra sola y el hueco queda libre.
- La reserva solo queda confirmada cuando **Stripe** dice que está pagada: por el aviso firmado (webhook) o porque, al volver de Checkout, la web pide otra vez la sesión a Stripe. Lo que diga el navegador no cuenta. El importe lo calcula la base de datos, en céntimos.
- Si el cliente cancela con la antelación que fija el negocio (24 h por defecto) o cancela el negocio, el pago se **devuelve** solo. Si la devolución falla, queda «pendiente» y se reintenta.
- La pestaña **Cobros** del panel enseña cada cobro y cada devolución.
- Solo se aceptan claves de prueba (`sk_test_`): aquí no se mueve dinero real.

Para activarlo en local, pon en `.env.local` `SUPABASE_SECRET_KEY` y `STRIPE_SECRET_KEY`. Los avisos de Stripe en local llegan con la CLI de Stripe:

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook   # imprime el STRIPE_WEBHOOK_SECRET
```

Sin la CLI también funciona: la vuelta de Checkout confirma el pago, y la limpieza de cada 5 minutos suelta lo que nadie pagó. En la web publicada hay que crear en Stripe (Developers → Webhooks) un endpoint a `https://<tu-web>/api/stripe/webhook` con los eventos `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired` y `charge.refunded`, y poner su secreto en `STRIPE_WEBHOOK_SECRET_PRODUCCION`.

### Asistente con IA

En la web de cada negocio hay un botón **«Pregunta al asistente»**. Responde con los datos del negocio (servicios, precios, horario, equipo, preguntas frecuentes), busca huecos libres y clases con plaza y, si la persona ha entrado en su cuenta, reserva por ella después de que lo confirme. Lo que se paga al reservar lo manda a la página de reservas, para pagar con Stripe.

- Usa la API de Claude (modelo `claude-opus-5-5`, cambiable con `ASISTENTE_MODELO`) desde el servidor. Las herramientas usan la sesión de quien escribe, así que la base de datos aplica las mismas reglas que en la web.
- La conversación se guarda en `conversaciones_asistente` (solo la lee el servidor) y se borra a los 7 días. El navegador solo manda el texto nuevo.
- Límites para la demo pública: 600 caracteres por mensaje, 20 preguntas por conversación, 30 al día por navegador, 60 por IP y 400 al día entre todos (`ASISTENTE_LIMITE_DIA`).
- Sin `ANTHROPIC_API_KEY` y `SUPABASE_SECRET_KEY` en `.env.local`, el botón no aparece.

### Asistente por WhatsApp

El mismo asistente puede contestar en el WhatsApp del negocio. Para probarlo sin WhatsApp hay un **simulador** en `/n/<negocio>/whatsapp` (enlazado al pie de la web de cada negocio): un móvil con el chat, y respuestas tal como llegarían a WhatsApp, con negritas con `*` y los enlaces escritos como direcciones.

- Por WhatsApp nadie ha iniciado sesión, así que el asistente informa y busca huecos, y para reservar manda el enlace a la web. En el simulador, si has entrado con tu cuenta, también reserva por ti (la reserva queda con origen `simulador`).
- Para conectarlo a un número de verdad: una app de Meta con WhatsApp Cloud API, el webhook apuntando a `/api/whatsapp` y las variables `WHATSAPP_*` de `.env.example`. El webhook comprueba la firma de cada aviso (`X-Hub-Signature-256`), contesta enseguida y responde después. El número de quien escribe no se guarda, solo una huella.
- Lo que falta para usarlo con clientes de verdad (no se ha probado con un número real): descartar avisos repetidos de Meta por su id, y pasar las respuestas a una cola (Cloudflare Queues), porque Cloudflare solo deja unos 30 segundos de trabajo después de contestar al aviso.

### Captcha (opcional)

Entrar, registrarse y la demo pueden llevar el captcha de Cloudflare Turnstile. Casi nadie lo ve: solo sale una casilla si Cloudflare tiene dudas. Se activa así, en este orden:

1. En Cloudflare, *Turnstile → Add widget*, con el dominio de la web (y `localhost` para probar). Da una clave del sitio y una secreta.
2. Pon la clave del sitio en `NEXT_PUBLIC_TURNSTILE_SITE_KEY` de `.env.local` y publica la web.
3. En Supabase, *Authentication → Attack Protection → Enable Captcha protection*, elige Turnstile y pega la clave secreta.

Si se hace al revés, nadie podrá entrar hasta publicar la web con la clave del sitio.

### Visibilidad en Google y en asistentes de IA

- La web de cada negocio lleva datos estructurados de schema.org (`HairSalon`, `Physiotherapy`, `AutoRepair`, `ExerciseGym`…) con dirección, teléfono, horario, servicios con precio, botón de reservar (`ReserveAction`) y preguntas frecuentes, además de título, descripción y enlace canónico.
- `/sitemap.xml` y `/robots.txt`: se puede leer todo menos el panel y la API, y se nombra a los buscadores de ChatGPT, Claude y Perplexity. `/llms.txt` y `/n/<negocio>/llms.txt` resumen cada negocio en texto para asistentes de IA.
- Pestaña **Visibilidad** del panel: una puntuación con lo que le falta al negocio, la ficha lista para copiar en Google Business, Bing Places y Apple, el enlace de reservas para pegar en Google y el enlace directo para pedir reseñas (con el Place ID).
- Los negocios de la demo son ficticios: llevan `noindex` y no salen en el mapa del sitio.
- Lo que no se automatiza: verificar el perfil de Google Business (lo hace el dueño), el dominio propio y dar de alta la web en Search Console y Bing Webmaster Tools.

## Cómo está hecho

**Multi-negocio en una sola base de datos.** Cada fila de un negocio lleva su `negocio_id` y las reglas de seguridad por filas (RLS) de PostgreSQL deciden quién la ve:

- el público ve lo de los negocios **publicados** (su web),
- cada persona ve los negocios de los que es **miembro**, con un papel en cada uno (`duenio`, `empleado`, `cliente`): la misma persona puede ser dueña de uno y clienta de otro,
- solo el **dueño** cambia el catálogo, el horario y el equipo,
- el equipo de un negocio ve los datos de sus clientes, y de nadie más.

Aunque alguien se salte la web y llame a la base de datos directamente, no puede leer ni tocar datos de otro negocio. Se comprueba con las pruebas de `supabase/pruebas/rls.sql`.

**Un solo registro de reservas para dos formas de reservar** (`tipo_reserva`):

- `cita`: una persona con un **profesional**, lo que dura el servicio. La web ofrece huecos cada 15 minutos dentro del horario (`huecos_libres`) y la tabla `reservas` tiene una restricción `exclude` que impide dos citas solapadas del mismo profesional, aunque dos personas pulsen a la vez. Si el servicio tiene profesionales asignados (`servicios_recursos`), solo ellos lo hacen.
- `clase`: una plaza en una **sesión** con aforo. Las sesiones salen del horario semanal de clases (`horario_clases`) y se generan solas cada noche con `pg_cron`. Al reservar, la sesión se bloquea mientras se cuentan las plazas, así que nunca se pasa del aforo.

Solo se reserva y se cancela con funciones de la base de datos (`reservar_cita`, `reservar_plaza`, `cancelar_reserva`), que devuelven un código (`ok`, `ocupado`, `completa`…) y comprueban todas las reglas: horario, futuro, servicio reservable, una plaza por persona y como mucho 5 reservas pendientes por persona en cada negocio. Cada cliente ve sus reservas; el equipo, las de su negocio.

El dueño gestiona su negocio desde el panel (servicios, horario, equipo y datos). Lo que tiene reservas no se borra, se desactiva, para no perder el historial. Al equipo se invita a alguien por su email (`anadir_empleado`): la invitación no dice si ese email tiene cuenta, y esa persona entra en el equipo cuando la acepta desde su panel (`aceptar_invitacion`); hasta entonces el dueño no ve sus datos. Una web nueva no se publica hasta que la aprueba Agenda Local: el dueño marca «Publicar» y queda pendiente (`pide_publicar`) hasta que se pone `aprobado = true` en Supabase (la aprobación revisa la primera publicación; los cambios posteriores del dueño no se vuelven a revisar). Al cambiar el horario de clases `rehacer_sesiones` pone al día las próximas sesiones sin tocar las que ya tienen reservas.

Los clientes (`clientes_negocio`) los ve todo el equipo; las estadísticas (`estadisticas_negocio`: reservas, cancelaciones, lo facturado estimado, ocupación de las clases y el reparto por día, servicio y profesional) solo el dueño.

| Archivo o carpeta | Para qué sirve |
|---|---|
| `supabase/migrations/` | Tablas, papeles, funciones y reglas de seguridad. La segunda migración carga los negocios de la demo; la de talleres cambia el restaurante de la demo por un taller. |
| `supabase/pruebas/` | Pruebas de la base de datos (reglas de seguridad y funciones) y lo mínimo de Supabase para ejecutarlas en un PostgreSQL normal. |
| `src/proxy.ts` | Se ejecuta antes de cada página: renueva la sesión y hace las redirecciones rápidas. |
| `src/lib/auth.ts` | Quién ha iniciado sesión, sus negocios y su papel en cada uno (`exigirUsuario`, `misNegocios`, `exigirPapel`). |
| `src/lib/datos.ts` | Consultas: el directorio, la ficha de cada negocio, huecos libres, clases con plazas, mis reservas y la agenda. |
| `src/lib/formato.ts` | Precios, duraciones y «abierto ahora» en la zona horaria del negocio. |
| `src/lib/validacion.ts` | Qué datos se aceptan en cada formulario (Zod). |
| `src/app/n/[slug]/` | La web pública de cada negocio, pintada con su tema (variables CSS `--n-*`). |
| `src/app/n/[slug]/reservar/` | Reservar: elegir servicio, día, profesional y hora, o plaza en una clase. Funciona sin JavaScript. |
| `src/app/panel/` | El área privada: mis negocios, crear un negocio, mis reservas y, en cada negocio, el resumen, la agenda del día los clientes y la gestión del dueño (estadísticas, servicios, horario, equipo, datos y web). |
| `src/lib/panel.ts` | Lecturas del panel de gestión (también lo desactivado). |
| `src/app/acciones/` | Lo que pasa al enviar un formulario (entrar, registrarse, crear un negocio, reservar, cancelar y todo el panel de gestión en `panel.ts`). |
| `src/components/` | Piezas de la interfaz: el marco con los colores de cada negocio, formularios, tarjetas y etiquetas. |
| `tests/` | Pruebas de la validación, las fechas en la zona del negocio y la vuelta segura después de entrar (vitest). |
| `herramientas/probar-base.sh` | Aplica las migraciones en un PostgreSQL local vacío y ejecuta las pruebas de la base de datos. |
| `herramientas/publicar-cloudflare.mjs` | Compila y publica la web en Cloudflare sin meter las claves en el paquete. |

Tecnologías: Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind CSS 4, Supabase (PostgreSQL y autenticación), Zod y Stripe (Checkout, en modo prueba). La API de Claude llega con su módulo.

## Ponerlo en marcha

1. Crea un proyecto nuevo en [supabase.com](https://supabase.com) (gratis).
2. Aplica las migraciones de `supabase/migrations/` (con `npx supabase db push`, o pegándolas en orden en el SQL Editor).
3. Copia `.env.example` como `.env.local` y rellena la dirección del proyecto y la clave pública.
4. Instala y arranca:

```bash
npm install
npm run dev
```

5. Abre http://localhost:3000: verás los cuatro negocios de la demo. Regístrate y crea tu propio negocio desde el panel.

## Comprobaciones

```bash
npm test                    # pruebas de validación y formato
npm run typecheck           # tipos de TypeScript (antes: npx next typegen)
npm run lint                # revisor de código
npm run build               # compilación de producción
herramientas/probar-base.sh # migraciones y reglas de seguridad, en un PostgreSQL local
```

`probar-base.sh` no toca Supabase: crea una base de datos vacía en tu PostgreSQL local (15 o más), aplica las migraciones encima de un «Supabase de mentira» (`supabase/pruebas/stub-supabase.sql`: los roles `anon` y `authenticated`, `auth.users` y `auth.uid()`) y ejecuta las pruebas. Imita también que Supabase da todos los permisos de las tablas nuevas a `anon` y `authenticated`, para que se note si una migración se olvida de quitarlos.

## Publicación

- **Código:** este repositorio.
- **Web:** [agenda-local.julian-dev-es.workers.dev](https://agenda-local.julian-dev-es.workers.dev), en Cloudflare Workers, con el adaptador OpenNext (`@opennextjs/cloudflare`). La configuración está en `wrangler.jsonc` y `open-next.config.ts`. Entra en el plan gratuito.

```bash
npx wrangler login                       # una sola vez
node herramientas/publicar-cloudflare.mjs
```

### Las claves no viajan dentro del código

El adaptador de Cloudflare mete en el paquete todo lo que encuentra en los archivos `.env`. Si se compilara con `.env.local` a la vista, las claves secretas irían dentro del código publicado. Por eso `publicar-cloudflare.mjs` aparta `.env.local` mientras compila, deja solo los valores públicos y, antes de subir nada, comprueba que en el paquete no se ha colado el nombre de ninguna clave. Las claves secretas se mandan después como «secretos» de Cloudflare, que se guardan cifrados.

### Lo que hay que saber de Cloudflare con Next.js

- Al compilar salen dos avisos: el filtro de sesión (`proxy.ts`) y los «Cache Components» tienen soporte experimental en Cloudflare. En Forja Gestión, con la misma configuración, funcionaron en producción.
- El adaptador avisa de que en Windows no garantiza el resultado. Aquí compila y funciona; si un día falla, la alternativa es compilar desde WSL.
- Antes de subir a una versión nueva de Next.js, conviene mirar que el adaptador ya la admite.
- La otra opción habitual es Vercel, que es quien hace Next.js y lo soporta todo sin adaptador. No se usó porque en noviembre de 2026 las cuentas nuevas no podían crear el plan gratuito.
- La caché de Cloudflare es de solo lectura. Por eso la web de cada negocio se lee de la base de datos en cada visita, sin `"use cache"` con caducidad: una entrada que caduca intenta reescribirse y la petición se queda colgada (lo que pasó en Forja con la portada).


## Equipo de agentes de Claude Code

El proyecto trae un equipo de cuatro agentes en `.claude/agents/` (el mismo de Forja Gestión, adaptado a una plataforma multi-negocio). El revisor mira lo primero que ningún negocio pueda ver o tocar datos de otro.

| Agente | Qué hace | Puede | Modelo |
|---|---|---|---|
| `orquestador` | Jefe de equipo: planifica, reparte y comprueba. No escribe código. | Leer y buscar; llamar a Explore, implementador, tester y revisor | Opus |
| `implementador` | Hace el cambio de código que se le encarga, y nada más. | Todo (leer, editar, ejecutar) | Sonnet |
| `tester` | Escribe y ejecuta pruebas. Si el fallo está en la app, lo explica en vez de arreglarlo. | Escribir solo en `tests/`, `supabase/pruebas/` y `herramientas/probar-*.mjs` | Sonnet |
| `revisor` | Revisa con contexto limpio y responde `APTO` o `NO APTO`. | Solo leer y buscar | Opus |

Cada agente empieza con el contexto vacío: solo sabe lo que le pasa quien lo llama, y al terminar devuelve un resumen. Así la conversación principal no se llena y el revisor no se deja llevar por lo que pensó el implementador.

**Cómo se usa:**

- Un agente suelto, desde cualquier sesión de Claude Code: escribe `@` y elígelo (por ejemplo, `@revisor revisa src/lib/datos.ts`), o pídelo con palabras («pásale el revisor»).
- El equipo entero, desde una terminal en esta carpeta: `claude --agent orquestador`. A partir de ahí solo hablas con el orquestador y él llama a los demás en orden (implementador → tester → revisor), con dos vueltas de corrección como mucho.

**Lo que no depende de las instrucciones:**

- `.claude/hooks/solo-pruebas.mjs` bloquea al tester si intenta escribir fuera de sus carpetas, aunque se le olvide la regla.
- `.claude/hooks/solo-comandos-de-prueba.mjs` hace lo mismo con Bash: el tester solo puede ejecutar los comandos de `comandos-tester.json` (pruebas, `herramientas/probar-base.sh`, `node herramientas/probar-*.mjs`, git de consulta) y no puede redirigir a archivos, usar `$(...)` ni heredoc. Se prueba a mano con `echo {"tool_input":{"file_path":"src/lib/datos.ts"}} | node .claude/hooks/solo-pruebas.mjs` (sale con el código 2).
- `.claude/settings.json` prohíbe a cualquier agente leer o cambiar `.env.local` y hacer `git push`, y obliga a preguntar antes de aplicar migraciones a Supabase, publicar o tocar Stripe.

Las prohibiciones se aplican siempre. El hook del tester y los comandos que se dejan sin preguntar (`npm test`, `git diff`…) solo funcionan cuando Claude Code confía en la carpeta: la primera vez que abras `claude` aquí, acepta el aviso de confianza.


## Nota sobre Next.js 16

Esta versión cambia cosas respecto a las anteriores (por ejemplo, `middleware.ts` ahora es `proxy.ts`, y las páginas que leen la sesión o los parámetros van dentro de `<Suspense>`). Antes de tocar algo que no conozcas, mira la guía en `node_modules/next/dist/docs/`.
