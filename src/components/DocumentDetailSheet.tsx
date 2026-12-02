"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Home,
  Pencil,
  Pin,
  Shield,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORY_MAP,
  cn,
  formatBytes,
  formatShortDate,
  getAvatarColorMeta,
  getExpiryStatus,
  getInitials,
  maskDocumentNumber,
} from "@/lib/constants";
import {
  exportDocumentAsPrintablePdf,
  shareOrDownloadBlob,
} from "@/lib/exportEngine";
import type { DocumentDTO, FamilyMemberDTO } from "@/lib/types";

interface DocumentDetailSheetProps {
  doc: DocumentDTO | null;
  ownerMember?: FamilyMemberDTO | null;
  privacyBlur: boolean;
  onClose: () => void;
  onEdit: (doc: DocumentDTO) => void;
  onTogglePin: (doc: DocumentDTO) => void;
  onMoveToTrash: (doc: DocumentDTO) => void;
  onOpenWatermarkShare: (doc: DocumentDTO, activeFileIndex: number) => void;
}

export function DocumentDetailSheet({
  doc,
  ownerMember,
  privacyBlur,
  onClose,
  onEdit,
  onTogglePin,
  onMoveToTrash,
  onOpenWatermarkShare,
}: DocumentDetailSheetProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [localReveal, setLocalReveal] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setLocalReveal(false);
    setZoomed(false);
  }, [doc?.id]);

  if (!doc) return null;

  const category = CATEGORY_MAP[doc.category] || CATEGORY_MAP.other;
  const expiry = getExpiryStatus(doc.expiryDate);
  const activeFile = doc.files[activeIndex] || doc.files[0];
  const isPdf =
    activeFile &&
    (activeFile.resourceType === "raw" ||
      activeFile.format === "pdf" ||
      activeFile.mimeType.includes("pdf"));
  const isBlurred = privacyBlur && !localReveal;

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(`Copied ${label}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  async function handleExportPrintablePdf() {
    if (!doc) return;
    setExportingPdf(true);
    const toastId = toast.loading("Building clean A4 printable PDF...");
    try {
      const { blob, filename } = await exportDocumentAsPrintablePdf(doc);
      const result = await shareOrDownloadBlob(blob, filename, `${doc.title} PDF`);
      toast.success(
        result === "shared"
          ? "Opened share sheet with printable PDF"
          : "Downloaded printable A4 PDF",
        { id: toastId }
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to generate printable PDF",
        { id: toastId }
      );
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-2xl max-h-[94dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl animate-sheet-enter md:animate-modal-enter"
      >
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-[var(--border)] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full text-[11px] font-semibold",
                  category.accentBg,
                  category.accentText
                )}
              >
                {doc.docType}
              </span>
              {ownerMember ? (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[11px] font-semibold",
                    getAvatarColorMeta(ownerMember.avatarColor).soft
                  )}
                >
                  <span
                    className="w-4 h-4 rounded-full text-[8px] font-bold text-white flex items-center justify-center"
                    style={{
                      backgroundColor: getAvatarColorMeta(ownerMember.avatarColor).bg,
                    }}
                  >
                    {getInitials(ownerMember.name)}
                  </span>
                  {ownerMember.name}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Home className="w-3 h-3" />
                  Shared Family
                </span>
              )}
              {(expiry.status === "expired" || expiry.status === "soon") && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold",
                    expiry.status === "expired"
                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  )}
                >
                  <Clock className="w-3 h-3" />
                  {expiry.label}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold tracking-tight mt-1 truncate">
              {doc.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePin(doc)}
              aria-label={doc.isPinned ? "Unpin" : "Pin"}
              className={cn(
                "pressable w-9 h-9 rounded-full border flex items-center justify-center",
                doc.isPinned
                  ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                  : "bg-[var(--surface-subtle)] border-transparent text-[var(--text-muted)]"
              )}
            >
              <Pin className={cn("w-4 h-4", doc.isPinned && "fill-current")} />
            </button>
            <button
              type="button"
              onClick={() => onEdit(doc)}
              aria-label="Edit document"
              className="pressable w-9 h-9 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text)]"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="pressable w-9 h-9 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-muted)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 sheet-scroll px-5 py-4 space-y-4">
          {/* Front / Back / Page Tabs */}
          {doc.files.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {doc.files.map((f, idx) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setActiveIndex(idx);
                    setZoomed(false);
                  }}
                  className={cn(
                    "pressable shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border",
                    activeIndex === idx
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-transparent"
                  )}
                >
                  {f.label || `Page ${idx + 1}`}
                </button>
              ))}
            </div>
          )}

          {/* File Preview Canvas */}
          {activeFile && (
            <div className="relative rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] overflow-hidden">
              {isPdf ? (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
                    <FileText className="w-7 h-7 text-[var(--accent)]" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm">{activeFile.label}</p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      PDF · {formatBytes(activeFile.bytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <a
                      href={`/api/files/${doc.id}/${activeFile.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] text-white text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open PDF
                    </a>
                    <a
                      href={`/api/files/${doc.id}/${activeFile.id}?download=1`}
                      className="pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </a>
                  </div>
                </div>
              ) : (
                <div
                  className={cn(
                    "relative w-full overflow-auto flex items-center justify-center bg-black/5 dark:bg-black/30",
                    zoomed ? "max-h-[60dvh]" : "max-h-[44dvh]"
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/files/${doc.id}/${activeFile.id}`}
                    alt={`${doc.title} — ${activeFile.label}`}
                    onClick={() => !isBlurred && setZoomed((z) => !z)}
                    className={cn(
                      "transition-[filter,transform] duration-200 select-none",
                      zoomed
                        ? "w-[170%] max-w-none cursor-zoom-out"
                        : "w-full max-h-[44dvh] object-contain cursor-zoom-in",
                      isBlurred && "blur-xl scale-105 cursor-default"
                    )}
                  />

                  {isBlurred && (
                    <button
                      type="button"
                      onClick={() => setLocalReveal(true)}
                      className="pressable absolute inset-0 flex items-center justify-center bg-black/15"
                    >
                      <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/75 text-white text-xs font-semibold shadow-md backdrop-blur-sm">
                        <Eye className="w-4 h-4" />
                        Tap to reveal document
                      </span>
                    </button>
                  )}

                  {!isBlurred && (
                    <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                      {privacyBlur && (
                        <button
                          type="button"
                          onClick={() => setLocalReveal(false)}
                          className="pressable px-2.5 py-1.5 rounded-full bg-black/65 text-white text-[11px] font-medium inline-flex items-center gap-1 backdrop-blur-sm"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          Hide
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setZoomed((z) => !z)}
                        aria-label={zoomed ? "Zoom out" : "Zoom in"}
                        className="pressable w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center backdrop-blur-sm"
                      >
                        {zoomed ? (
                          <ZoomOut className="w-4 h-4" />
                        ) : (
                          <ZoomIn className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Primary Smart Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onOpenWatermarkShare(doc, activeIndex)}
              className="pressable py-3 px-3.5 rounded-2xl bg-[var(--accent)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>KYC Watermark Share</span>
            </button>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPrintablePdf}
              className="pressable py-3 px-3.5 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <FileDown className="w-4 h-4 shrink-0" />
              <span>
                {doc.files.length === 2 ? "Front+Back A4 PDF" : "Printable A4 PDF"}
              </span>
            </button>

            {activeFile && (
              <a
                href={`/api/files/${doc.id}/${activeFile.id}?download=1`}
                className="pressable py-3 px-3.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text)] text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download Side</span>
              </a>
            )}
          </div>

          {/* Document Number & Metadata */}
          {doc.documentNumber && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Document Number
                </span>
                <p className="font-mono-id text-base font-semibold mt-0.5 truncate select-text">
                  {isBlurred
                    ? maskDocumentNumber(doc.documentNumber)
                    : doc.documentNumber}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {privacyBlur && (
                  <button
                    type="button"
                    onClick={() => setLocalReveal((v) => !v)}
                    aria-label={localReveal ? "Mask number" : "Reveal number"}
                    className="pressable p-2 rounded-xl bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                  >
                    {localReveal ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(doc.documentNumber, `${doc.title} number`)}
                  className="pressable px-3 py-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          )}

          {/* Detail Key-Value Grid */}
          {(doc.holderName || doc.issuer || doc.issueDate || doc.expiryDate) && (
            <div className="grid grid-cols-2 gap-2.5">
              {doc.holderName && (
                <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3">
                  <span className="text-[11px] text-[var(--text-muted)]">Name on doc</span>
                  <p className="text-sm font-semibold mt-0.5 truncate select-text">
                    {doc.holderName}
                  </p>
                </div>
              )}
              {doc.issuer && (
                <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3">
                  <span className="text-[11px] text-[var(--text-muted)]">Issued by</span>
                  <p className="text-sm font-semibold mt-0.5 truncate select-text">
                    {doc.issuer}
                  </p>
                </div>
              )}
              {doc.issueDate && (
                <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3">
                  <span className="text-[11px] text-[var(--text-muted)]">Issue date</span>
                  <p className="text-sm font-semibold mt-0.5">
                    {formatShortDate(doc.issueDate)}
                  </p>
                </div>
              )}
              {doc.expiryDate && (
                <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3">
                  <span className="text-[11px] text-[var(--text-muted)]">Expiry date</span>
                  <p className="text-sm font-semibold mt-0.5">
                    {formatShortDate(doc.expiryDate)}
                  </p>
                </div>
              )}
            </div>
          )}

          {doc.notes && (
            <div className="rounded-2xl bg-[var(--bg)] border border-[var(--border)] p-3.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Notes
              </span>
              <p className="text-sm mt-1 whitespace-pre-wrap leading-relaxed select-text">
                {doc.notes}
              </p>
            </div>
          )}

          {doc.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {doc.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-muted)]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Footer Delete Zone */}
          <div className="pt-2 pb-safe flex items-center justify-between border-t border-[var(--border)]">
            <span className="text-[11px] text-[var(--text-muted)]">
              Updated {formatShortDate(doc.updatedAt)}
            </span>
            <button
              type="button"
              onClick={() => onMoveToTrash(doc)}
              className="pressable inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Move to Trash
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
