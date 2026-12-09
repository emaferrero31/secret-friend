"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Header, Loading, Screen } from "@/components/ui";
import { sendPasswordReset, signIn, signUp, useAuth } from "@/lib/auth";

type Mode = "in" | "up" | "forgot";

export default function CuentaPage() {
  const router = useRouter();
  const auth = useAuth();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  if (auth.status === "loading") return <Loading />;

  if (auth.status === "in") {
    return (
      <Screen>
        <Header title="Ya iniciaste sesión" subtitle={auth.email} />
        <Link
          href="/"
          className="flex min-h-12 items-center justify-center rounded-xl bg-brand px-4 font-semibold text-white"
        >
          Ir a mis grupos
        </Link>
      </Screen>
    );
  }

  function switchTo(m: Mode) {
    setMode(m);
    setError("");
    setSent(false);
  }

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError("");
    setLoading(true);
    if (mode === "forgot") {
      const err = await sendPasswordReset(email);
      setLoading(false);
      if (err) setError(err);
      else setSent(true);
      return;
    }
    const err = mode === "in" ? await signIn(email, password) : await signUp(email, password);
    if (err) {
      setError(err);
      setLoading(false);
    } else {
      router.push("/");
    }
  }

  const titles: Record<Mode, [string, string]> = {
    in: ["Iniciar sesión", "Para ver tus grupos desde cualquier dispositivo."],
    up: ["Crear cuenta", "Es opcional: solo sirve para guardar tus grupos."],
    forgot: ["Recuperar contraseña", "Te mandamos un mail para elegir una nueva."],
  };

  return (
    <Screen>
      <Header title={titles[mode][0]} subtitle={titles[mode][1]} />

      {mode !== "forgot" && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-line/50 p-1">
          {(["in", "up"] as const).map((m) => (
            <button
              key={m}
              onClick={() => switchTo(m)}
              className={`min-h-11 rounded-lg text-sm font-semibold ${
                mode === m ? "bg-card text-foreground shadow-sm" : "text-muted"
              }`}
            >
              {m === "in" ? "Ya tengo cuenta" : "Soy nuevo"}
            </button>
          ))}
        </div>
      )}

      <Card>
        {sent ? (
          <div className="flex flex-col gap-3 text-center">
            <p className="text-lg font-semibold">📬 Revisá tu mail</p>
            <p className="text-muted">
              Si hay una cuenta con <b>{email}</b>, te llegó un link para elegir una contraseña nueva. Fijate también en
              spam.
            </p>
            {process.env.NEXT_PUBLIC_DEMO === "1" && (
              <p className="rounded-xl bg-background p-3 text-sm text-muted">
                Modo demo: no se mandan mails. El link aparece en la terminal donde corre <code>npm run demo</code>.
              </p>
            )}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <Field
              label="Email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="tu@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {mode !== "forgot" && (
              <Field
                label={mode === "up" ? "Elegí una contraseña (mínimo 6 caracteres)" : "Contraseña"}
                type="password"
                autoComplete={mode === "up" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            )}
            <ErrorText>{error}</ErrorText>
            <Button type="submit" loading={loading}>
              {mode === "in" ? "Entrar" : mode === "up" ? "Crear cuenta" : "Mandarme el mail"}
            </Button>
          </form>
        )}
      </Card>

      {mode === "in" && (
        <Button variant="ghost" onClick={() => switchTo("forgot")}>
          ¿Olvidaste tu contraseña?
        </Button>
      )}
      {mode === "forgot" && (
        <Button variant="ghost" onClick={() => switchTo("in")}>
          Volver a iniciar sesión
        </Button>
      )}

      <Link href="/" className="text-center text-sm text-muted underline underline-offset-4">
        Seguir sin cuenta
      </Link>
    </Screen>
  );
}
