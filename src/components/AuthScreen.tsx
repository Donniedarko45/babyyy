"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { UserProfile } from "@/lib/types";

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile) => void;
}

interface HealthStatus {
  mongoConfigured: boolean;
  cloudinaryConfigured: boolean;
  demoMode?: boolean;
  demoEmail?: string;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: HealthStatus) => setHealth(d))
      .catch(() => {});
  }, []);

  async function loginWithCredentials(loginEmail: string, loginPassword: string) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: loginEmail, password: loginPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Sign in failed");
      return;
    }
    toast.success(`Welcome back, ${data.user.name}`);
    onAuthenticated(data.user);
  }

  async function handleDemoLogin() {
    setDemoLoading(true);
    try {
      await loginWithCredentials("demo@docunest.app", "demo1234");
    } catch {
      toast.error("Could not connect to server. Please try again.");
    } finally {
      setDemoLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "login") {
        await loginWithCredentials(email, password);
        return;
      }

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          pin: pin.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not create account");
        return;
      }
      toast.success(`Welcome to DocuNest, ${data.user.name}!`);
      onAuthenticated(data.user);
    } catch {
      toast.error("Could not connect to server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col justify-center items-center px-4 py-10 pt-safe pb-safe">
      <div className="w-full max-w-md space-y-5 animate-modal-enter">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center shadow-sm">
            <ShieldCheck className="w-7 h-7" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">DocuNest</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">
              One private home for Aadhaar, PAN, marksheets &amp; every important document.
            </p>
          </div>
        </div>

        {/* Instant Local Demo Banner when MongoDB / Cloudinary keys aren't set */}
        {health?.demoMode && (
          <div className="rounded-3xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Family Vault Demo Ready
                </p>
                <p className="text-xs text-[var(--text)]/80 mt-1 leading-relaxed">
                  One family login preloaded with <strong>Ananya, Sourabh, Mom, Dad</strong> &amp; <strong>Shared Family</strong> docs—no DB or Cloudinary keys required.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)]/85 border border-[var(--border)] px-3.5 py-2.5 text-xs space-y-1 font-mono-id">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Family Email:</span>
                <span className="font-semibold select-text">demo@docunest.app</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Password:</span>
                <span className="font-semibold select-text">demo1234</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-muted)]">Vault PIN / Dad PIN:</span>
                <span className="font-semibold select-text">1234 / 4321</span>
              </div>
            </div>

            <button
              type="button"
              disabled={demoLoading}
              onClick={handleDemoLogin}
              className="pressable w-full py-3 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <span>{demoLoading ? "Opening Family Demo..." : "Open Family Demo Vault"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm space-y-5">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[var(--surface-subtle)]">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`pressable py-2.5 text-sm font-semibold rounded-xl ${
                mode === "login"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`pressable py-2.5 text-sm font-semibold rounded-xl ${
                mode === "register"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Create Vault
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
                >
                  Family or Your Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sharma Family or Ananya"
                  autoComplete="name"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={mode === "register" ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
                  autoComplete={mode === "register" ? "new-password" : "current-password"}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 pr-11 outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="pressable absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[var(--text-muted)] rounded-lg"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-pin"
                  className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
                >
                  Quick Unlock PIN{" "}
                  <span className="font-normal normal-case">(optional, 4–6 digits)</span>
                </label>
                <input
                  id="auth-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{4,6}"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="e.g. 2468"
                  autoComplete="off"
                  className="w-full font-mono-id tracking-[0.25em] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 outline-none focus:border-[var(--accent)]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="pressable w-full py-3.5 px-4 rounded-xl bg-[var(--text)] text-[var(--bg)] font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              <span>
                {submitting
                  ? mode === "register"
                    ? "Creating your vault..."
                    : "Signing in..."
                  : mode === "register"
                    ? "Create Private Vault"
                    : "Sign In"}
              </span>
            </button>
          </form>
        </div>

        {/* Reassuring Highlights */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-3">
            <Lock className="w-4 h-4 mx-auto text-[var(--accent)] mb-1" />
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Private Storage</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-3">
            <FileCheck2 className="w-4 h-4 mx-auto text-[var(--accent)] mb-1" />
            <p className="text-[11px] font-medium text-[var(--text-muted)]">KYC Watermark</p>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-3">
            <Sparkles className="w-4 h-4 mx-auto text-[var(--accent)] mb-1" />
            <p className="text-[11px] font-medium text-[var(--text-muted)]">Front+Back PDF</p>
          </div>
        </div>
      </div>
    </div>
  );
}
