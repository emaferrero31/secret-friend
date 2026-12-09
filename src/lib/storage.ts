import { useMemo, useSyncExternalStore } from "react";

// Guarda en el celu los grupos a los que entraste, para que vuelvas
// a la app sin tener que buscar el link.

export type SavedGroup = {
  kind: "admin" | "participant";
  token: string;
  groupName: string;
  inviteCode: string;
  savedAt: number;
};

const KEY = "amigo-invisible:groups";

export function loadGroups(): SavedGroup[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

type SaveListener = (g: Omit<SavedGroup, "savedAt">) => void;
let saveListener: SaveListener | null = null;

/** Permite que el módulo de cuentas se entere de cada grupo guardado. */
export function setSaveListener(fn: SaveListener | null) {
  saveListener = fn;
}

export function saveGroup(g: Omit<SavedGroup, "savedAt">) {
  const list = loadGroups();
  const existing = list.find((x) => x.kind === g.kind && x.token === g.token);
  const rest = list.filter((x) => x !== existing);
  const isNew = !existing;
  writeGroups([{ ...g, savedAt: existing?.savedAt ?? Date.now() }, ...rest]);
  if (isNew) saveListener?.(g);
}

/** Reemplaza la lista completa (la usa la sincronización con la cuenta). */
export function writeGroups(list: SavedGroup[]) {
  const sorted = [...list].sort((a, b) => b.savedAt - a.savedAt);
  const next = JSON.stringify(sorted);
  if (localStorage.getItem(KEY) === next) return;
  localStorage.setItem(KEY, next);
  window.dispatchEvent(new Event("amigo-invisible:changed"));
}

export function clearGroups() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event("amigo-invisible:changed"));
}

export function absoluteUrl(path: string) {
  return `${window.location.origin}${path}`;
}

// --- Hooks para leer del navegador sin romper el renderizado en servidor ---


const noopSubscribe = () => () => {};

function subscribeStorage(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener("amigo-invisible:changed", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("amigo-invisible:changed", cb);
  };
}

export function useSavedGroups(): SavedGroup[] {
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => localStorage.getItem(KEY) ?? "[]",
    () => "[]",
  );
  return useMemo(() => {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [raw]);
}

/** true una vez montado en el navegador (false en servidor). */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
