"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Header, Screen } from "@/components/ui";
import { rpc } from "@/lib/supabase";
import { saveGroup, useSavedGroups } from "@/lib/storage";
import { signOut, useAuth } from "@/lib/auth";

export default function Home() {
  const router = useRouter();
  const [groupName, setGroupName] = useState("");
  const [myName, setMyName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const saved = useSavedGroups();
  const auth = useAuth();

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await rpc<{ admin_token: string; invite_code: string; participant_token: string | null }>(
        "create_group",
        { p_name: groupName.trim(), p_admin_name: myName.trim() || null },
      );
      saveGroup({ kind: "admin", token: res.admin_token, groupName: groupName.trim(), inviteCode: res.invite_code });
      if (res.participant_token) {
        saveGroup({
          kind: "participant",
          token: res.participant_token,
          groupName: groupName.trim(),
          inviteCode: res.invite_code,
        });
      }
      router.push(`/admin/${res.admin_token}`);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Header title="Amigo Invisible" subtitle="Creá el grupo, compartí el link y hacé el sorteo." />

      {saved.length > 0 && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Mis grupos</h2>
          <ul className="flex flex-col gap-2">
            {saved.map((g) => (
              <li key={`${g.kind}-${g.token}`}>
                <Link
                  href={g.kind === "admin" ? `/admin/${g.token}` : `/p/${g.token}`}
                  className="flex min-h-12 items-center justify-between rounded-xl border border-line px-4 py-2 active:bg-line/40"
                >
                  <span className="font-medium">{g.groupName}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      g.kind === "admin" ? "bg-pine/10 text-pine" : "bg-brand/10 text-brand"
                    }`}
                  >
                    {g.kind === "admin" ? "Organizo" : "Participo"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <h2 className="mb-4 text-lg font-semibold">Crear un grupo nuevo</h2>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field
            label="Nombre del grupo"
            placeholder="Navidad Familia 2026"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            maxLength={80}
            required
          />
          <Field
            label="Tu nombre (dejalo vacío si no participás)"
            placeholder="Ema"
            value={myName}
            onChange={(e) => setMyName(e.target.value)}
            maxLength={40}
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={loading} disabled={!groupName.trim()}>
            Crear grupo
          </Button>
        </form>
      </Card>

      {auth.status === "out" && (
        <Card className="flex flex-col gap-3 text-center">
          <p className="text-sm text-muted">
            Tus grupos se guardan en este dispositivo. Con una cuenta (opcional) los ves desde cualquier celu o compu.
          </p>
          <Link
            href="/cuenta"
            className="flex min-h-12 items-center justify-center rounded-xl border border-line font-semibold active:bg-line/40"
          >
            Iniciar sesión o crear cuenta
          </Link>
        </Card>
      )}
      {auth.status === "in" && (
        <p className="text-center text-sm text-muted">
          Sesión iniciada como <b className="text-foreground">{auth.email}</b>
          <br />
          <button onClick={() => void signOut()} className="mt-1 underline underline-offset-4">
            Cerrar sesión
          </button>
        </p>
      )}
    </Screen>
  );
}
