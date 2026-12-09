"use client";

// Cuenta opcional (email + contraseña). La cuenta es un "llavero": guarda los
// links de tus grupos para que aparezcan en cualquier dispositivo.

import { useSyncExternalStore } from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { clearGroups, loadGroups, setSaveListener, writeGroups, type SavedGroup } from "./storage";

export type AuthState = { status: "loading" } | { status: "out" } | { status: "in"; email: string };

let state: AuthState = { status: "loading" };
const listeners = new Set<() => void>();
let started = false;

function setState(next: AuthState) {
  const same =
    next.status === state.status && (next.status !== "in" || (state.status === "in" && next.email === state.email));
  if (same) return;
  state = next;
  listeners.forEach((l) => l());
}

function fromSession(s: Session | null): AuthState {
  return s?.user ? { status: "in", email: s.user.email ?? "" } : { status: "out" };
}

/** Arranca una sola vez: escucha cambios de sesión y sincroniza grupos. */
export function startAuth() {
  if (started || typeof window === "undefined") return;
  started = true;

  supabase().auth.onAuthStateChange((event, session) => {
    setState(fromSession(session));
    if (session && (event === "INITIAL_SESSION" || event === "SIGNED_IN")) {
      // Fuera del callback: Supabase recomienda no llamar a la API desde adentro.
      setTimeout(() => void syncGroups(), 0);
    }
  });

  // Cada grupo nuevo que se guarde en este dispositivo se vincula a la cuenta.
  setSaveListener((g) => {
    if (state.status === "in") {
      void supabase().rpc("link_my_groups", { p_items: [{ kind: g.kind, token: g.token }] });
    }
  });
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (cb) => {
      startAuth();
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => ({ status: "loading" }) as AuthState,
  );
}

type RemoteGroup = { kind: SavedGroup["kind"]; token: string; group_name: string; invite_code: string; created_at: string };

/** Sube a la cuenta los grupos de este dispositivo y baja los de la cuenta. */
export async function syncGroups() {
  const local = loadGroups();
  const sb = supabase();
  const linked = await sb.rpc("link_my_groups", { p_items: local.map((g) => ({ kind: g.kind, token: g.token })) });
  if (linked.error) return;
  const { data, error } = await sb.rpc("my_groups");
  if (error || !Array.isArray(data)) return;

  const merged = [...loadGroups()];
  for (const r of data as RemoteGroup[]) {
    const i = merged.findIndex((g) => g.kind === r.kind && g.token === r.token);
    const item: SavedGroup = {
      kind: r.kind,
      token: r.token,
      groupName: r.group_name,
      inviteCode: r.invite_code,
      savedAt: i >= 0 ? merged[i].savedAt : new Date(r.created_at).getTime(),
    };
    if (i >= 0) merged[i] = item;
    else merged.push(item);
  }
  writeGroups(merged);
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: "Email o contraseña incorrectos.",
  user_already_exists: "Ya existe una cuenta con ese email. Probá iniciar sesión.",
  email_exists: "Ya existe una cuenta con ese email. Probá iniciar sesión.",
  weak_password: "La contraseña tiene que tener al menos 6 caracteres.",
  email_address_invalid: "Ese email no parece válido.",
  validation_failed: "Revisá el email y la contraseña.",
  over_email_send_rate_limit: "Se mandaron demasiados mails. Probá de nuevo en un rato.",
  over_request_rate_limit: "Demasiados intentos. Esperá un momento y probá de nuevo.",
  same_password: "La contraseña nueva tiene que ser distinta de la anterior.",
  email_not_confirmed: "Tenés que confirmar tu email antes de entrar.",
};

function friendly(error: AuthError | null): string | null {
  if (!error) return null;
  return (error.code && MESSAGES[error.code]) || "No se pudo completar. Revisá los datos y probá de nuevo.";
}

export async function signUp(email: string, password: string) {
  const { error } = await supabase().auth.signUp({ email: email.trim(), password });
  return friendly(error);
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
  return friendly(error);
}

export async function signOut() {
  await supabase().auth.signOut();
  // Quedan guardados en la cuenta; se quitan del dispositivo por si es prestado.
  clearGroups();
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset`,
  });
  return friendly(error);
}

export async function updatePassword(password: string) {
  const { error } = await supabase().auth.updateUser({ password });
  return friendly(error);
}
