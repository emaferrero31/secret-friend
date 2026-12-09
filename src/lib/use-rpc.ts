"use client";

import { useCallback, useEffect, useState } from "react";
import { rpc } from "./supabase";

type State<T> = { status: "loading" } | { status: "ok"; data: T } | { status: "error"; error: string };

/** Carga una RPC al montar y expone `reload` para refrescar. */
export function useRpc<T>(fn: string, args: Record<string, unknown>) {
  const key = JSON.stringify(args);
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    rpc<T>(fn, JSON.parse(key)).then(
      (data) => !cancelled && setState({ status: "ok", data }),
      (err: Error) => !cancelled && setState({ status: "error", error: err.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [fn, key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { state, reload };
}
