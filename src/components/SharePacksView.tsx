"use client";

import { useState } from "react";
import {
  Briefcase,
  Check,
  FileDown,
  FolderKanban,
  Pencil,
  Plus,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PACK_COLORS, cn } from "@/lib/constants";
import { exportSharePackAsPdf, shareOrDownloadBlob } from "@/lib/exportEngine";
import type { DocumentDTO, FamilyMemberDTO, SharePackDTO } from "@/lib/types";

interface SharePacksViewProps {
  packs: SharePackDTO[];
  documents: DocumentDTO[];
  members: FamilyMemberDTO[];
  onPacksChanged: () => void;
}

const STARTER_PACKS = [
  {
    name: "Job Joining Pack",
    description: "10th, 12th, B.Tech/Degree marksheets + PAN + Aadhaar",
    color: "indigo",
    matchKeywords: ["10th", "12th", "b.tech", "degree", "pan", "aadhaar"],
  },
  {
    name: "Bank & KYC Pack",
    description: "Aadhaar, PAN & Passbook ready for verification",
    color: "emerald",
    matchKeywords: ["aadhaar", "pan", "bank", "cheque"],
  },
  {
    name: "Travel Essentials",
    description: "Passport, Driving License, Aadhaar & Health Insurance",
    color: "amber",
    matchKeywords: ["passport", "driving", "aadhaar", "insurance"],
  },
];

