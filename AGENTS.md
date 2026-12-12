<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Agenda Local

Plataforma para muchos negocios locales en una sola base de datos. Antes de cambiar nada, lee el `README.md` (qué hay en cada carpeta) y las reglas de `.claude/agents/implementador.md`. Lo más importante:

- Cada tabla con datos de un negocio lleva `negocio_id` y reglas RLS con `negocio_visible`, `es_equipo` o `es_duenio`. Un negocio nunca ve ni toca datos de otro.
- Las migraciones nuevas quitan los permisos por defecto de Supabase (`revoke all`) y dan solo los necesarios. Nunca se cambia una migración ya aplicada.
- Comprobaciones: `npm test`, `npm run typecheck`, `npm run lint` y, si tocas `supabase/`, `herramientas/probar-base.sh`.
- Código, nombres y textos en español.
