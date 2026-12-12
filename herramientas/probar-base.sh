#!/usr/bin/env bash
# Prueba las migraciones y las reglas de seguridad en un PostgreSQL local,
# sin tocar Supabase. Crea una base de datos vacía, aplica supabase/migrations
# y ejecuta supabase/pruebas/rls.sql.
#
# Uso: herramientas/probar-base.sh          (hace falta psql y un PostgreSQL 15+ en marcha)
# Variables opcionales: PGHOST, PGUSER, PGPASSWORD... como en cualquier psql.
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="agenda_local_pruebas"
dropdb --if-exists "$BASE"
createdb "$BASE"
trap 'dropdb --if-exists "$BASE"' EXIT

cat supabase/pruebas/stub-supabase.sql supabase/migrations/*.sql \
  | psql -v ON_ERROR_STOP=1 -q -1 -d "$BASE" > /dev/null
echo "Migraciones aplicadas."
# Los «ok: ...» salen como avisos (NOTICE); el resultado de cada consulta no hace falta verlo.
psql -v ON_ERROR_STOP=1 -q -d "$BASE" -f supabase/pruebas/rls.sql > /dev/null
