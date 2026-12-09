"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Button, Card, ErrorText, Header, Loading, Screen, ShareLink } from "@/components/ui";
import { rpc } from "@/lib/supabase";
import { absoluteUrl, saveGroup, useIsClient, useSavedGroups } from "@/lib/storage";
import { useRpc } from "@/lib/use-rpc";

type Participant = { id: string; name: string };
type Admin = {
  name: string;
  invite_code: string;
  drawn: boolean;
  drawn_at: string | null;
  participants: Participant[];
  exclusions: { a: string; b: string }[];
};

export default function AdminView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const isClient = useIsClient();
  const saved = useSavedGroups();
  const { state, reload } = useRpc<Admin>("get_admin", { p_admin_token: token });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState<"draw" | "reset" | null>(null);
  const [exA, setExA] = useState("");
  const [exB, setExB] = useState("");

  const group = state.status === "ok" ? state.data : null;

  useEffect(() => {
    if (group) saveGroup({ kind: "admin", token, groupName: group.name, inviteCode: group.invite_code });
  }, [group, token]);

  if (state.status === "loading") return <Loading />;
  if (!group) {
    return (
      <Screen>
        <Header title="Link no válido" subtitle="Este link de organizador no existe." />
        <Link href="/" className="text-center text-muted underline underline-offset-4">
          Ir al inicio
        </Link>
      </Screen>
    );
  }

  const g = group;
  const myToken = saved.find((s) => s.kind === "participant" && s.inviteCode === g.invite_code)?.token;
  const nameOf = (id: string) => g.participants.find((p) => p.id === id)?.name ?? "?";

  async function run(key: string, fn: string, args: Record<string, unknown>) {
    setError("");
    setBusy(key);
    try {
      await rpc(fn, { p_admin_token: token, ...args });
      setConfirming(null);
      reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function addExclusion() {
    if (!exA || !exB || exA === exB) return;
    await run("exclusion", "admin_set_exclusion", { p_a: exA, p_b: exB, p_excluded: true });
    setExA("");
    setExB("");
  }

  const canDraw = g.participants.length >= 3;

  return (
    <Screen>
      <Header title={g.name} subtitle="Sos el organizador de este grupo" />

      {g.drawn ? (
        <Card className="flex flex-col gap-3 border-pine/30 bg-pine/5 text-center">
          <p className="text-lg font-semibold text-pine">🎉 ¡Sorteo realizado!</p>
          <p className="text-muted">
            Avisale a todos que vuelvan a entrar con su link para ver a quién le regalan. Vos tampoco podés ver los
            resultados de los demás.
          </p>
          {myToken && (
            <Link
              href={`/p/${myToken}`}
              className="flex min-h-12 items-center justify-center rounded-xl bg-brand px-4 font-semibold text-white"
            >
              Ver a quién me tocó
            </Link>
          )}
        </Card>
      ) : (
        isClient && (
          <Card>
            <h2 className="mb-1 text-lg font-semibold">1. Invitá a todos</h2>
            <p className="mb-3 text-sm text-muted">Mandá este link al grupo de WhatsApp. Cada uno pone su nombre y listo.</p>
            <ShareLink
              url={absoluteUrl(`/g/${g.invite_code}`)}
              message={`🎁 ¡Sumate al amigo invisible "${g.name}"! Entrá y poné tu nombre:`}
            />
            {!myToken && (
              <Link
                href={`/g/${g.invite_code}`}
                className="mt-3 block text-center text-sm text-muted underline underline-offset-4"
              >
                ¿Vos también participás? Sumate acá
              </Link>
            )}
          </Card>
        )
      )}

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">
            {g.drawn ? "Participantes" : "2. Quiénes se sumaron"} ({g.participants.length})
          </h2>
          <button onClick={reload} className="text-sm text-brand underline underline-offset-4">
            Actualizar
          </button>
        </div>
        {g.participants.length === 0 ? (
          <p className="text-muted">Todavía nadie. Compartí el link 👆</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {g.participants.map((p) => (
              <li key={p.id} className="flex min-h-11 items-center justify-between">
                <span>{p.name}</span>
                {!g.drawn && (
                  <button
                    onClick={() => run(`rm-${p.id}`, "admin_remove_participant", { p_participant_id: p.id })}
                    disabled={busy !== null}
                    className="px-2 text-sm text-muted active:text-brand disabled:opacity-40"
                    aria-label={`Quitar a ${p.name}`}
                  >
                    {busy === `rm-${p.id}` ? "…" : "Quitar"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!g.drawn && g.participants.length >= 2 && (
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Exclusiones (opcional)</h2>
          <p className="mb-3 text-sm text-muted">
            Personas que no se pueden tocar entre sí, por ejemplo una pareja.
          </p>
          {g.exclusions.length > 0 && (
            <ul className="mb-3 flex flex-col gap-2">
              {g.exclusions.map((e) => (
                <li
                  key={`${e.a}-${e.b}`}
                  className="flex items-center justify-between rounded-xl bg-background px-3 py-2"
                >
                  <span>
                    {nameOf(e.a)} ↔ {nameOf(e.b)}
                  </span>
                  <button
                    onClick={() =>
                      run(`ex-${e.a}-${e.b}`, "admin_set_exclusion", { p_a: e.a, p_b: e.b, p_excluded: false })
                    }
                    disabled={busy !== null}
                    className="px-2 text-sm text-muted active:text-brand"
                  >
                    Quitar
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <PersonSelect value={exA} onChange={setExA} people={g.participants} />
              <span className="text-muted">↔</span>
              <PersonSelect value={exB} onChange={setExB} people={g.participants.filter((p) => p.id !== exA)} />
            </div>
            <Button
              variant="secondary"
              onClick={addExclusion}
              disabled={!exA || !exB || exA === exB}
              loading={busy === "exclusion"}
            >
              Agregar exclusión
            </Button>
          </div>
        </Card>
      )}

      <ErrorText>{error}</ErrorText>

      {!g.drawn &&
        (confirming === "draw" ? (
          <Card className="flex flex-col gap-3">
            <p className="text-center font-medium">
              ¿Hacer el sorteo con {g.participants.length} personas? Después nadie más se puede sumar (salvo que lo
              deshagas).
            </p>
            <Button onClick={() => run("draw", "admin_draw", {})} loading={busy === "draw"}>
              Sí, ¡sortear!
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(null)}>
              Cancelar
            </Button>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            <Button onClick={() => setConfirming("draw")} disabled={!canDraw} className="min-h-14 text-lg">
              🎲 Hacer el sorteo
            </Button>
            {!canDraw && <p className="text-center text-sm text-muted">Se necesitan al menos 3 participantes.</p>}
          </div>
        ))}

      {g.drawn &&
        (confirming === "reset" ? (
          <Card className="flex flex-col gap-3">
            <p className="text-center font-medium">
              Se borran los resultados actuales y vas a poder sumar o quitar gente y volver a sortear. Si alguien ya
              vio a quién le tocó, le va a cambiar.
            </p>
            <Button variant="danger" onClick={() => run("reset", "admin_reset_draw", {})} loading={busy === "reset"}>
              Sí, deshacer el sorteo
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(null)}>
              Cancelar
            </Button>
          </Card>
        ) : (
          <Button variant="ghost" onClick={() => setConfirming("reset")}>
            Deshacer sorteo
          </Button>
        ))}

      <Card className="text-sm text-muted">
        🔒 Este es tu link de organizador. No lo compartas: con él se puede quitar gente y rehacer el sorteo.
      </Card>

      <Link href="/" className="text-center text-sm text-muted underline underline-offset-4">
        Mis grupos
      </Link>
    </Screen>
  );
}

function PersonSelect({
  value,
  onChange,
  people,
}: {
  value: string;
  onChange: (v: string) => void;
  people: Participant[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="min-h-12 w-full min-w-0 rounded-xl border border-line bg-white px-3 text-base"
    >
      <option value="">Elegí…</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}
