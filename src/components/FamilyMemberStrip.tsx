"use client";

import { Home, Lock, LockOpen, Plus, Users } from "lucide-react";
import { cn, getAvatarColorMeta, getInitials } from "@/lib/constants";
import type { FamilyMemberDTO } from "@/lib/types";

export type MemberFilter = "all" | "shared" | string;

interface FamilyMemberStripProps {
  members: FamilyMemberDTO[];
  selectedMember: MemberFilter;
  unlockedMemberIds: string[];
  lockedMemberCounts: Record<string, number>;
  onSelectMember: (filter: MemberFilter) => void;
  onRequestUnlock: (member: FamilyMemberDTO) => void;
  onOpenManager: () => void;
}

export function FamilyMemberStrip({
  members,
  selectedMember,
  unlockedMemberIds,
  lockedMemberCounts,
  onSelectMember,
  onRequestUnlock,
  onOpenManager,
}: FamilyMemberStripProps) {
  const unlockedSet = new Set(unlockedMemberIds);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--accent)]" />
          Family Profiles
        </span>
        <button
          type="button"
          onClick={onOpenManager}
          className="pressable text-[11px] font-semibold text-[var(--accent)] inline-flex items-center gap-1 px-2 py-0.5 rounded-lg"
        >
          <Plus className="w-3 h-3" />
          Manage Family
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {/* All Family */}
        <button
          type="button"
          onClick={() => onSelectMember("all")}
          className={cn(
            "pressable shrink-0 flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full border text-xs font-semibold",
            selectedMember === "all"
              ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)] shadow-2xs"
              : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
          )}
        >
          <span
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center",
              selectedMember === "all"
                ? "bg-[var(--bg)]/15 text-[var(--bg)]"
                : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
            )}
          >
            <Users className="w-3.5 h-3.5" />
          </span>
          <span>All Family</span>
        </button>

        {/* Individual Members */}
        {members.map((member) => {
          const color = getAvatarColorMeta(member.avatarColor);
          const isLocked = member.hasPin && !unlockedSet.has(member.id);
          const isUnlockedPin = member.hasPin && unlockedSet.has(member.id);
          const active = selectedMember === member.id;
          const lockedCount = lockedMemberCounts[member.id] || 0;

          return (
            <button
              key={member.id}
              type="button"
              onClick={() => {
                if (isLocked) {
                  onRequestUnlock(member);
                } else {
                  onSelectMember(member.id);
                }
              }}
              className={cn(
                "pressable shrink-0 flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full border text-xs font-semibold",
                active
                  ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-2xs"
                  : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
              )}
            >
              <span
                className="relative w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                style={{ backgroundColor: color.bg }}
              >
                {getInitials(member.name)}
                {isLocked && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] flex items-center justify-center">
                    <Lock className="w-2 h-2" />
                  </span>
                )}
              </span>

              <span className="flex items-center gap-1">
                <span>{member.name}</span>
                {isLocked && lockedCount > 0 && (
                  <span className="text-[10px] opacity-70">({lockedCount})</span>
                )}
                {isUnlockedPin && (
                  <LockOpen className="w-3 h-3 opacity-80" />
                )}
              </span>
            </button>
          );
        })}

        {/* Shared Household Docs */}
        <button
          type="button"
          onClick={() => onSelectMember("shared")}
          className={cn(
            "pressable shrink-0 flex items-center gap-2 pl-1.5 pr-3.5 py-1.5 rounded-full border text-xs font-semibold",
            selectedMember === "shared"
              ? "bg-[var(--accent)] text-white border-[var(--accent)] shadow-2xs"
              : "bg-[var(--surface)] text-[var(--text)] border-[var(--border)]"
          )}
        >
          <span
            className={cn(
              "w-7 h-7 rounded-full flex items-center justify-center",
              selectedMember === "shared"
                ? "bg-white/20 text-white"
                : "bg-[var(--accent-soft)] text-[var(--accent)]"
            )}
          >
            <Home className="w-3.5 h-3.5" />
          </span>
          <span>Shared</span>
        </button>

        {/* Quick Add Member */}
        <button
          type="button"
          onClick={onOpenManager}
          aria-label="Add family member"
          className="pressable shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full border border-dashed border-[var(--border)] bg-[var(--bg)] text-xs font-semibold text-[var(--text-muted)]"
        >
          <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Add</span>
        </button>
      </div>
    </section>
  );
}
