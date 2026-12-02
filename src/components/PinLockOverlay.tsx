"use client";

import { useState } from "react";
import { Delete, Lock, LogOut } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/constants";

interface PinLockOverlayProps {
  userName: string;
  onUnlocked: () => void;
  onLogout: () => void;
}

export function PinLockOverlay({
  userName,
  onUnlocked,
  onLogout,
}: PinLockOverlayProps) {
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function submitPin(candidate: string) {
    if (candidate.length < 4 || verifying) return;
    setVerifying(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: candidate }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Incorrect PIN");
        setPin("");
        return;
      }
      toast.success("Vault unlocked");
      onUnlocked();
    } catch {
      setErrorMsg("Connection error. Try again.");
    } finally {
      setVerifying(false);
    }
  }

  function handleDigit(digit: string) {
    if (pin.length >= 6 || verifying) return;
    setErrorMsg("");
    const next = pin + digit;
    setPin(next);
  }

  function handleBackspace() {
    setPin((prev) => prev.slice(0, -1));
  }

  return (
    <div className="fixed inset-0 z-[80] h-[100dvh] bg-[var(--bg)] flex flex-col items-center justify-between px-6 py-10 pt-safe pb-safe">
      <div className="flex flex-col items-center text-center space-y-3 mt-6">
        <div className="w-14 h-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <div>
          <h2 className="text-xl font-bold tracking-tight">{userName}&apos;s Vault Locked</h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Enter your 4–6 digit Quick PIN to view documents
          </p>
        </div>

        {/* PIN Dot Indicators */}
        <div className="flex items-center gap-3 pt-4">
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "w-3.5 h-3.5 rounded-full border-2 transition-[transform,background-color] duration-150",
                i < pin.length
                  ? "bg-[var(--accent)] border-[var(--accent)] scale-110"
                  : "border-[var(--border)] bg-transparent"
              )}
            />
          ))}
        </div>
        {errorMsg && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Numeric Keypad */}
      <div className="w-full max-w-xs space-y-4">
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className="pressable h-16 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-2xl font-semibold shadow-2xs"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="pressable h-16 rounded-2xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
          >
            <Delete className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit("0")}
            className="pressable h-16 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-2xl font-semibold shadow-2xs"
          >
            0
          </button>
          <button
            type="button"
            disabled={pin.length < 4 || verifying}
            onClick={() => submitPin(pin)}
            className="pressable h-16 rounded-2xl bg-[var(--accent)] text-white text-sm font-bold disabled:opacity-40"
          >
            {verifying ? "..." : "Unlock"}
          </button>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="pressable w-full py-2.5 text-xs font-semibold text-[var(--text-muted)] inline-flex items-center justify-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out &amp; unlock with password instead
        </button>
      </div>
    </div>
  );
}
