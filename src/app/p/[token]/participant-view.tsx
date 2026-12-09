"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Button, Card, GiftIcon, Header, Loading, Screen, ShareLink } from "@/components/ui";
import { absoluteUrl, saveGroup, useIsClient } from "@/lib/storage";
import { useRpc } from "@/lib/use-rpc";

type Me = {
  group_name: string;
  invite_code: string;
  my_name: string;
  drawn: boolean;
  participants: string[];
  receiver_name: string | null;
} | null;

export default function ParticipantView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const isClient = useIsClient();
  const { state, reload } = useRpc<Me>("get_participant", { p_token: token });
  const [revealed, setRevealed] = useState(false);

  const me = state.status === "ok" ? state.data : null;

  // Si abre su link en otro celu, lo recordamos ahí también.
  const groupName = me?.group_name;
  const inviteCode = me?.invite_code;
  useEffect(() => {
    if (groupName && inviteCode) saveGroup({ kind: "participant", token, groupName, inviteCode });
  }, [groupName, inviteCode, token]);

  // Mientras no haya sorteo, se actualiza sola: cada 15 s y al volver a la pestaña.
  const waiting = me ? !me.drawn : false;
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(reload, 15000);
    const onVisible = () => document.visibilityState === "visible" && reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, reload]);

  if (state.status === "loading") return <Loading />;

  if (!me) {
    return (
      <Screen>
        <Header title="Link no válido" subtitle="Puede que te hayan quitado del grupo. Hablá con el organizador." />
        <Link href="/" className="text-center text-muted underline underline-offset-4">
          Ir al inicio
        </Link>
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={me.group_name} subtitle={`Hola, ${me.my_name} 👋`} />

      {me.drawn && me.receiver_name ? (
        <Card className="flex flex-col items-center gap-4 py-8 text-center">
          {revealed ? (
            <>
              <p className="text-muted">Te toca regalarle a</p>
              <p className="animate-pop text-4xl font-bold text-brand">{me.receiver_name}</p>
              <p className="text-sm text-muted">🤫 ¡Que no se entere nadie!</p>
              <Button variant="ghost" onClick={() => setRevealed(false)}>
                Ocultar
              </Button>
            </>
          ) : (
            <button
              onClick={() => setRevealed(true)}
              className="flex flex-col items-center gap-3 rounded-2xl p-4 active:scale-95"
            >
              <GiftIcon className="h-24 w-24 animate-bounce" />
              <span className="text-xl font-semibold">Tocá para ver quién te tocó</span>
              <span className="text-sm text-muted">Fijate que nadie esté mirando 👀</span>
            </button>
          )}
        </Card>
      ) : (
        <Card className="flex flex-col gap-3 text-center">
          <p className="text-lg font-semibold">✅ ¡Ya estás anotado!</p>
          <p className="text-muted">
            Todavía no se hizo el sorteo. Cuando el organizador lo haga, vas a ver acá a quién le tenés que regalar.
          </p>
          <p className="flex items-center justify-center gap-2 text-sm text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-pine" />
            Esperando el sorteo…
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 text-sm font-medium text-muted">Participantes ({me.participants.length})</h2>
        <p>{me.participants.join(", ")}</p>
      </Card>

      {isClient && (
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Guardá tu link personal</h2>
          <p className="mb-3 text-sm text-muted">
            Es tu entrada al grupo. Si cambiás de celu o borrás el navegador, lo vas a necesitar. Mandátelo a vos
            mismo por WhatsApp. No se lo pases a nadie.
          </p>
          <ShareLink url={absoluteUrl(`/p/${token}`)} message={`Mi link del amigo invisible "${me.group_name}":`} />
        </Card>
      )}

      <Link href="/" className="text-center text-sm text-muted underline underline-offset-4">
        Mis grupos
      </Link>
    </Screen>
  );
}
