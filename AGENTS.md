<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agenda Local

Plataforma para muchos negocios locales (peluquerías, clínicas, talleres, gimnasios) en una sola base de datos. En `README.md` está qué hay en cada carpeta; sigue el estilo de lo que ya existe.

- **Todo es multi-negocio.** Cada tabla con datos de un negocio lleva `negocio_id` y reglas RLS con las funciones `negocio_visible`, `es_equipo` o `es_duenio` de la primera migración. Toda consulta del panel filtra por el negocio en el que se está. Un negocio nunca ve ni toca datos de otro.
- Un cambio en la base de datos es una migración nueva en `supabase/migrations/`, con fecha en el nombre y RLS activado. Supabase da todos los permisos de las tablas nuevas a `anon` y `authenticated`: cada migración hace `revoke all` y da solo los necesarios. Nunca se cambia una migración ya aplicada; una sin aplicar sí se puede retocar, y si no sabes si lo está, trátala como aplicada.
- Las páginas de gestión de un negocio empiezan con `exigirPapel(slug, EQUIPO)` o `exigirPapel(slug, SOLO_DUENIO)` (`src/lib/auth.ts`).
- Nombres de funciones, variables y archivos en español, como el resto del código. Los textos que ve el usuario, también.
- Todo lo que llega de fuera (formularios, API, bot) se valida con Zod. Las consultas van en `src/lib/datos.ts` o en funciones de SQL; la clave de servicio (`src/lib/supabase/servicio.ts`) solo se usa en el servidor.
- Lo que decide si hay plaza o si un pago es válido lo hace la base de datos o Stripe, no la web.
- Está terminado cuando pasa `npm run comprobar` (tipos, lint y pruebas) y, si tocas `supabase/`, `herramientas/probar-base.sh`.
- Lo decide Julián: aplicar migraciones, publicar en Cloudflare, ejecutar los scripts de Stripe, hacer commit y hacer push. Las claves no se leen ni se cambian; si hace falta una nueva, se añade vacía en `.env.example` y se avisa.
