// MODO DEMO (solo local): imita Supabase Auth con email y contraseña. Ver src/lib/demo-server.ts.

import { demoEnabled, handleAuth } from "@/lib/demo-server";

async function handler(req: Request, ctx: RouteContext<"/auth/v1/[action]">) {
  if (!demoEnabled()) return new Response("Not found", { status: 404 });
  const { action } = await ctx.params;
  return handleAuth(req, action);
}

export { handler as GET, handler as POST, handler as PUT };
