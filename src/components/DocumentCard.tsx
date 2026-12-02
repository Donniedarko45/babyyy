"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  EyeOff,
  FileText,
  Home,
  Layers,
  Pencil,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORY_MAP,
  cn,
  formatShortDate,
  getAvatarColorMeta,
  getExpiryStatus,
  getInitials,
  maskDocumentNumber,
} from "@/lib/constants";
import type { DocumentDTO, FamilyMemberDTO } from "@/lib/types";

interface DocumentCardProps {
  doc: DocumentDTO;
  ownerMember?: FamilyMemberDTO | null;
  showOwnerBadge?: boolean;
  privacyBlur: boolean;
  isTrash?: boolean;
  onOpen: (doc: DocumentDTO) => void;
  onEdit?: (doc: DocumentDTO) => void;
  onTogglePin?: (doc: DocumentDTO) => void;
  onRestore?: (doc: DocumentDTO) => void;
  onDeletePermanent?: (doc: DocumentDTO) => void;
}

export function DocumentCard({
  doc,
  ownerMember,
  showOwnerBadge = false,
  privacyBlur,
  isTrash = false,
  onOpen,
  onEdit,
  onTogglePin,
  onRestore,
  onDeletePermanent,
}: DocumentCardProps) {
  const [copied, setCopied] = useState(false);
  const category = CATEGORY_MAP[doc.category] || CATEGORY_MAP.other;
  const expiry = getExpiryStatus(doc.expiryDate);
  const primaryFile = doc.files[0];
  const isPrimaryPdf =
    primaryFile &&
    (primaryFile.resourceType === "raw" ||
      primaryFile.format === "pdf" ||
      primaryFile.mimeType.includes("pdf"));

  async function handleCopyNumber(e: React.MouseEvent) {
    e.stopPropagation();
    if (!doc.documentNumber) return;
    try {
      await navigator.clipboard.writeText(doc.documentNumber);
      setCopied(true);
      toast.success(`Copied ${doc.title} number`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not access clipboard");
    }
  }

  return (
    <article
      onClick={() => !isTrash && onOpen(doc)}
      role={isTrash ? undefined : "button"}
      tabIndex={isTrash ? undefined : 0}
      onKeyDown={(e) => {
        if (!isTrash && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(doc);
        }
      }}
      className={cn(
        "group relative rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden transition-[transform,border-color,box-shadow] duration-150",
        !isTrash &&
          "cursor-pointer active:scale-[0.985] md:hover:border-[var(--accent)]/50 md:hover:shadow-sm"
      )}
    >
      {/* Thumbnail Preview Strip */}
      <div className="relative h-36 bg-[var(--surface-subtle)] overflow-hidden flex items-center justify-center">
        {primaryFile && !isPrimaryPdf ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/files/${doc.id}/${primaryFile.id}?thumb=1`}
            alt={doc.title}
            loading="lazy"
            className={cn(
              "w-full h-full object-cover transition-[filter,transform] duration-200",
              privacyBlur && "blur-md scale-110"
            )}
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1.5 text-[var(--text-muted)]">
            <div className="w-11 h-11 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center">
              <FileText className="w-5 h-5 text-[var(--accent)]" />
            </div>
            <span className="text-xs font-medium">
              {primaryFile ? "PDF Document" : "No attachment"}
            </span>
          </div>
        )}

        {/* Privacy indicator badge */}
        {privacyBlur && primaryFile && !isPrimaryPdf && (
          <div className="absolute inset-0 bg-black/10 flex items-center justify-center pointer-events-none">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-white text-[11px] font-medium">
              <EyeOff className="w-3 h-3" />
              Hidden
            </span>
          </div>
        )}

        {/* Top-left category pill */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span
            className={cn(
              "px-2.5 py-0.5 rounded-full text-[11px] font-semibold backdrop-blur-md bg-[var(--surface)]/90 border border-[var(--border)]",
              category.accentText
            )}
          >
            {category.shortLabel}
          </span>
          {doc.files.length > 1 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-black/60 text-white backdrop-blur-sm">
              <Layers className="w-3 h-3" />
              {doc.files.length}
            </span>
          )}
        </div>

        {/* Top-right quick actions */}
        {!isTrash && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {onEdit && (
              <button
                type="button"
                aria-label={`Edit ${doc.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onEdit(doc);
                }}
                className="pressable w-8 h-8 rounded-full bg-[var(--surface)]/90 backdrop-blur-md border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            {onTogglePin && (
              <button
                type="button"
                aria-label={doc.isPinned ? "Unpin document" : "Pin to quick access"}
                onClick={(e) => {
                  e.stopPropagation();
                  onTogglePin(doc);
                }}
                className={cn(
                  "pressable w-8 h-8 rounded-full backdrop-blur-md border flex items-center justify-center",
                  doc.isPinned
                    ? "bg-[var(--accent)] border-[var(--accent)] text-white"
                    : "bg-[var(--surface)]/90 border-[var(--border)] text-[var(--text-muted)]"
                )}
              >
                <Pin className={cn("w-3.5 h-3.5", doc.isPinned && "fill-current")} />
              </button>
            )}
          </div>
        )}

        {/* Expiry status pill */}
        {(expiry.status === "expired" || expiry.status === "soon") && !isTrash && (
          <div className="absolute bottom-2.5 left-2.5">
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold shadow-xs",
                expiry.status === "expired"
                  ? "bg-rose-600 text-white"
                  : "bg-amber-500 text-white"
              )}
            >
              <Clock className="w-3 h-3" />
              {expiry.label}
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-[15px] leading-snug truncate text-[var(--text)]">
              {doc.title}
            </h3>
            <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
              {doc.docType}
              {doc.issuer ? ` · ${doc.issuer}` : ""}
            </p>
          </div>
          {showOwnerBadge && (
            ownerMember ? (
              <span
                className={cn(
                  "shrink-0 inline-flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full text-[10px] font-semibold",
                  getAvatarColorMeta(ownerMember.avatarColor).soft
                )}
              >
                <span
                  className="w-4 h-4 rounded-full text-[8px] font-bold text-white flex items-center justify-center"
                  style={{ backgroundColor: getAvatarColorMeta(ownerMember.avatarColor).bg }}
                >
                  {getInitials(ownerMember.name)}
                </span>
                <span className="max-w-16 truncate">{ownerMember.name}</span>
              </span>
            ) : (
              <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                <Home className="w-2.5 h-2.5" />
                Shared
              </span>
            )
          )}
        </div>

        {/* One-Tap Copy ID Number */}
        {doc.documentNumber && !isTrash && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-subtle)] px-2.5 py-1.5">
            <span className="font-mono-id text-xs text-[var(--text)] truncate select-text">
              {privacyBlur ? maskDocumentNumber(doc.documentNumber) : doc.documentNumber}
            </span>
            <button
              type="button"
              onClick={handleCopyNumber}
              aria-label="Copy document number"
              className="pressable shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-[var(--accent)]"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Trash Recovery Controls */}
        {isTrash && (
          <div className="space-y-2 pt-1">
            <p className="text-[11px] text-[var(--text-muted)]">
              Deleted {formatShortDate(doc.deletedAt)} · Auto-purges after 30 days
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRestore?.(doc)}
                className="pressable py-2 px-3 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore
              </button>
              <button
                type="button"
                onClick={() => onDeletePermanent?.(doc)}
                className="pressable py-2 px-3 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Forever
              </button>
            </div>
          </div>
        )}

        {/* Tags Footer */}
        {!isTrash && doc.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {doc.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[10px] font-medium text-[var(--text-muted)]"
              >
                #{tag}
              </span>
            ))}
            {doc.tags.length > 3 && (
              <span className="text-[10px] text-[var(--text-muted)] px-1 py-0.5">
                +{doc.tags.length - 3}
              </span>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
