import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabaseConfigurado } from "./supabase/config";
import { crearClienteServidor } from "./supabase/servidor";
import type { MiNegocio, Perfil, Rol } from "./tipos";

/**
 * Usuario que tiene la sesión iniciada, con su perfil, o null si no hay sesión.
 * `cache` hace que en una misma página solo se consulte una vez, aunque lo
 * pidan varios componentes.
 */
export const obtenerUsuario = cache(async (): Promise<Perfil | null> => {
  if (!supabaseConfigurado()) return null;
  const supabase = await crearClienteServidor();

  const { data: sesion } = await supabase.auth.getClaims();
  const id = sesion?.claims?.sub;
  if (!id) return null;

  const { data } = await supabase.from("perfiles").select("id, nombre, email, telefono, demo").eq("id", id).maybeSingle();
  return (data as Perfil | null) ?? null;
});

/** Para páginas y acciones privadas: si no hay sesión, manda al login. */
export async function exigirUsuario(): Promise<Perfil> {
  const usuario = await obtenerUsuario();
  if (!usuario) redirect("/login");
  return usuario;
}

/** Negocios de los que el usuario es miembro activo, con su papel en cada uno. */
export const misNegocios = cache(async (): Promise<MiNegocio[]> => {
  const usuario = await obtenerUsuario();
  if (!usuario) return [];
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("miembros")
    .select("rol, negocio:negocios(id, slug, nombre, sector, publicado, demo)")
    .eq("usuario_id", usuario.id)
    .eq("activo", true);

  type Fila = { rol: Rol; negocio: Omit<MiNegocio, "rol"> | null };
  return ((data ?? []) as unknown as Fila[])
    .filter((fila) => fila.negocio)
    .map((fila) => ({ ...fila.negocio!, rol: fila.rol }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
});

/**
 * Para las páginas de gestión de un negocio: exige sesión y uno de los papeles
 * indicados en ese negocio. Si no, vuelve al panel. Las reglas de la base de
 * datos lo comprueban otra vez en cada consulta.
 */
export async function exigirPapel(slug: string, roles: readonly Rol[]): Promise<{ usuario: Perfil; negocio: MiNegocio }> {
  const usuario = await exigirUsuario();
  const negocio = (await misNegocios()).find((n) => n.slug === slug);
  if (!negocio || !roles.includes(negocio.rol)) redirect("/panel");
  return { usuario, negocio };
}

export const EQUIPO: readonly Rol[] = ["duenio", "empleado"];
export const SOLO_DUENIO: readonly Rol[] = ["duenio"];
