"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
  FileText,
  Home,
  Lock,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  cleanupUnsavedCloudinaryFile,
  uploadFileToCloudinary,
  type UploadedFileDraft,
} from "@/lib/clientUpload";
import {
  CATEGORIES,
  DOCUMENT_TYPE_PRESETS,
  cn,
  formatBytes,
  getAvatarColorMeta,
  getInitials,
  getPresetByDocType,
} from "@/lib/constants";
import type { CategoryId, DocumentDTO, FamilyMemberDTO } from "@/lib/types";

interface DocumentFormSheetProps {
  open: boolean;
  editingDoc: DocumentDTO | null;
  members: FamilyMemberDTO[];
  unlockedMemberIds: string[];
  defaultMemberId: string | null;
  customTypes: string[];
  initialPresetName?: string;
  onClose: () => void;
  onSaved: (doc: DocumentDTO, updatedCustomTypes?: string[]) => void;
}

interface UploadingJob {
  tempId: string;
  name: string;
  progress: number;
}

const CUSTOM_SENTINEL = "__CUSTOM__";

export function DocumentFormSheet({
  open,
  editingDoc,
  members,
  unlockedMemberIds,
  defaultMemberId,
  customTypes,
  initialPresetName,
  onClose,
  onSaved,
}: DocumentFormSheetProps) {
  const [memberId, setMemberId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategoryId>("identity");
  const [selectedTypeOption, setSelectedTypeOption] = useState("Aadhaar Card");
  const [customDocType, setCustomDocType] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [issuer, setIssuer] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [notes, setNotes] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [files, setFiles] = useState<UploadedFileDraft[]>([]);
  const [uploadingJobs, setUploadingJobs] = useState<UploadingJob[]>([]);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [saving, setSaving] = useState(false);

  const newlyUploadedRef = useRef<UploadedFileDraft[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const allKnownTypeNames = useMemo(() => {
    const presetNames = DOCUMENT_TYPE_PRESETS.map((p) => p.name);
    const extras = customTypes.filter(
      (ct) => !presetNames.some((pn) => pn.toLowerCase() === ct.toLowerCase())
    );
    return { presetNames, extras };
  }, [customTypes]);

  // Initialize form whenever opened or editingDoc changes
  useEffect(() => {
    if (!open) return;
    newlyUploadedRef.current = [];
    setUploadingJobs([]);

    if (editingDoc) {
      setMemberId(editingDoc.memberId ?? null);
      setTitle(editingDoc.title);
      setCategory(editingDoc.category);
      const isKnown =
        allKnownTypeNames.presetNames.some(
          (n) => n.toLowerCase() === editingDoc.docType.toLowerCase()
        ) ||
        allKnownTypeNames.extras.some(
          (n) => n.toLowerCase() === editingDoc.docType.toLowerCase()
        );
      if (isKnown) {
        const matched =
          [...allKnownTypeNames.presetNames, ...allKnownTypeNames.extras].find(
            (n) => n.toLowerCase() === editingDoc.docType.toLowerCase()
          ) || editingDoc.docType;
        setSelectedTypeOption(matched);
        setCustomDocType("");
      } else {
        setSelectedTypeOption(CUSTOM_SENTINEL);
        setCustomDocType(editingDoc.docType);
      }
      setDocumentNumber(editingDoc.documentNumber || "");
      setHolderName(editingDoc.holderName || "");
      setIssuer(editingDoc.issuer || "");
      setIssueDate(editingDoc.issueDate ? editingDoc.issueDate.slice(0, 10) : "");
      setExpiryDate(editingDoc.expiryDate ? editingDoc.expiryDate.slice(0, 10) : "");
      setNotes(editingDoc.notes || "");
      setTagsText((editingDoc.tags || []).join(", "));
      setIsPinned(editingDoc.isPinned);
      setFiles(
        editingDoc.files.map((f, idx) => ({
          ...f,
          order: idx,
        }))
      );
      setShowMoreDetails(
        Boolean(
          editingDoc.holderName ||
            editingDoc.issuer ||
            editingDoc.issueDate ||
            editingDoc.expiryDate ||
            editingDoc.notes ||
            editingDoc.tags.length > 0
        )
      );
    } else {
      const preset = initialPresetName
        ? getPresetByDocType(initialPresetName)
        : DOCUMENT_TYPE_PRESETS[0];
      setMemberId(defaultMemberId);
      setTitle(initialPresetName || "");
      setCategory(preset?.category || "identity");
      setSelectedTypeOption(preset?.name || "Aadhaar Card");
      setCustomDocType("");
      setDocumentNumber("");
      setHolderName("");
      setIssuer("");
      setIssueDate("");
      setExpiryDate("");
      setNotes("");
      setTagsText("");
      setIsPinned(false);
      setFiles([]);
      setShowMoreDetails(Boolean(preset?.hasExpiry));
    }
  }, [open, editingDoc, defaultMemberId, initialPresetName, allKnownTypeNames]);

  if (!open) return null;

  const activeDocType =
    selectedTypeOption === CUSTOM_SENTINEL ? customDocType.trim() : selectedTypeOption;
  const activePreset = getPresetByDocType(activeDocType);

  function handleDocTypeChange(nextVal: string) {
    const prevType = activeDocType;
    setSelectedTypeOption(nextVal);
    if (nextVal !== CUSTOM_SENTINEL) {
      setCustomDocType("");
      const preset = getPresetByDocType(nextVal);
      if (preset) {
        setCategory(preset.category);
        if (!title.trim() || title.trim() === prevType) {
          setTitle(preset.name);
        }
        if (preset.hasExpiry) {
          setShowMoreDetails(true);
        }
      }
    }
  }

  function suggestNextFileLabel(currentCount: number): string {
    const suggested = activePreset?.suggestedLabels || ["Page 1", "Page 2"];
    if (currentCount < suggested.length) {
      return suggested[currentCount];
    }
    return `Page ${currentCount + 1}`;
  }

  async function handlePickedFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList);

    let runningCount = files.length;
    for (const file of picked) {
      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const label = suggestNextFileLabel(runningCount);
      const order = runningCount;
      runningCount += 1;

      setUploadingJobs((prev) => [...prev, { tempId, name: file.name, progress: 5 }]);

      try {
        const uploaded = await uploadFileToCloudinary(
          file,
          label,
          order,
          (pct) => {
            setUploadingJobs((prev) =>
              prev.map((j) => (j.tempId === tempId ? { ...j, progress: pct } : j))
            );
          },
          memberId
        );
        newlyUploadedRef.current.push(uploaded);
        setFiles((prev) => [...prev, uploaded]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Failed to upload ${file.name}`);
      } finally {
        setUploadingJobs((prev) => prev.filter((j) => j.tempId !== tempId));
      }
    }
  }

  async function handleRemoveFile(index: number) {
    const target = files[index];
    setFiles((prev) => prev.filter((_, idx) => idx !== index));

    // If this file was uploaded during this unsaved session, clean it up in Cloudinary right away
    const wasNew = newlyUploadedRef.current.some(
      (f) => f.publicId === target.publicId
    );
    if (wasNew) {
      newlyUploadedRef.current = newlyUploadedRef.current.filter(
        (f) => f.publicId !== target.publicId
      );
      await cleanupUnsavedCloudinaryFile({
        publicId: target.publicId,
        resourceType: target.resourceType,
        deliveryType: target.deliveryType,
      });
    }
  }

  function handleMoveFile(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= files.length) return;
    setFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy.map((f, i) => ({ ...f, order: i }));
    });
  }

  function handleCancel() {
    // Cleanup any unsaved Cloudinary uploads from this session
    if (newlyUploadedRef.current.length > 0) {
      for (const f of newlyUploadedRef.current) {
        cleanupUnsavedCloudinaryFile({
          publicId: f.publicId,
          resourceType: f.resourceType,
          deliveryType: f.deliveryType,
        });
      }
      newlyUploadedRef.current = [];
    }
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a title for this document.");
      return;
    }
    if (!activeDocType) {
      toast.error("Please choose or enter a document type.");
      return;
    }
    if (files.length === 0) {
      toast.error("Please upload at least one image or PDF.");
      return;
    }
    if (uploadingJobs.length > 0) {
      toast.info("Wait a moment for uploads to finish.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        memberId,
        title: title.trim(),
        category,
        docType: activeDocType,
        documentNumber: documentNumber.trim(),
        holderName: holderName.trim(),
        issuer: issuer.trim(),
        issueDate: issueDate || null,
        expiryDate: expiryDate || null,
        notes: notes.trim(),
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        isPinned,
        files: files.map((f, idx) => ({
          id: f.id,
          publicId: f.publicId,
          resourceType: f.resourceType,
          deliveryType: f.deliveryType,
          format: f.format,
          bytes: f.bytes,
          width: f.width,
          height: f.height,
          label: f.label.trim() || `Page ${idx + 1}`,
          originalName: f.originalName,
          mimeType: f.mimeType,
          order: idx,
        })),
      };

      const endpoint = editingDoc ? `/api/documents/${editingDoc.id}` : "/api/documents";
      const method = editingDoc ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save document");
        return;
      }

      newlyUploadedRef.current = [];
      toast.success(editingDoc ? "Document updated" : `"${data.document.title}" saved to vault`);
      onSaved(data.document, data.customTypes);
      onClose();
    } catch {
      toast.error("Network error while saving document.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={handleCancel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl animate-sheet-enter md:animate-modal-enter"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)] shrink-0">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {editingDoc ? "Edit Document" : "Add Document"}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Stored privately in your encrypted Cloudinary vault
            </p>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close"
            className="pressable w-9 h-9 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Form Content */}
        <form onSubmit={handleSubmit} className="flex-1 sheet-scroll px-5 py-4 space-y-5">
          {/* Family Member Assignment */}
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Whose document is this?
            </span>
            <div className="flex flex-wrap gap-1.5">
              {members.map((m) => {
                const isLocked = m.hasPin && !unlockedMemberIds.includes(m.id);
                const selected = memberId === m.id;
                const color = getAvatarColorMeta(m.avatarColor);
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isLocked}
                    onClick={() => setMemberId(m.id)}
                    title={isLocked ? `Unlock ${m.name}'s PIN first to add documents` : m.relation}
                    className={cn(
                      "pressable inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1.5 rounded-full text-xs font-semibold border disabled:opacity-45",
                      selected
                        ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                        : "bg-[var(--surface-subtle)] text-[var(--text)] border-transparent"
                    )}
                  >
                    <span
                      className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
                      style={{ backgroundColor: color.bg }}
                    >
                      {getInitials(m.name)}
                    </span>
                    <span>{m.name}</span>
                    {isLocked && <Lock className="w-3 h-3" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setMemberId(null)}
                className={cn(
                  "pressable inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border",
                  memberId === null
                    ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                    : "bg-[var(--surface-subtle)] text-[var(--text)] border-transparent"
                )}
              >
                <Home className="w-3.5 h-3.5" />
                <span>Shared Family</span>
              </button>
            </div>
          </div>

          {/* Quick Pick Popular Types (for brand new docs) */}
          {!editingDoc && (
            <div className="space-y-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Quick pick
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Aadhaar Card",
                  "PAN Card",
                  "Driving License",
                  "10th Marksheet",
                  "12th Marksheet",
                  "B.Tech / Degree Marksheet",
                  "Passport",
                ].map((name) => {
                  const active = selectedTypeOption === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleDocTypeChange(name)}
                      className={cn(
                        "pressable px-3 py-1.5 rounded-full text-xs font-medium border",
                        active
                          ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                          : "bg-[var(--surface-subtle)] text-[var(--text)] border-transparent"
                      )}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Document Type + Custom Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="doc-type-select"
                className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
              >
                Document Type
              </label>
              <select
                id="doc-type-select"
                value={selectedTypeOption}
                onChange={(e) => handleDocTypeChange(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
              >
                {CATEGORIES.map((cat) => (
                  <optgroup key={cat.id} label={cat.label}>
                    {DOCUMENT_TYPE_PRESETS.filter((p) => p.category === cat.id).map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {allKnownTypeNames.extras.length > 0 && (
                  <optgroup label="Your Custom Types">
                    {allKnownTypeNames.extras.map((ct) => (
                      <option key={ct} value={ct}>
                        {ct}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value={CUSTOM_SENTINEL}>+ Custom document type...</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="doc-category-select"
                className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
              >
                Category
              </label>
              <select
                id="doc-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 outline-none focus:border-[var(--accent)]"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedTypeOption === CUSTOM_SENTINEL && (
            <div className="space-y-1.5">
              <label
                htmlFor="custom-doc-type"
                className="block text-xs font-semibold text-[var(--accent)] uppercase tracking-wider"
              >
                Custom Document Type Name
              </label>
              <input
                id="custom-doc-type"
                type="text"
                required
                value={customDocType}
                onChange={(e) => {
                  const next = e.target.value;
                  setCustomDocType(next);
                  if (!editingDoc && (!title.trim() || title === customDocType)) {
                    setTitle(next);
                  }
                }}
                placeholder="e.g. Caste Certificate, M.Tech Degree, Gym ID"
                className="w-full rounded-xl border border-[var(--accent)]/50 bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          {/* Editable Title */}
          <div className="space-y-1.5">
            <label
              htmlFor="doc-title"
              className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
            >
              Document Title
            </label>
            <input
              id="doc-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. B.Tech 8th Semester Marksheet"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Document / ID Number */}
          <div className="space-y-1.5">
            <label
              htmlFor="doc-number"
              className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
            >
              {activePreset?.numberLabel || "Document / ID Number"}{" "}
              <span className="font-normal normal-case">(optional — enables 1-tap copy)</span>
            </label>
            <input
              id="doc-number"
              type="text"
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              placeholder={activePreset?.numberPlaceholder || "Enter ID or roll number"}
              autoCapitalize="characters"
              autoCorrect="off"
              className="w-full font-mono-id rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Multi-File / Front & Back Upload Zone */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                Files &amp; Sides (Images or PDFs)
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                Front + Back supported
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                handlePickedFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                handlePickedFiles(e.target.files);
                e.target.value = "";
              }}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="pressable flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] py-3.5 px-3 text-sm font-semibold text-[var(--text)]"
              >
                <Upload className="w-4 h-4 text-[var(--accent)]" />
                <span>Upload File</span>
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="pressable flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--bg)] py-3.5 px-3 text-sm font-semibold text-[var(--text)]"
              >
                <Camera className="w-4 h-4 text-[var(--accent)]" />
                <span>Take Photo</span>
              </button>
            </div>

            {/* Active Upload Progress Bars */}
            {uploadingJobs.map((job) => (
              <div
                key={job.tempId}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium truncate pr-2">Uploading {job.name}...</span>
                  <span className="font-mono-id text-[var(--accent)] font-semibold">
                    {job.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--border)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent)] transition-[width] duration-150 ease-linear"
                    style={{ width: `${job.progress}%` }}
                  />
                </div>
              </div>
            ))}

            {/* Attached Files List */}
            {files.length > 0 && (
              <div className="space-y-2">
                {files.map((file, idx) => {
                  const isPdf =
                    file.resourceType === "raw" ||
                    file.format === "pdf" ||
                    file.mimeType.includes("pdf");
                  const previewSrc =
                    file.localPreviewUrl ||
                    (editingDoc && file.id && !isPdf
                      ? `/api/files/${editingDoc.id}/${file.id}?thumb=1`
                      : null);

                  return (
                    <div
                      key={`${file.publicId}-${idx}`}
                      className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-2.5"
                    >
                      <div className="w-12 h-12 rounded-xl bg-[var(--surface-subtle)] overflow-hidden shrink-0 flex items-center justify-center">
                        {previewSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={previewSrc}
                            alt={file.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FileText className="w-5 h-5 text-[var(--accent)]" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={file.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFiles((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, label: val } : item
                              )
                            );
                          }}
                          aria-label={`Label for side ${idx + 1}`}
                          placeholder="Side label (e.g. Front, Back)"
                          className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-sm font-medium outline-none focus:border-[var(--accent)]"
                        />
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {file.originalName || file.format.toUpperCase()} ·{" "}
                          {formatBytes(file.bytes)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {files.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveFile(idx, -1)}
                              aria-label="Move up"
                              className="pressable p-1.5 rounded-lg text-[var(--text-muted)] disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === files.length - 1}
                              onClick={() => handleMoveFile(idx, 1)}
                              aria-label="Move down"
                              className="pressable p-1.5 rounded-lg text-[var(--text-muted)] disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(idx)}
                          aria-label="Remove file"
                          className="pressable p-1.5 rounded-lg text-rose-600 dark:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pin Toggle */}
          <label className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 cursor-pointer">
            <span className="flex items-center gap-2.5 text-sm font-medium">
              <Pin className="w-4 h-4 text-[var(--accent)]" />
              Pin to Quick Access top bar
            </span>
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="w-5 h-5 accent-[var(--accent)] rounded"
            />
          </label>

          {/* Optional Details Accordion */}
          <div className="rounded-2xl border border-[var(--border)] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMoreDetails((v) => !v)}
              className="pressable w-full flex items-center justify-between px-4 py-3 bg-[var(--surface-subtle)] text-sm font-semibold"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                Expiry date, issuer &amp; notes
              </span>
              <ChevronDown
                className={cn(
                  "w-4 h-4 text-[var(--text-muted)] transition-transform duration-150",
                  showMoreDetails && "rotate-180"
                )}
              />
            </button>

            {showMoreDetails && (
              <div className="p-4 space-y-3.5 bg-[var(--bg)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">
                      Issue Date
                    </label>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => setIssueDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">
                      Expiry Date (for reminders)
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">
                      Name on Document
                    </label>
                    <input
                      type="text"
                      value={holderName}
                      onChange={(e) => setHolderName(e.target.value)}
                      placeholder="Full name as printed"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text-muted)]">
                      Issuing Authority / Board
                    </label>
                    <input
                      type="text"
                      value={issuer}
                      onChange={(e) => setIssuer(e.target.value)}
                      placeholder="e.g. UIDAI, CBSE, RTO"
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-muted)]">
                    Tags (comma separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="e.g. kyc, college, original"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-muted)]">
                    Private Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Where the physical original is kept, password hint, etc."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 outline-none focus:border-[var(--accent)] resize-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Sticky Action Footer inside form */}
          <div className="pt-2 pb-safe flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCancel}
              className="pressable px-4 py-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingJobs.length > 0}
              className="pressable flex-1 py-3 px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>
                {saving
                  ? "Saving..."
                  : editingDoc
                    ? "Save Changes"
                    : "Save to Vault"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