export function SharePacksView({
  packs,
  documents,
  members,
  onPacksChanged,
}: SharePacksViewProps) {
  const memberNameById = (memberId: string | null) =>
    memberId
      ? members.find((m) => m.id === memberId)?.name || "Member"
      : "Shared Family";
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<SharePackDTO | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("emerald");
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [exportingPackId, setExportingPackId] = useState<string | null>(null);
  const [watermarkForExport, setWatermarkForExport] = useState("");

  function openNewPack(template?: (typeof STARTER_PACKS)[number]) {
    setEditingPack(null);
    if (template) {
      setName(template.name);
      setDescription(template.description);
      setColor(template.color);
      const matched = documents
        .filter((d) => {
          const hay = `${d.title} ${d.docType}`.toLowerCase();
          return template.matchKeywords.some((k) => hay.includes(k));
        })
        .map((d) => d.id);
      setSelectedDocIds(matched);
    } else {
      setName("");
      setDescription("");
      setColor("emerald");
      setSelectedDocIds([]);
    }
    setEditorOpen(true);
  }

  function openEditPack(pack: SharePackDTO) {
    setEditingPack(pack);
    setName(pack.name);
    setDescription(pack.description);
    setColor(pack.color || "emerald");
    setSelectedDocIds(pack.documentIds);
    setEditorOpen(true);
  }

  function toggleDoc(docId: string) {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  }

  async function handleSavePack(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Please name your pack");
      return;
    }
    setSaving(true);
    try {
      const endpoint = editingPack ? `/api/packs/${editingPack.id}` : "/api/packs";
      const method = editingPack ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          color,
          documentIds: selectedDocIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save pack");
        return;
      }
      toast.success(editingPack ? "Pack updated" : `Created "${data.pack.name}"`);
      setEditorOpen(false);
      onPacksChanged();
    } catch {
      toast.error("Network error while saving pack");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeletePack(pack: SharePackDTO) {
    try {
      const res = await fetch(`/api/packs/${pack.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Could not delete pack");
        return;
      }
      toast.success(`Removed "${pack.name}" pack`);
      onPacksChanged();
    } catch {
      toast.error("Network error");
    }
  }

  async function handleExportPack(pack: SharePackDTO, withWatermark: boolean) {
    const packDocs = pack.documentIds
      .map((id) => documents.find((d) => d.id === id))
      .filter((d): d is DocumentDTO => Boolean(d));

    if (packDocs.length === 0) {
      toast.error("Add at least one document to this pack first.");
      return;
    }

    setExportingPackId(pack.id);
    const toastId = toast.loading(`Combining ${packDocs.length} documents into one PDF...`);
    try {
      const { blob, filename } = await exportSharePackAsPdf(pack.name, packDocs, {
        watermarkPurpose: withWatermark
          ? watermarkForExport.trim() || `For ${pack.name} verification only`
          : undefined,
      });
      const result = await shareOrDownloadBlob(blob, filename, `${pack.name} Bundle`);
      toast.success(
        result === "shared"
          ? `Ready to share "${pack.name}" PDF`
          : `Downloaded "${pack.name}" bundle PDF`,
        { id: toastId }
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not export pack bundle",
        { id: toastId }
      );
    } finally {
      setExportingPackId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Share Packs</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Bundle multiple documents into one clean PDF for jobs, travel, or KYC
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewPack()}
          className="pressable inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold shrink-0"
        >
          <Plus className="w-4 h-4" />
          New Pack
        </button>
      </div>

      {/* Optional Watermark Bar for Bundle Exports */}
      {packs.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent)] shrink-0">
            <Shield className="w-4 h-4" />
            <span>Optional Bundle Watermark:</span>
          </div>
          <input
            type="text"
            value={watermarkForExport}
            onChange={(e) => setWatermarkForExport(e.target.value)}
            placeholder="e.g. For HR Onboarding only (used when clicking Watermarked PDF)"
            className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
          />
        </div>
      )}

      {/* Existing Packs Grid */}
      {packs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {packs.map((pack) => {
            const swatch =
              PACK_COLORS.find((c) => c.id === pack.color)?.swatch || "#1E6B5C";
            const resolvedDocs = pack.documentIds
              .map((id) => documents.find((d) => d.id === id))
              .filter((d): d is DocumentDTO => Boolean(d));
            const isExporting = exportingPackId === pack.id;

            return (
              <div
                key={pack.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: swatch }}
                      >
                        <Briefcase className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-bold text-base truncate">{pack.name}</h3>
                        <p className="text-xs text-[var(--text-muted)] truncate">
                          {pack.description || `${resolvedDocs.length} documents bundled`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditPack(pack)}
                        aria-label={`Edit ${pack.name}`}
                        className="pressable p-2 rounded-lg text-[var(--text-muted)]"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePack(pack)}
                        aria-label={`Delete ${pack.name}`}
                        className="pressable p-2 rounded-lg text-rose-600 dark:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Included Docs Chips */}
                  {resolvedDocs.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {resolvedDocs.map((d) => (
                        <span
                          key={d.id}
                          className="px-2.5 py-1 rounded-lg bg-[var(--surface-subtle)] text-xs font-medium"
                        >
                          {d.title}{" "}
                          <span className="text-[10px] text-[var(--text-muted)]">
                            · {memberNameById(d.memberId)}
                          </span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)] italic">
                      No documents selected yet — tap Edit to add documents.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border)]">
                  <button
                    type="button"
                    disabled={isExporting || resolvedDocs.length === 0}
                    onClick={() => handleExportPack(pack, false)}
                    className="pressable py-2.5 px-3 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Export PDF
                  </button>
                  <button
                    type="button"
                    disabled={isExporting || resolvedDocs.length === 0}
                    onClick={() => handleExportPack(pack, true)}
                    className="pressable py-2.5 px-3 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Watermarked PDF
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-7 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <FolderKanban className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-base">Create your first Share Pack</h3>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto mt-1">
              Group frequently requested documents together so you can export one clean PDF bundle whenever an office, college, or HR asks.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left pt-2">
            {STARTER_PACKS.map((tpl) => (
              <button
                key={tpl.name}
                type="button"
                onClick={() => openNewPack(tpl)}
                className="pressable rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 space-y-1"
              >
                <p className="text-xs font-bold text-[var(--accent)]">+ {tpl.name}</p>
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  {tpl.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Pack Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px] animate-backdrop-enter"
          onClick={() => setEditorOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl animate-sheet-enter md:animate-modal-enter"
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)]">
              <h3 className="font-bold text-base">
                {editingPack ? "Edit Share Pack" : "New Share Pack"}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="pressable w-8 h-8 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePack} className="flex-1 sheet-scroll p-5 space-y-4 pb-safe">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pack Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Job Joining Pack"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Marksheets + Govt IDs for HR"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Color Accent
                </span>
                <div className="flex items-center gap-2.5">
                  {PACK_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      aria-label={c.label}
                      className={cn(
                        "pressable w-8 h-8 rounded-full flex items-center justify-center text-white",
                        color === c.id && "ring-2 ring-offset-2 ring-[var(--text)] ring-offset-[var(--surface)]"
                      )}
                      style={{ backgroundColor: c.swatch }}
                    >
                      {color === c.id && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Select Documents ({selectedDocIds.length})
                </span>
                {documents.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Upload documents to your vault first, then add them to packs.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto sheet-scroll pr-1">
                    {documents.map((doc) => {
                      const checked = selectedDocIds.includes(doc.id);
                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => toggleDoc(doc.id)}
                          className={cn(
                            "pressable w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left",
                            checked
                              ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                              : "border-[var(--border)] bg-[var(--bg)]"
                          )}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{doc.title}</p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {memberNameById(doc.memberId)} · {doc.docType} ·{" "}
                              {doc.files.length} file
                              {doc.files.length === 1 ? "" : "s"}
                            </p>
                          </div>
                          <div
                            className={cn(
                              "w-5 h-5 rounded-md border flex items-center justify-center shrink-0",
                              checked
                                ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                                : "border-[var(--border)]"
                            )}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="pressable w-full py-3 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? "Saving..." : editingPack ? "Save Pack" : "Create Pack"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
