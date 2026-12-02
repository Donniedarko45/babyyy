"use client";

import { useState } from "react";
import { FileDown, Share2, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { WATERMARK_PRESETS, cn } from "@/lib/constants";
import {
  createWatermarkedBlob,
  exportDocumentAsPrintablePdf,
  shareOrDownloadBlob,
} from "@/lib/exportEngine";
import type { DocumentDTO } from "@/lib/types";

interface WatermarkShareModalProps {
  doc: DocumentDTO | null;
  activeFileIndex: number;
  onClose: () => void;
}

export function WatermarkShareModal({
  doc,
  activeFileIndex,
  onClose,
}: WatermarkShareModalProps) {
  const [purpose, setPurpose] = useState(WATERMARK_PRESETS[0]);
  const [mode, setMode] = useState<"pdf" | "single">("pdf");
  const [working, setWorking] = useState(false);

  if (!doc) return null;

  const activeFile = doc.files[activeFileIndex] || doc.files[0];
  const todayLabel = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const previewStamp = `${purpose.trim() || "Private Copy"}  •  ${todayLabel}`;

  async function handleGenerate() {
    if (!doc || !activeFile) return;
    setWorking(true);
    const toastId = toast.loading("Stamping KYC watermark privately...");
    try {
      if (mode === "pdf") {
        const { blob, filename } = await exportDocumentAsPrintablePdf(doc, {
          watermarkPurpose: purpose.trim() || "Private Copy",
        });
        const outcome = await shareOrDownloadBlob(
          blob,
          filename,
          `${doc.title} (Watermarked)`
        );
        toast.success(
          outcome === "shared"
            ? "Ready to share watermarked PDF"
            : "Downloaded watermarked PDF",
          { id: toastId }
        );
      } else {
        const { blob, filename } = await createWatermarkedBlob(
          doc,
          activeFile,
          purpose.trim() || "Private Copy"
        );
        const outcome = await shareOrDownloadBlob(
          blob,
          filename,
          `${doc.title} — ${activeFile.label} (Watermarked)`
        );
        toast.success(
          outcome === "shared"
            ? "Ready to share watermarked copy"
            : "Downloaded watermarked copy",
          { id: toastId }
        );
      }
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not generate watermarked file",
        { id: toastId }
      );
    } finally {
      setWorking(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/55 backdrop-blur-[2px] animate-backdrop-enter"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg rounded-t-3xl md:rounded-3xl bg-[var(--surface)] border border-[var(--border)] shadow-xl overflow-hidden animate-sheet-enter md:animate-modal-enter"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base">KYC-Safe Watermarked Share</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Stamped right on your device before sharing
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

        <div className="p-5 space-y-4 pb-safe">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Quick purpose presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WATERMARK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setPurpose(preset)}
                  className={cn(
                    "pressable px-3 py-1.5 rounded-full text-xs font-medium border",
                    purpose === preset
                      ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                      : "bg-[var(--surface-subtle)] text-[var(--text)] border-transparent"
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Purpose Text */}
          <div className="space-y-1.5">
            <label
              htmlFor="watermark-purpose"
              className="block text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider"
            >
              Watermark text
            </label>
            <input
              id="watermark-purpose"
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. For HDFC Bank KYC only"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Live Stamp Preview */}
          <div className="rounded-2xl border border-dashed border-rose-500/30 bg-rose-500/5 px-4 py-3 text-center">
            <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Stamped across document
            </p>
            <p className="text-xs font-bold text-rose-700 dark:text-rose-300 tracking-wide">
              {previewStamp}
            </p>
          </div>

          {/* Format Choice */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("pdf")}
              className={cn(
                "pressable p-3 rounded-2xl border text-left space-y-0.5",
                mode === "pdf"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              )}
            >
              <p className="text-xs font-bold flex items-center gap-1.5">
                <FileDown className="w-3.5 h-3.5 text-[var(--accent)]" />
                All Sides as PDF
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Best for Aadhaar/PAN Front+Back
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode("single")}
              className={cn(
                "pressable p-3 rounded-2xl border text-left space-y-0.5",
                mode === "single"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              )}
            >
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-[var(--accent)]" />
                Current Side Only
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {activeFile?.label || "Page 1"}
              </p>
            </button>
          </div>

          <button
            type="button"
            disabled={working}
            onClick={handleGenerate}
            className="pressable w-full py-3.5 px-4 rounded-xl bg-[var(--accent)] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Share2 className="w-4 h-4" />
            <span>{working ? "Preparing safe copy..." : "Share / Download Watermarked Copy"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
