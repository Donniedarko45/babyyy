"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Eye,
  EyeOff,
  FolderKanban,
  FolderOpen,
  Lock,
  Pin,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AuthScreen } from "./AuthScreen";
import { DocumentCard } from "./DocumentCard";
import { DocumentDetailSheet } from "./DocumentDetailSheet";
import { DocumentFormSheet } from "./DocumentFormSheet";
import { FamilyManagerModal } from "./FamilyManagerModal";
import { FamilyMemberStrip, type MemberFilter } from "./FamilyMemberStrip";
import { MemberPinModal } from "./MemberPinModal";
import { PinLockOverlay } from "./PinLockOverlay";
import { SettingsView } from "./SettingsView";
import { SharePacksView } from "./SharePacksView";
import { WatermarkShareModal } from "./WatermarkShareModal";
import {
  CATEGORIES,
  cn,
  getExpiryStatus,
  maskDocumentNumber,
} from "@/lib/constants";
import type {
  CategoryId,
  DocumentDTO,
  FamilyMemberDTO,
  SharePackDTO,
  UserProfile,
} from "@/lib/types";

type ActiveTab = "vault" | "packs" | "trash" | "settings";
type CategoryFilter = "all" | CategoryId | "expiring";

export function VaultApp() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>("vault");
  const [documents, setDocuments] = useState<DocumentDTO[]>([]);
  const [trashDocs, setTrashDocs] = useState<DocumentDTO[]>([]);
  const [packs, setPacks] = useState<SharePackDTO[]>([]);
  const [loadingVault, setLoadingVault] = useState(false);

  // Family member state
  const [selectedMember, setSelectedMember] = useState<MemberFilter>("all");
  const [unlockedMemberIds, setUnlockedMemberIds] = useState<string[]>([]);
  const [lockedMemberCounts, setLockedMemberCounts] = useState<Record<string, number>>({});
  const [unlockTargetMember, setUnlockTargetMember] = useState<FamilyMemberDTO | null>(null);
  const [familyManagerOpen, setFamilyManagerOpen] = useState(false);

  const [privacyBlur, setPrivacyBlur] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  // Modals & sheets
  const [formOpen, setFormOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<DocumentDTO | null>(null);
  const [initialPresetName, setInitialPresetName] = useState<string | undefined>(
    undefined
  );
  const [viewingDoc, setViewingDoc] = useState<DocumentDTO | null>(null);
  const [watermarkTarget, setWatermarkTarget] = useState<{
    doc: DocumentDTO;
    fileIndex: number;
  } | null>(null);
  const [copiedQuickId, setCopiedQuickId] = useState<string | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);

  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadVaultData = useCallback(async () => {
    setLoadingVault(true);
    try {
      const [docsRes, trashRes, packsRes] = await Promise.all([
        fetch("/api/documents"),
        fetch("/api/documents?trash=1"),
        fetch("/api/packs"),
      ]);
      if (docsRes.ok) {
        const d = await docsRes.json();
        setDocuments(d.documents || []);
        setLockedMemberCounts(d.lockedMemberCounts || {});
      }
      if (trashRes.ok) {
        const t = await trashRes.json();
        setTrashDocs(t.documents || []);
      }
      if (packsRes.ok) {
        const p = await packsRes.json();
        setPacks(p.packs || []);
      }
    } catch {
      toast.error("Could not refresh your vault.");
    } finally {
      setLoadingVault(false);
    }
  }, []);

  // Bootstrap session
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          setUser(data.user);
          setUnlockedMemberIds(data.unlockedMemberIds || []);
          setPrivacyBlur(Boolean(data.user.privacyBlurDefault));
          loadVaultData();
        }
      })
      .catch(() => {})
      .finally(() => setBooting(false));
  }, [loadVaultData]);

  // Auto-lock after inactivity when Quick PIN is enabled
  useEffect(() => {
    if (!user?.hasPin || !user.autoLockMinutes || isLocked) {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }

    const timeoutMs = user.autoLockMinutes * 60 * 1000;
    const resetTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setIsLocked(true);
      }, timeoutMs);
    };

    resetTimer();
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [user?.hasPin, user?.autoLockMinutes, isLocked]);

  const members = useMemo(() => user?.members || [], [user?.members]);

  const memberById = useMemo(() => {
    const map = new Map<string, FamilyMemberDTO>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const activeMemberObj =
    selectedMember !== "all" && selectedMember !== "shared"
      ? memberById.get(selectedMember) || null
      : null;

  // Scope documents to selected family member (or all / shared)
  const memberScopedDocs = useMemo(() => {
    if (selectedMember === "all") return documents;
    if (selectedMember === "shared") {
      return documents.filter((d) => d.memberId === null);
    }
    return documents.filter((d) => d.memberId === selectedMember);
  }, [documents, selectedMember]);

  const pinnedDocs = useMemo(
    () => memberScopedDocs.filter((d) => d.isPinned),
    [memberScopedDocs]
  );

  const expiringDocs = useMemo(
    () =>
      memberScopedDocs.filter((d) => {
        const st = getExpiryStatus(d.expiryDate).status;
        return st === "expired" || st === "soon";
      }),
    [memberScopedDocs]
  );

  const lockedMembersWithDocs = useMemo(
    () =>
      members.filter(
        (m) =>
          m.hasPin &&
          !unlockedMemberIds.includes(m.id) &&
          (lockedMemberCounts[m.id] || 0) > 0
      ),
    [members, unlockedMemberIds, lockedMemberCounts]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memberScopedDocs.filter((doc) => {
      if (categoryFilter === "expiring") {
        const st = getExpiryStatus(doc.expiryDate).status;
        if (st !== "expired" && st !== "soon") return false;
      } else if (categoryFilter !== "all" && doc.category !== categoryFilter) {
        return false;
      }

      if (!q) return true;
      const ownerName = doc.memberId
        ? memberById.get(doc.memberId)?.name || ""
        : "shared family";
      const haystack = [
        doc.title,
        doc.docType,
        doc.documentNumber,
        doc.holderName,
        doc.issuer,
        doc.notes,
        ownerName,
        ...doc.tags,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [memberScopedDocs, categoryFilter, searchQuery, memberById]);

  const defaultMemberForAdd = useMemo<string | null>(() => {
    if (selectedMember === "shared") return null;
    if (selectedMember !== "all" && memberById.has(selectedMember)) {
      const m = memberById.get(selectedMember)!;
      if (!m.hasPin || unlockedMemberIds.includes(m.id)) {
        return m.id;
      }
    }
    const primaryUnlocked = members.find(
      (m) => m.isPrimary && (!m.hasPin || unlockedMemberIds.includes(m.id))
    );
    return primaryUnlocked?.id ?? null;
  }, [selectedMember, memberById, members, unlockedMemberIds]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setIsLocked(false);
    setSelectedMember("all");
    setUnlockedMemberIds([]);
    setLockedMemberCounts({});
    setDocuments([]);
    setTrashDocs([]);
    setPacks([]);
    setViewingDoc(null);
    setFormOpen(false);
    setActiveTab("vault");
    toast.success("Signed out safely");
  }

  async function handleLockMemberProfile(member: FamilyMemberDTO) {
    try {
      const res = await fetch(`/api/family/members/${member.id}/lock`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not lock profile");
        return;
      }
      setUnlockedMemberIds(data.unlockedMemberIds || []);
      if (selectedMember === member.id) {
        setSelectedMember("all");
      }
      if (viewingDoc?.memberId === member.id) {
        setViewingDoc(null);
      }
      toast.info(`Locked ${member.name}'s profile`);
      await loadVaultData();
    } catch {
      toast.error("Network error");
    }
  }

  function openAddModal(presetName?: string) {
    setEditingDoc(null);
    setInitialPresetName(presetName);
    setFormOpen(true);
  }

  function openEditModal(doc: DocumentDTO) {
    setViewingDoc(null);
    setEditingDoc(doc);
    setInitialPresetName(undefined);
    setFormOpen(true);
  }

  function handleDocumentSaved(savedDoc: DocumentDTO, updatedCustomTypes?: string[]) {
    setDocuments((prev) => {
      const exists = prev.some((d) => d.id === savedDoc.id);
      const next = exists
        ? prev.map((d) => (d.id === savedDoc.id ? savedDoc : d))
        : [savedDoc, ...prev];
      return next.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
    });
    if (viewingDoc?.id === savedDoc.id) {
      setViewingDoc(savedDoc);
    }
    if (updatedCustomTypes) {
      setUser((prev) => (prev ? { ...prev, customTypes: updatedCustomTypes } : prev));
    }
  }

  async function handleTogglePin(doc: DocumentDTO) {
    const nextPinned = !doc.isPinned;
    setDocuments((prev) =>
      prev
        .map((d) => (d.id === doc.id ? { ...d, isPinned: nextPinned } : d))
        .sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        })
    );
    if (viewingDoc?.id === doc.id) {
      setViewingDoc((prev) => (prev ? { ...prev, isPinned: nextPinned } : prev));
    }

    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned: nextPinned }),
      });
      if (!res.ok) throw new Error();
      toast.success(nextPinned ? `Pinned "${doc.title}"` : `Unpinned "${doc.title}"`);
    } catch {
      toast.error("Could not update pin state");
      loadVaultData();
    }
  }

  async function handleRestoreDoc(doc: DocumentDTO) {
    try {
      const res = await fetch(`/api/documents/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not restore document");
        return;
      }
      setTrashDocs((prev) => prev.filter((d) => d.id !== doc.id));
      handleDocumentSaved(data.document);
      toast.success(`Restored "${doc.title}"`);
    } catch {
      toast.error("Network error while restoring");
    }
  }

  async function handleMoveToTrash(doc: DocumentDTO) {
    setViewingDoc(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not move to Trash");
        return;
      }
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      if (data.document) {
        setTrashDocs((prev) => [data.document, ...prev]);
      }
      toast(`Moved "${doc.title}" to Trash`, {
        action: {
          label: "Undo",
          onClick: () => handleRestoreDoc(data.document || doc),
        },
      });
    } catch {
      toast.error("Network error");
    }
  }

  async function handleDeletePermanent(doc: DocumentDTO) {
    try {
      const res = await fetch(`/api/documents/${doc.id}?permanent=1`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Could not delete permanently");
        return;
      }
      setTrashDocs((prev) => prev.filter((d) => d.id !== doc.id));
      toast.success(`Permanently deleted "${doc.title}"`);
      fetch("/api/packs")
        .then((r) => r.json())
        .then((p) => p.packs && setPacks(p.packs))
        .catch(() => {});
    } catch {
      toast.error("Network error");
    }
  }

  async function handleEmptyTrash() {
    setConfirmEmptyTrash(false);
    const toastId = toast.loading("Emptying Recycle Bin...");
    try {
      const res = await fetch("/api/documents/trash", { method: "DELETE" });
      if (!res.ok) throw new Error();
      setTrashDocs([]);
      toast.success("Recycle Bin emptied", { id: toastId });
    } catch {
      toast.error("Could not empty Recycle Bin", { id: toastId });
    }
  }

  async function handleQuickCopy(doc: DocumentDTO) {
    if (!doc.documentNumber) return;
    try {
      await navigator.clipboard.writeText(doc.documentNumber);
      setCopiedQuickId(doc.id);
      toast.success(`Copied ${doc.title} number`);
      setTimeout(() => setCopiedQuickId(null), 1600);
    } catch {
      toast.error("Could not copy number");
    }
  }

  if (booting) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[var(--accent)] text-white flex items-center justify-center animate-pulse">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Opening your family vault...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(loggedInUser) => {
          setUser(loggedInUser);
          setUnlockedMemberIds([]);
          setSelectedMember("all");
          setPrivacyBlur(Boolean(loggedInUser.privacyBlurDefault));
          loadVaultData();
        }}
      />
    );
  }

  const totalLockedCount = Object.values(lockedMemberCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg)] text-[var(--text)]">
      {/* Vault-wide PIN Lock Screen */}
      {isLocked && user.hasPin && (
        <PinLockOverlay
          userName={user.name}
          onUnlocked={() => setIsLocked(false)}
          onLogout={handleLogout}
        />
      )}

      {/* Sticky Top App Header */}
      <header className="sticky top-0 z-30 pt-safe bg-[var(--bg)]/88 backdrop-blur-xl border-b border-[var(--border)]">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Brand & Family Vault Greeting */}
          <button
            type="button"
            onClick={() => setActiveTab("vault")}
            className="pressable flex items-center gap-2.5 text-left min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-[var(--accent)] text-white flex items-center justify-center shrink-0 shadow-2xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-[15px] leading-tight truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                {documents.length + totalLockedCount} doc
                {documents.length + totalLockedCount === 1 ? "" : "s"} ·{" "}
                {members.length} member{members.length === 1 ? "" : "s"}
              </p>
            </div>
          </button>

          {/* Desktop Center Navigation */}
          <nav className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)]">
            {(
              [
                { id: "vault", label: "Vault", icon: FolderOpen },
                { id: "packs", label: "Share Packs", icon: FolderKanban },
                {
                  id: "trash",
                  label: trashDocs.length > 0 ? `Trash (${trashDocs.length})` : "Trash",
                  icon: Trash2,
                },
                { id: "settings", label: "Settings", icon: Settings },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "pressable inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold",
                    active
                      ? "bg-[var(--surface)] text-[var(--text)] shadow-2xs"
                      : "text-[var(--text-muted)]"
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setPrivacyBlur((v) => {
                  const next = !v;
                  toast.info(
                    next
                      ? "Privacy Blur ON — IDs masked"
                      : "Privacy Blur OFF — previews visible"
                  );
                  return next;
                });
              }}
              aria-label={privacyBlur ? "Turn off privacy blur" : "Turn on privacy blur"}
              title={privacyBlur ? "Privacy Blur ON" : "Privacy Blur OFF"}
              className={cn(
                "pressable h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5",
                privacyBlur
                  ? "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]"
              )}
            >
              {privacyBlur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {privacyBlur ? "Private" : "Visible"}
              </span>
            </button>

            {user.hasPin && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label="Lock vault"
                title="Lock Vault with PIN"
                className="pressable w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] flex items-center justify-center text-[var(--text-muted)]"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => openAddModal()}
              className="pressable hidden md:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold shadow-2xs"
            >
              <Plus className="w-4 h-4" />
              Add Document
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 pt-5 pb-nav-safe md:pb-12">
        {activeTab === "vault" && (
          <div className="space-y-5">
            {/* Family Member Switcher Strip */}
            <FamilyMemberStrip
              members={members}
              selectedMember={selectedMember}
              unlockedMemberIds={unlockedMemberIds}
              lockedMemberCounts={lockedMemberCounts}
              onSelectMember={(next) => {
                setSelectedMember(next);
                setCategoryFilter("all");
              }}
              onRequestUnlock={(member) => setUnlockTargetMember(member)}
              onOpenManager={() => setFamilyManagerOpen(true)}
            />

            {/* Active PIN-Unlocked Member Re-Lock Strip */}
            {activeMemberObj && activeMemberObj.hasPin && (
              <div className="rounded-2xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-4 py-2.5 flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-[var(--text)]">
                  Viewing <strong>{activeMemberObj.name}&apos;s</strong> PIN-protected profile
                </p>
                <button
                  type="button"
                  onClick={() => handleLockMemberProfile(activeMemberObj)}
                  className="pressable shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)]"
                >
                  <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Lock Profile
                </button>
              </div>
            )}

            {/* Locked Profiles Notice in All Family view */}
            {selectedMember === "all" && lockedMembersWithDocs.length > 0 && (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  PIN-protected profiles hidden in All view:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {lockedMembersWithDocs.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setUnlockTargetMember(m)}
                      className="pressable inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text)]"
                    >
                      <Lock className="w-3 h-3 text-[var(--accent)]" />
                      Unlock {m.name} ({lockedMemberCounts[m.id]})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Expiry Reminder Banner */}
            {expiringDocs.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setCategoryFilter((prev) =>
                    prev === "expiring" ? "all" : "expiring"
                  )
                }
                className={cn(
                  "pressable w-full flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left",
                  categoryFilter === "expiring"
                    ? "bg-amber-500/15 border-amber-500/40"
                    : "bg-amber-500/10 border-amber-500/25"
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">
                    {expiringDocs.length} document
                    {expiringDocs.length === 1 ? "" : "s"} expired or expiring soon (
                    {expiringDocs
                      .slice(0, 2)
                      .map((d) => {
                        const who = d.memberId
                          ? memberById.get(d.memberId)?.name
                          : "Shared";
                        return who && selectedMember === "all"
                          ? `${who}'s ${d.title}`
                          : d.title;
                      })
                      .join(", ")}
                    {expiringDocs.length > 2 ? "..." : ""})
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {categoryFilter === "expiring" ? "Show all" : "Review"}
                </span>
              </button>
            )}

            {/* Pinned Quick Access Strip */}
            {pinnedDocs.length > 0 && !searchQuery && categoryFilter === "all" && (
              <section className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                  <Pin className="w-3.5 h-3.5 text-[var(--accent)]" />
                  Pinned Quick Access
                </h2>
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
                  {pinnedDocs.map((doc) => {
                    const owner = doc.memberId ? memberById.get(doc.memberId) : null;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => setViewingDoc(doc)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setViewingDoc(doc);
                          }
                        }}
                        className="pressable snap-start shrink-0 w-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[var(--accent)] truncate">
                            {selectedMember === "all"
                              ? `${owner ? owner.name : "Shared"} · ${doc.docType}`
                              : doc.docType}
                          </p>
                          <p className="font-bold text-sm truncate mt-0.5">{doc.title}</p>
                        </div>
                        {doc.documentNumber ? (
                          <div className="flex items-center justify-between gap-1.5 rounded-lg bg-[var(--surface-subtle)] px-2 py-1">
                            <span className="font-mono-id text-[11px] truncate">
                              {privacyBlur
                                ? maskDocumentNumber(doc.documentNumber)
                                : doc.documentNumber}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleQuickCopy(doc);
                              }}
                              aria-label={`Copy ${doc.title} number`}
                              className="pressable p-1 rounded-md text-[var(--accent)]"
                            >
                              {copiedQuickId === doc.id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {doc.files.length} file{doc.files.length === 1 ? "" : "s"} · Tap to view
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Search & Category Filter Chips */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    activeMemberObj
                      ? `Search ${activeMemberObj.name}'s documents...`
                      : selectedMember === "shared"
                        ? "Search shared household documents..."
                        : "Search by member, PAN, Aadhaar, 12th marksheet, tags..."
                  }
                  className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] pl-10 pr-10 py-3 outline-none focus:border-[var(--accent)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="pressable absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-[var(--text-muted)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={cn(
                    "pressable shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold border",
                    categoryFilter === "all"
                      ? "bg-[var(--text)] text-[var(--bg)] border-[var(--text)]"
                      : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)]"
                  )}
                >
                  All ({memberScopedDocs.length})
                </button>
                {CATEGORIES.map((cat) => {
                  const count = memberScopedDocs.filter((d) => d.category === cat.id).length;
                  const active = categoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={cn(
                        "pressable shrink-0 px-3.5 py-2 rounded-full text-xs font-semibold border",
                        active
                          ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                          : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)]"
                      )}
                    >
                      {cat.label}
                      {count > 0 ? ` (${count})` : ""}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Documents Grid or Empty State */}
            {loadingVault && documents.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-56 rounded-2xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredDocs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredDocs.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    doc={doc}
                    ownerMember={doc.memberId ? memberById.get(doc.memberId) || null : null}
                    showOwnerBadge={selectedMember === "all"}
                    privacyBlur={privacyBlur}
                    onOpen={(d) => setViewingDoc(d)}
                    onEdit={openEditModal}
                    onTogglePin={handleTogglePin}
                  />
                ))}
              </div>
            ) : memberScopedDocs.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-5">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
                  <FolderOpen className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-lg">
                    {activeMemberObj
                      ? `No documents yet for ${activeMemberObj.name}`
                      : selectedMember === "shared"
                        ? "No shared household documents yet"
                        : "Your family vault is ready"}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
                    {selectedMember === "shared"
                      ? "Store joint household docs here—Family Health Insurance, Ration Card, Rent/Property Agreements, or Vehicle RC."
                      : "Save IDs and marksheets with Front & Back photos or PDFs, editable titles, and 1-tap copy."}
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {(selectedMember === "shared"
                    ? [
                        "Health Insurance",
                        "Rent / Property Agreement",
                        "Vehicle RC",
                        "Other Document",
                      ]
                    : [
                        "Aadhaar Card",
                        "PAN Card",
                        "Driving License",
                        "10th Marksheet",
                        "12th Marksheet",
                        "B.Tech / Degree Marksheet",
                      ]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => openAddModal(preset)}
                      className="pressable px-3.5 py-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-xs font-semibold text-[var(--text)] inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
                <p className="font-semibold text-sm">No matching documents found</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Try another search term or clear your category filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("all");
                  }}
                  className="pressable px-4 py-2 rounded-xl bg-[var(--surface-subtle)] text-xs font-semibold"
                >
                  Reset filters
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "packs" && (
          <SharePacksView
            packs={packs}
            documents={documents}
            members={members}
            onPacksChanged={loadVaultData}
          />
        )}

        {activeTab === "trash" && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Recycle Bin</h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Deleted documents stay recoverable for 30 days before permanent removal
                </p>
              </div>
              {trashDocs.length > 0 && !confirmEmptyTrash && (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyTrash(true)}
                  className="pressable px-3.5 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold shrink-0"
                >
                  Empty Trash
                </button>
              )}
            </div>

            {confirmEmptyTrash && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Permanently delete all {trashDocs.length} unlocked items from storage?
                </p>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(false)}
                    className="pressable px-3 py-1.5 rounded-lg bg-[var(--surface)] text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleEmptyTrash}
                    className="pressable px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                  >
                    Yes, Delete All
                  </button>
                </div>
              </div>
            )}

            {trashDocs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {trashDocs.map((doc) => (
                  <DocumentCard
                    key={doc.id}
                    doc={doc}
                    ownerMember={doc.memberId ? memberById.get(doc.memberId) || null : null}
                    showOwnerBadge
                    privacyBlur={privacyBlur}
                    isTrash
                    onOpen={() => {}}
                    onRestore={handleRestoreDoc}
                    onDeletePermanent={handleDeletePermanent}
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-2">
                <Trash2 className="w-8 h-8 mx-auto text-[var(--text-muted)] opacity-60" />
                <p className="font-semibold text-sm">Recycle Bin is empty</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Anything deleted from the family vault lands here safely for 30 days.
                </p>
              </div>
            )}
          </div>
        )}

        {activeTab === "settings" && (
          <SettingsView
            user={user}
            onUserUpdated={(nextUser) => {
              setUser(nextUser);
              setPrivacyBlur(nextUser.privacyBlurDefault);
            }}
            onOpenFamilyManager={() => setFamilyManagerOpen(true)}
            onLogout={handleLogout}
          />
        )}
      </main>

      {/* Mobile Native Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 pb-safe bg-[var(--surface)]/92 backdrop-blur-xl border-t border-[var(--border)]">
        <div className="grid grid-cols-5 items-center h-16 px-2">
          <button
            type="button"
            onClick={() => setActiveTab("vault")}
            className={cn(
              "pressable flex flex-col items-center justify-center gap-0.5 py-1",
              activeTab === "vault" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            )}
          >
            <FolderOpen className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Vault</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("packs")}
            className={cn(
              "pressable flex flex-col items-center justify-center gap-0.5 py-1",
              activeTab === "packs" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            )}
          >
            <FolderKanban className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Packs</span>
          </button>

          {/* Center Floating Add Button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => openAddModal()}
              aria-label="Add Document"
              className="pressable -mt-5 w-13 h-13 rounded-2xl bg-[var(--accent)] text-white shadow-md flex items-center justify-center"
            >
              <Plus className="w-6 h-6" strokeWidth={2.5} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("trash")}
            className={cn(
              "pressable relative flex flex-col items-center justify-center gap-0.5 py-1",
              activeTab === "trash" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            )}
          >
            <Trash2 className="w-5 h-5" />
            {trashDocs.length > 0 && (
              <span className="absolute top-0.5 right-3 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                {trashDocs.length}
              </span>
            )}
            <span className="text-[10px] font-semibold">Trash</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={cn(
              "pressable flex flex-col items-center justify-center gap-0.5 py-1",
              activeTab === "settings" ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
            )}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[10px] font-semibold">Settings</span>
          </button>
        </div>
      </nav>

      {/* Sheets & Modals */}
      <DocumentFormSheet
        open={formOpen}
        editingDoc={editingDoc}
        members={members}
        unlockedMemberIds={unlockedMemberIds}
        defaultMemberId={defaultMemberForAdd}
        customTypes={user.customTypes}
        initialPresetName={initialPresetName}
        onClose={() => setFormOpen(false)}
        onSaved={handleDocumentSaved}
      />

      <DocumentDetailSheet
        doc={viewingDoc}
        ownerMember={
          viewingDoc?.memberId ? memberById.get(viewingDoc.memberId) || null : null
        }
        privacyBlur={privacyBlur}
        onClose={() => setViewingDoc(null)}
        onEdit={openEditModal}
        onTogglePin={handleTogglePin}
        onMoveToTrash={handleMoveToTrash}
        onOpenWatermarkShare={(doc, fileIndex) =>
          setWatermarkTarget({ doc, fileIndex })
        }
      />

      <WatermarkShareModal
        doc={watermarkTarget?.doc || null}
        activeFileIndex={watermarkTarget?.fileIndex || 0}
        onClose={() => setWatermarkTarget(null)}
      />

      <MemberPinModal
        member={unlockTargetMember}
        onClose={() => setUnlockTargetMember(null)}
        onUnlocked={async (member, nextUnlockedIds) => {
          setUnlockedMemberIds(nextUnlockedIds);
          setUnlockTargetMember(null);
          setSelectedMember(member.id);
          await loadVaultData();
        }}
      />

      <FamilyManagerModal
        open={familyManagerOpen}
        members={members}
        onClose={() => setFamilyManagerOpen(false)}
        onMembersUpdated={async (nextMembers, nextUnlocked) => {
          setUser((prev) => (prev ? { ...prev, members: nextMembers } : prev));
          if (nextUnlocked !== undefined) {
            setUnlockedMemberIds(nextUnlocked);
          }
          if (
            selectedMember !== "all" &&
            selectedMember !== "shared" &&
            !nextMembers.some((m) => m.id === selectedMember)
          ) {
            setSelectedMember("all");
          }
          await loadVaultData();
        }}
      />
    </div>
  );
}
