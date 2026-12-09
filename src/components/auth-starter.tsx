"use client";

import { useAuth } from "@/lib/auth";

/** Arranca la sesión en cualquier página, para que los grupos nuevos se vinculen a la cuenta. */
export function AuthStarter() {
  useAuth();
  return null;
}
