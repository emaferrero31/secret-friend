// MODO DEMO (solo local). Imita lo mínimo de Supabase (RPC + login con email
// y contraseña) usando PGlite, un Postgres que corre dentro de Node, con el
// mismo SQL de supabase/migrations. Nunca se usa en producción: las rutas
// responden 404 si DEMO no es "1".

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PGlite, Transaction } from "@electric-sql/pglite";

export const demoEnabled = () => process.env.DEMO === "1";

const SECRET = "demo-secret-solo-local";
const ACCESS_TTL = 60 * 60; // 1 h
const REFRESH_TTL = 60 * 60 * 24 * 30; // 30 días

// ---------------------------------------------------------------------------
// Base de datos
// ---------------------------------------------------------------------------

const AUTH_STUB = `
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
end $$;
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  encrypted_password text not null,
  created_at timestamptz not null default now()
);
create or replace function auth.uid() returns uuid language sql stable as $f$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$f$;
grant usage on schema auth to anon, authenticated;
create schema if not exists _demo;
create table if not exists _demo.migrations (name text primary key);
`;

const g = globalThis as unknown as { __demoDb?: Promise<PGlite> };

export function db(): Promise<PGlite> {
  g.__demoDb ??= (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = new PGlite(path.join(process.cwd(), ".demo-db"));
    await pg.exec(AUTH_STUB);

    // Bases creadas antes de llevar registro: el esquema inicial ya está.
    const legacy = await pg.query("select to_regclass('public.groups') is not null as ok");
    const dir = path.join(process.cwd(), "supabase/migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const done = new Set(
      (await pg.query<{ name: string }>("select name from _demo.migrations")).rows.map((r) => r.name),
    );
    if (done.size === 0 && (legacy.rows[0] as { ok: boolean }).ok) {
      await pg.query("insert into _demo.migrations values ($1)", [files[0]]);
      done.add(files[0]);
    }
    for (const f of files) {
      if (done.has(f)) continue;
      await pg.transaction(async (tx) => {
        await tx.exec(fs.readFileSync(path.join(dir, f), "utf8"));
        await tx.query("insert into _demo.migrations values ($1)", [f]);
      });
    }
    return pg;
  })();
  return g.__demoDb;
}

/** Ejecuta algo con el rol y el usuario de la petición, como PostgREST. */
export async function asRequester<T>(req: Request, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  const claims = verifyJwt(bearer(req));
  const pg = await db();
  return pg.transaction(async (tx) => {
    if (claims?.typ === "access") {
      await tx.exec("set local role authenticated");
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [claims.sub]);
    } else {
      await tx.exec("set local role anon");
    }
    return fn(tx);
  });
}

// ---------------------------------------------------------------------------
// JWT mínimo (HS256)
// ---------------------------------------------------------------------------

type Claims = { sub: string; email: string; typ: "access" | "refresh"; exp: number };

const b64 = (s: string | Buffer) => Buffer.from(s).toString("base64url");

function signJwt(claims: Omit<Claims, "exp">, ttl: number): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = { ...claims, iat: now, exp: now + ttl, aud: "authenticated", role: "authenticated" };
  const head = `${b64(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${b64(JSON.stringify(payload))}`;
  return `${head}.${crypto.createHmac("sha256", SECRET).update(head).digest("base64url")}`;
}

function verifyJwt(token: string | null): Claims | null {
  if (!token) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;
  const expected = crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url");
  if (s.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected))) return null;
  const claims = JSON.parse(Buffer.from(p, "base64url").toString()) as Claims;
  return claims.exp > Date.now() / 1000 ? claims : null;
}

function bearer(req: Request): string | null {
  const h = req.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7) : null;
}

// ---------------------------------------------------------------------------
// Auth (imita los endpoints de Supabase Auth que usa la app)
// ---------------------------------------------------------------------------

type UserRow = { id: string; email: string; encrypted_password: string; created_at: string };

const authError = (status: number, error_code: string, msg: string) =>
  Response.json({ code: status, error_code, msg }, { status });

const userJson = (u: Pick<UserRow, "id" | "email" | "created_at">) => ({
  id: u.id,
  aud: "authenticated",
  role: "authenticated",
  email: u.email,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  created_at: u.created_at,
});

function session(u: UserRow) {
  return {
    access_token: signJwt({ sub: u.id, email: u.email, typ: "access" }, ACCESS_TTL),
    refresh_token: signJwt({ sub: u.id, email: u.email, typ: "refresh" }, REFRESH_TTL),
    token_type: "bearer",
    expires_in: ACCESS_TTL,
    expires_at: Math.floor(Date.now() / 1000) + ACCESS_TTL,
    user: userJson(u),
  };
}

function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`;
}

function checkPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), crypto.scryptSync(pw, salt, 32));
}

async function findUser(where: "email" | "id", value: string): Promise<UserRow | undefined> {
  const pg = await db();
  return (await pg.query<UserRow>(`select * from auth.users where ${where} = $1`, [value])).rows[0];
}

export async function handleAuth(req: Request, action: string): Promise<Response> {
  const url = new URL(req.url);
  const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (action === "signup" && req.method === "POST") {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return authError(400, "email_address_invalid", "Invalid email");
    if (password.length < 6) return authError(422, "weak_password", "Password should be at least 6 characters.");
    if (await findUser("email", email)) return authError(422, "user_already_exists", "User already registered");
    const pg = await db();
    const u = (
      await pg.query<UserRow>("insert into auth.users (email, encrypted_password) values ($1, $2) returning *", [
        email,
        hashPassword(password),
      ])
    ).rows[0];
    return Response.json(session(u));
  }

  if (action === "token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = await findUser("email", email);
      if (!u || !checkPassword(password, u.encrypted_password)) {
        return authError(400, "invalid_credentials", "Invalid login credentials");
      }
      return Response.json(session(u));
    }
    if (grant === "refresh_token") {
      const c = verifyJwt(String(body.refresh_token ?? ""));
      const u = c?.typ === "refresh" ? await findUser("id", c.sub) : undefined;
      if (!u) return authError(400, "refresh_token_not_found", "Invalid Refresh Token");
      return Response.json(session(u));
    }
    return authError(400, "validation_failed", "Unsupported grant type");
  }

  if (action === "user") {
    const c = verifyJwt(bearer(req));
    const u = c?.typ === "access" ? await findUser("id", c.sub) : undefined;
    if (!u) return authError(401, "bad_jwt", "Invalid JWT");
    if (req.method === "PUT" && body.password !== undefined) {
      if (password.length < 6) return authError(422, "weak_password", "Password should be at least 6 characters.");
      const pg = await db();
      await pg.query("update auth.users set encrypted_password = $1 where id = $2", [hashPassword(password), u.id]);
    }
    return Response.json(userJson(u));
  }

  if (action === "logout") return new Response(null, { status: 204 });

  if (action === "recover" && req.method === "POST") {
    const u = await findUser("email", email);
    if (u) {
      // En vez de mandar un mail, deja el link en la consola del servidor.
      const s = session(u);
      const redirect = url.searchParams.get("redirect_to") || `${url.origin}/reset`;
      const hash = new URLSearchParams({
        access_token: s.access_token,
        refresh_token: s.refresh_token,
        expires_in: String(s.expires_in),
        expires_at: String(s.expires_at),
        token_type: "bearer",
        type: "recovery",
      });
      console.log(`\n[demo] Link para cambiar la contraseña de ${email}:\n${redirect}#${hash}\n`);
    }
    return Response.json({});
  }

  return authError(404, "not_found", "Not found");
}
