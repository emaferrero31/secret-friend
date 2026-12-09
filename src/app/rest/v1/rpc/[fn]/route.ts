// MODO DEMO (solo local): imita el endpoint RPC de Supabase. Ver src/lib/demo-server.ts.

import { asRequester, demoEnabled } from "@/lib/demo-server";

const NAME = /^[a-z_][a-z0-9_]*$/;

export async function POST(req: Request, ctx: RouteContext<"/rest/v1/rpc/[fn]">) {
  if (!demoEnabled()) return new Response("Not found", { status: 404 });

  const { fn } = await ctx.params;
  const args = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const keys = Object.keys(args);
  if (!NAME.test(fn) || fn.startsWith("_") || !keys.every((k) => NAME.test(k))) {
    return Response.json({ message: "Función inválida" }, { status: 400 });
  }

  // Los objetos (p. ej. listas en JSON) se pasan como texto JSON, igual que PostgREST.
  const values = Object.values(args).map((v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v));
  const call = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as r`;
  try {
    const res = await asRequester(req, (tx) => tx.query<{ r: unknown }>(call, values));
    return Response.json(res.rows[0]?.r ?? null);
  } catch (err) {
    const e = err as { message?: string; code?: string };
    return Response.json({ message: e.message, code: e.code }, { status: 400 });
  }
}
