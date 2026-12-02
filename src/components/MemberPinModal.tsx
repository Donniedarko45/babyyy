"use client";

import { useEffect, useState } from "react";
import { Delete, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { cn, getAvatarColorMeta, getInitials } from "@/lib/constants";
import type { FamilyMemberDTO } from "@/lib/types";

interface MemberPinModalProps {
  member: FamilyMemberDTO | null;
  onClose: () => void;
  onUnlocked: (member: FamilyMemberDTO, unlockedMemberIds: string[]) => void;
}

export function MemberPinModal({
  member,
  onClose,
  onUnlocked,
}: MemberPinModalProps) {
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setPin("");
    setErrorMsg("");
  }, [member?.id]);

  if (!member) return null;

  const color = getAvatarColorMeta(member.avatarColor);

  async function handleSubmit(candidate: string) {
    if (!member || candidate.length < 4 || verifying) return;
    setVerifying(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/family/members/${member.id}/unlock`, {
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
      toast.success(`Unlocked ${member.name}'s profile`);
      onUnlocked(member, data.unlockedMemberIds || []);
    } catch {
      setErrorMsg("Connection error. Please try again.");
    } finally {
      setVerifying(false);
    }
  }

  function appendDigit(digit: string) {
    if (pin.length >= 6 || verifying) return;
    setErrorMsg("");
    setPin((prev) => prev + digit);
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-sm rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl p-6 pb-safe space-y-5 animate-sheet-enter md:animate-modal-enter"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-11 h-11 rounded-2xl text-white font-bold text-sm flex items-center justify-center shrink-0"
              style={{ backgroundColor: color.bg }}
            >
              {getInitials(member.name)}
            </div>
            <div>
              <h3 className="font-bold text-base flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
                {member.name}&apos;s Profile
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Enter {member.name}&apos;s 4–6 digit Profile PIN
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="pressable w-8 h-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dots */}
        <div className="flex flex-col items-center gap-2 py-1">
          <div className="flex items-center gap-3">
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
        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => appendDigit(digit)}
              className="pressable h-14 rounded-2xl bg-[var(--bg)] border border-[var(--border)] text-xl font-semibold"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Backspace"
            className="pressable h-14 rounded-2xl bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => appendDigit("0")}
            className="pressable h-14 rounded-2xl bg-[var(--bg)] border border-[var(--border)] text-xl font-semibold"
          >
            0
          </button>
          <button
            type="button"
            disabled={pin.length < 4 || verifying}
            onClick={() => handleSubmit(pin)}
            className="pressable h-14 rounded-2xl bg-[var(--accent)] text-white text-sm font-bold disabled:opacity-40"
          >
            {verifying ? "..." : "Unlock"}
          </button>
        </div>
      </div>
    </div>
  );
}
