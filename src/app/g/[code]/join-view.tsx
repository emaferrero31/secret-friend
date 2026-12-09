"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Button, Card, ErrorText, Field, Header, Loading, Screen } from "@/components/ui";
import { rpc } from "@/lib/supabase";
import { saveGroup, useSavedGroups } from "@/lib/storage";
import { useRpc } from "@/lib/use-rpc";

type Invite = { name: string; drawn: boolean; participants: string[] } | null;

export default function JoinView({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const saved = useSavedGroups();
  const myToken = saved.find((g) => g.kind === "participant" && g.inviteCode === code)?.token;
  const { state } = useRpc<Invite>("get_invite", { p_invite_code: code });
  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState("");

  // Si ya me sumé desde este celu, voy directo a mi pantalla.
  useEffect(() => {
    if (myToken) router.replace(`/p/${myToken}`);
  }, [myToken, router]);

  if (myToken || state.status === "loading") return <Loading />;

  if (state.status === "error" || !state.data) {
    return (
      <Screen>
        <Header title="Link no válido" subtitle="Pedile al organizador que te vuelva a pasar el link." />
        <Link href="/" className="text-center text-muted underline underline-offset-4">
          Ir al inicio
        </Link>
      </Screen>
    );
  }

  const group = state.data;

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError("");
    setJoining(true);
    try {
      const token = await rpc<string>("join_group", { p_invite_code: code, p_name: name.trim() });
      saveGroup({ kind: "participant", token, groupName: group.name, inviteCode: code });
      router.push(`/p/${token}`);
    } catch (err) {
      setError((err as Error).message);
      setJoining(false);
    }
  }

  if (group.drawn) {
    return (
      <Screen>
        <Header
          title={group.name}
          subtitle="El sorteo ya se hizo. Si estabas anotado, entrá con tu link personal (el que guardaste al sumarte)."
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <Header title={group.name} subtitle="Te invitaron a este amigo invisible 🎁" />

      <Card>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field
            label="¿Cómo te llamás?"
            placeholder="Tu nombre"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoFocus
            required
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={joining} disabled={!name.trim()}>
            Sumarme
          </Button>
        </form>
      </Card>

      {group.participants.length > 0 && (
        <Card>
          <h2 className="mb-2 text-sm font-medium text-muted">Ya se sumaron ({group.participants.length})</h2>
          <p className="text-base">{group.participants.join(", ")}</p>
        </Card>
      )}
    </Screen>
  );
}
