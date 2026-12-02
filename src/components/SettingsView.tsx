"use client";

import { useState } from "react";
import {
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { getAvatarColorMeta, getInitials } from "@/lib/constants";
import type { UserProfile } from "@/lib/types";

interface SettingsViewProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onOpenFamilyManager: () => void;
  onLogout: () => void;
}

export function SettingsView({
  user,
  onUserUpdated,
  onOpenFamilyManager,
  onLogout,
}: SettingsViewProps) {
  const [name, setName] = useState(user.name);
  const [privacyBlurDefault, setPrivacyBlurDefault] = useState(user.privacyBlurDefault);
  const [autoLockMinutes, setAutoLockMinutes] = useState(user.autoLockMinutes);
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPin, setNewPin] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [savingPin, setSavingPin] = useState(false);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          privacyBlurDefault,
          autoLockMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update settings");
        return;
      }
      onUserUpdated(data.user);
      toast.success("Vault preferences saved");
    } catch {
      toast.error("Network error");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePinAction(disable: boolean) {
    if (!currentPassword) {
      toast.error("Enter your account password to update your PIN.");
      return;
    }
    if (!disable && !/^\d{4,6}$/.test(newPin)) {
      toast.error("PIN must be 4 to 6 digits.");
      return;
    }
    setSavingPin(true);
    try {
      const res = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPin: disable ? null : newPin,
          currentPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update PIN");
        return;
      }
      onUserUpdated(data.user);
      setNewPin("");
      setCurrentPassword("");
      toast.success(disable ? "Quick PIN disabled" : "Quick PIN updated");
    } catch {
      toast.error("Network error");
    } finally {
      setSavingPin(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-tight">Family Vault Settings</h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Single family login: {user.email}
        </p>
      </div>

      {/* Family Members Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm">
            <Users className="w-4 h-4 text-[var(--accent)]" />
            <span>Family Members ({user.members.length})</span>
          </div>
          <button
            type="button"
            onClick={onOpenFamilyManager}
            className="pressable inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Manage / Add
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {user.members.map((m) => {
            const color = getAvatarColorMeta(m.avatarColor);
            return (
              <span
                key={m.id}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-full bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold"
              >
                <span
                  className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
                  style={{ backgroundColor: color.bg }}
                >
                  {getInitials(m.name)}
                </span>
                <span>{m.name}</span>
                <span className="text-[10px] text-[var(--text-muted)] font-normal">
                  ({m.relation})
                </span>
                {m.hasPin && <Lock className="w-3 h-3 text-[var(--accent)]" />}
              </span>
            );
          })}
        </div>
      </div>

      {/* Personalization & Privacy */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4"
      >
        <div className="flex items-center gap-2 font-bold text-sm">
          <UserIcon className="w-4 h-4 text-[var(--accent)]" />
          <span>Vault Profile &amp; Privacy</span>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Family Vault Name
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
          />
        </div>

        <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 cursor-pointer">
          <div>
            <p className="text-sm font-semibold flex items-center gap-1.5">
              <EyeOff className="w-4 h-4 text-[var(--accent)]" />
              Privacy Blur by default
            </p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Blur previews &amp; mask Aadhaar/PAN numbers until tapped
            </p>
          </div>
          <input
            type="checkbox"
            checked={privacyBlurDefault}
            onChange={(e) => setPrivacyBlurDefault(e.target.checked)}
            className="w-5 h-5 accent-[var(--accent)] shrink-0"
          />
        </label>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Auto-Lock Timer (when Quick PIN is enabled)
          </label>
          <select
            value={autoLockMinutes}
            onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
          >
            <option value={0}>Off (Manual lock only)</option>
            <option value={1}>After 1 minute idle</option>
            <option value={5}>After 5 minutes idle</option>
            <option value={15}>After 15 minutes idle</option>
            <option value={30}>After 30 minutes idle</option>
          </select>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="pressable w-full py-3 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold disabled:opacity-60"
        >
          {savingProfile ? "Saving..." : "Save Preferences"}
        </button>
      </form>

      {/* Quick Unlock PIN */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm">
            <KeyRound className="w-4 h-4 text-[var(--accent)]" />
            <span>Quick Unlock PIN</span>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              user.hasPin
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
            }`}
          >
            {user.hasPin ? "Enabled" : "Not set"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="New 4–6 digit PIN"
            className="w-full font-mono-id rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
          />
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Account password to confirm"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={savingPin}
            onClick={() => handlePinAction(false)}
            className="pressable flex-1 py-2.5 px-4 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold disabled:opacity-60"
          >
            {user.hasPin ? "Update PIN" : "Enable PIN"}
          </button>
          {user.hasPin && (
            <button
              type="button"
              disabled={savingPin}
              onClick={() => handlePinAction(true)}
              className="pressable py-2.5 px-4 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold disabled:opacity-60"
            >
              Disable PIN
            </button>
          )}
        </div>
      </div>

      {/* Install as Phone App Tip */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2.5">
        <div className="flex items-center gap-2 font-bold text-sm">
          <Smartphone className="w-4 h-4 text-[var(--accent)]" />
          <span>Install on Phone Home Screen</span>
        </div>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          <strong>iPhone (Safari):</strong> Tap the Share icon → <em>Add to Home Screen</em>.
          <br />
          <strong>Android (Chrome):</strong> Tap the menu (⋮) → <em>Install app</em> or{" "}
          <em>Add to Home screen</em>.
        </p>
        <div className="flex items-center gap-2 pt-1 text-[11px] text-[var(--accent)] font-medium">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>All files use authenticated private Cloudinary storage &amp; signed access.</span>
        </div>
      </div>

      {/* Sign Out */}
      <button
        type="button"
        onClick={onLogout}
        className="pressable w-full py-3.5 rounded-2xl border border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold text-sm inline-flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        Sign Out
      </button>
    </div>
  );
}
