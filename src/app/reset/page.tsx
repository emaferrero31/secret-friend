"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Header, Loading, Screen } from "@/components/ui";
import { updatePassword, useAuth } from "@/lib/auth";

// Acá llega el link del mail de "olvidé mi contraseña". Supabase inicia la
// sesión solo a partir del link, y acá se elige la contraseña nueva.
export default function ResetPage() {
  const router = useRouter();
  const auth = useAuth();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (auth.status === "loading") return <Loading />;

  if (auth.status === "out") {
    return (
      <Screen>
        <Header title="El link venció" subtitle="Pedí uno nuevo desde “¿Olvidaste tu contraseña?”." />
        <Link
          href="/cuenta"
          className="flex min-h-12 items-center justify-center rounded-xl bg-brand px-4 font-semibold text-white"
        >
          Volver
        </Link>
      </Screen>
    );
  }

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const err = await updatePassword(password);
    if (err) {
      setError(err);
      setLoading(false);
    } else {
      router.push("/");
    }
  }

  return (
    <Screen>
      <Header title="Elegí una contraseña nueva" subtitle={auth.email} />
      <Card>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <Field
            label="Contraseña nueva (mínimo 6 caracteres)"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
            autoFocus
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={loading}>
            Guardar y entrar
          </Button>
        </form>
      </Card>
    </Screen>
  );
}
