"use client";

import { useState } from "react";
import {
  Check,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AVATAR_COLORS,
  MEMBER_RELATIONS,
  cn,
  getAvatarColorMeta,
  getInitials,
} from "@/lib/constants";
import type { AvatarColorId, FamilyMemberDTO } from "@/lib/types";

interface FamilyManagerModalProps {
  open: boolean;
  members: FamilyMemberDTO[];
  onClose: () => void;
  onMembersUpdated: (
    members: FamilyMemberDTO[],
    unlockedMemberIds?: string[]
  ) => void;
}

export function FamilyManagerModal({
  open,
  members,
  onClose,
  onMembersUpdated,
}: FamilyManagerModalProps) {
  const [editingMember, setEditingMember] = useState<FamilyMemberDTO | null>(null);
  const [addingNew, setAddingNew] = useState(false);

  const [name, setName] = useState("");
  const [relation, setRelation] = useState<string>("Partner");
  const [avatarColor, setAvatarColor] = useState<AvatarColorId>("indigo");
  const [pinInput, setPinInput] = useState("");
  const [currentSecret, setCurrentSecret] = useState("");
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  function startAdd() {
    setEditingMember(null);
    setAddingNew(true);
    setName("");
    setRelation("Partner");
    const nextColor =
      AVATAR_COLORS[members.length % AVATAR_COLORS.length]?.id || "indigo";
    setAvatarColor(nextColor);
    setPinInput("");
    setCurrentSecret("");
  }

  function startEdit(member: FamilyMemberDTO) {
    setAddingNew(false);
    setEditingMember(member);
    setName(member.name);
    setRelation(member.relation);
    setAvatarColor(member.avatarColor);
    setPinInput("");
    setCurrentSecret("");
  }

  function resetForm() {
    setAddingNew(false);
    setEditingMember(null);
    setPinInput("");
    setCurrentSecret("");
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please enter a member name");
      return;
    }

    setSaving(true);
    try {
      if (addingNew) {
        const res = await fetch("/api/family/members", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            relation: relation.trim() || "Other",
            avatarColor,
            pin: pinInput.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Could not add family member");
          return;
        }
        toast.success(`Added ${data.member.name} to your family vault`);
        onMembersUpdated(data.members);
        resetForm();
      } else if (editingMember) {
        const payload: Record<string, unknown> = {
          name: name.trim(),
          relation: relation.trim() || "Other",
          avatarColor,
        };
        if (pinInput.trim()) {
          payload.newPin = pinInput.trim();
          if (editingMember.hasPin) {
            payload.currentSecret = currentSecret;
          }
        }

        const res = await fetch(`/api/family/members/${editingMember.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error || "Could not update member");
          return;
        }
        toast.success(`Updated ${data.member.name}`);
        onMembersUpdated(data.members, data.unlockedMemberIds);
        resetForm();
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDisablePin(member: FamilyMemberDTO) {
    if (!currentSecret) {
      toast.error("Enter the current Profile PIN or family account password to remove PIN.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/family/members/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPin: null, currentSecret }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not remove PIN");
        return;
      }
      toast.success(`Removed Profile PIN for ${member.name}`);
      onMembersUpdated(data.members, data.unlockedMemberIds);
      resetForm();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteMember(member: FamilyMemberDTO) {
    try {
      const res = await fetch(`/api/family/members/${member.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not remove member");
        return;
      }
      const movedNote =
        data.reassignedCount > 0
          ? ` (${data.reassignedCount} doc${data.reassignedCount === 1 ? "" : "s"} moved to Shared Family)`
          : "";
      toast.success(`Removed ${member.name}${movedNote}`);
      onMembersUpdated(data.members, data.unlockedMemberIds);
      if (editingMember?.id === member.id) resetForm();
    } catch {
      toast.error("Network error");
    }
  }

  const showEditor = addingNew || Boolean(editingMember);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl animate-sheet-enter md:animate-modal-enter"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold">Family Members</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Everyone&apos;s documents under one family login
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

        {/* Body */}
        <div className="flex-1 sheet-scroll p-5 space-y-4 pb-safe">
          {!showEditor ? (
            <>
              <div className="space-y-2">
                {members.map((m) => {
                  const color = getAvatarColorMeta(m.avatarColor);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-xl text-white font-bold text-xs flex items-center justify-center shrink-0"
                          style={{ backgroundColor: color.bg }}
                        >
                          {getInitials(m.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-sm truncate">{m.name}</p>
                            {m.hasPin && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[10px] font-semibold">
                                <Lock className="w-2.5 h-2.5" />
                                PIN
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {m.relation}
                            {m.isPrimary ? " · Primary" : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(m)}
                          aria-label={`Edit ${m.name}`}
                          className="pressable p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!m.isPrimary && members.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteMember(m)}
                            aria-label={`Remove ${m.name}`}
                            className="pressable p-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={startAdd}
                className="pressable w-full py-3 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Family Member
              </button>

              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed text-center">
                Removing a member never deletes their documents—they safely move to{" "}
                <strong>Shared Family</strong>.
              </p>
            </>
          ) : (
            <form onSubmit={handleSaveMember} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm">
                  {addingNew ? "Add Family Member" : `Edit ${editingMember?.name}`}
                </h3>
                <button
                  type="button"
                  onClick={resetForm}
                  className="pressable text-xs font-semibold text-[var(--text-muted)]"
                >
                  Back to list
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Mom, Sourabh, Aarav"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Relation
                  </label>
                  <select
                    value={relation}
                    onChange={(e) => setRelation(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
                  >
                    {MEMBER_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Avatar Color */}
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Avatar Color
                </span>
                <div className="flex items-center gap-2.5">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAvatarColor(c.id)}
                      aria-label={c.label}
                      className={cn(
                        "pressable w-8 h-8 rounded-full flex items-center justify-center text-white",
                        avatarColor === c.id &&
                          "ring-2 ring-offset-2 ring-[var(--text)] ring-offset-[var(--surface)]"
                      )}
                      style={{ backgroundColor: c.bg }}
                    >
                      {avatarColor === c.id && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional Per-Member Profile PIN */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
                    Optional Profile PIN Lock
                  </span>
                  {editingMember && (
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {editingMember.hasPin ? "PIN Active" : "Unlocked"}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Protect this member&apos;s documents behind a personal 4–6 digit PIN (like Netflix Profile Lock). Leave blank to keep open.
                </p>

                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder={
                    editingMember?.hasPin
                      ? "New 4–6 digit PIN (leave blank to keep)"
                      : "Optional 4–6 digit PIN"
                  }
                  className="w-full font-mono-id rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                />

                {editingMember?.hasPin && (
                  <div className="space-y-2">
                    <input
                      type="password"
                      value={currentSecret}
                      onChange={(e) => setCurrentSecret(e.target.value)}
                      placeholder="Current Profile PIN or Family Password (to change/remove PIN)"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleDisablePin(editingMember)}
                      className="pressable text-xs font-semibold text-rose-600 dark:text-rose-400"
                    >
                      Remove Profile PIN
                    </button>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="pressable px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="pressable flex-1 py-3 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : addingNew
                      ? "Add Member"
                      : "Save Member"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
