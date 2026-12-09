"use client";

import { useState, useSyncExternalStore, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

export function Screen({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 px-5 pt-8 pb-12">
      {children}
    </main>
  );
}

export function Header({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="flex flex-col items-center gap-2 text-center">
      <GiftIcon className="h-14 w-14" />
      <h1 className="text-2xl font-bold leading-tight text-balance">{title}</h1>
      {subtitle && <p className="text-base text-muted text-balance">{subtitle}</p>}
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-card p-5 shadow-sm ${className}`}>
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
};

export function Button({ variant = "primary", loading, className = "", children, disabled, ...rest }: BtnProps) {
  const styles = {
    primary: "bg-brand text-white active:bg-brand-dark",
    secondary: "bg-card text-foreground border border-line active:bg-line/40",
    ghost: "bg-transparent text-muted underline underline-offset-4",
    danger: "bg-card text-brand border border-brand/40 active:bg-brand/10",
  }[variant];
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition disabled:opacity-50 ${styles} ${className}`}
    >
      {loading ? "Un momento…" : children}
    </button>
  );
}

export function Field({ label, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">{label}</span>
      <input
        {...rest}
        className="min-h-12 rounded-xl border border-line bg-white px-4 text-base text-foreground outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
      />
    </label>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand-dark">
      {children}
    </p>
  );
}

export function Loading() {
  return (
    <Screen>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-24 text-muted">
        <GiftIcon className="h-12 w-12 animate-bounce" />
        <span>Cargando…</span>
      </div>
    </Screen>
  );
}

/** Botones para compartir un link: WhatsApp, compartir nativo y copiar. */
export function ShareLink({ url, message }: { url: string; message: string }) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(
    () => () => {},
    () => "share" in navigator,
    () => false,
  );
  const text = `${message}\n${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copiá el link:", url);
    }
  }

  async function nativeShare() {
    try {
      await navigator.share({ text });
    } catch {
      /* cancelado */
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="truncate rounded-xl bg-background px-4 py-3 font-mono text-sm text-muted">{url}</div>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-12 items-center justify-center rounded-xl bg-[#25D366] px-4 text-base font-semibold text-white"
      >
        Enviar por WhatsApp
      </a>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={copy}>
          {copied ? "¡Copiado!" : "Copiar link"}
        </Button>
        {canShare && (
          <Button variant="secondary" onClick={nativeShare}>
            Compartir…
          </Button>
        )}
      </div>
    </div>
  );
}

export function GiftIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={4}
      strokeLinejoin="round"
      strokeLinecap="round"
      className={`text-brand ${className}`}
      aria-hidden
    >
      <rect x="13" y="32" width="38" height="27" />
      <line x1="32" y1="32" x2="32" y2="59" />
      <g transform="rotate(-22 28 22)">
        <rect x="7" y="18" width="40" height="10" />
        <path d="M27 18c-6-1-11-5-9-9 3-4 8 1 9 9z" />
        <path d="M27 18c2-7 8-11 11-7 2 4-4 7-11 7z" />
      </g>
    </svg>
  );
}
