import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!client) {
    // En modo demo la "base de datos" es la propia app (ver src/app/rest).
    const demo = process.env.NEXT_PUBLIC_DEMO === "1";
    const url = demo ? window.location.origin : process.env.NEXT_PUBLIC_SUPABASE_URL;
    // Next solo reemplaza NEXT_PUBLIC_* si se leen con el nombre literal, por eso no se usa process.env[...].
    const key = demo
      ? "demo"
      : process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_KEY;
    if (!url || !key) {
      throw new Error(
        "Faltan NEXT_PUBLIC_SUPABASE_URL y la key pública de Supabase (ver .env.example)",
      );
    }
    client = createClient(url, key);
  }
  return client;
}

/** Llama una función RPC y devuelve el dato o lanza un Error con mensaje legible. */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().rpc(fn, args);
  if (error) throw new Error(error.message || "Algo salió mal, probá de nuevo");
  return data as T;
}
