import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import type { DocumentDTO, StoredFileDTO } from "./types";

function getSafeName(raw: string): string {
  return (
    raw
      .replace(/[^a-zA-Z0-9._ -]/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 90) || "document"
  );
}

function formatWatermarkStamp(purpose: string): string {
  const dateStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const trimmed = purpose.trim();
  return trimmed ? `${trimmed}  •  ${dateStr}` : `Private Copy  •  ${dateStr}`;
}

async function fetchFileBlob(docId: string, fileId: string): Promise<Blob> {
  const res = await fetch(`/api/files/${docId}/${fileId}`, {
    credentials: "same-origin",
  });
  if (!res.ok) {
    throw new Error("Could not fetch document file for export.");
  }
  return res.blob();
}

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image."));
    };
    img.src = url;
  });
}

async function imageBlobToJpegBytes(blob: Blob): Promise<{
  bytes: Uint8Array;
  width: number;
  height: number;
}> {
  const img = await loadImageFromBlob(blob);
  const maxDim = 2200;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Failed to encode image."))),
      "image/jpeg",
      0.92
    );
  });

  const buf = await jpegBlob.arrayBuffer();
  return { bytes: new Uint8Array(buf), width, height };
}

function stampWatermarkOnPdfPage(
  page: import("pdf-lib").PDFPage,
  font: import("pdf-lib").PDFFont,
  stamp: string
) {
  const { width, height } = page.getSize();
  const fontSize = Math.max(12, Math.min(20, Math.round(width / 32)));
  const stepY = Math.max(130, height / 4.2);

  for (let y = 70; y < height; y += stepY) {
    page.drawText(stamp, {
      x: 42,
      y,
      size: fontSize,
      font,
      color: rgb(0.55, 0.14, 0.18),
      opacity: 0.24,
      rotate: degrees(24),
    });
  }

  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height: 24,
    color: rgb(0.97, 0.96, 0.94),
    opacity: 0.85,
  });
  page.drawText(stamp, {
    x: 16,
    y: 8,
    size: 9,
    font,
    color: rgb(0.28, 0.27, 0.25),
    opacity: 0.9,
  });
}

/**
 * Watermarks a single image (via Canvas) or PDF (via pdf-lib) completely privately in-browser.
 */
export async function createWatermarkedBlob(
  doc: DocumentDTO,
  file: StoredFileDTO,
  purpose: string
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const rawBlob = await fetchFileBlob(doc.id, file.id);
  const stamp = formatWatermarkStamp(purpose);
  const isPdf = file.resourceType === "raw" || file.format === "pdf" || file.mimeType.includes("pdf");

  if (isPdf) {
    const bytes = await rawBlob.arrayBuffer();
    const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    for (const page of pdfDoc.getPages()) {
      stampWatermarkOnPdfPage(page, font, stamp);
    }
    const outBytes = await pdfDoc.save();
    return {
      blob: new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }),
      filename: `${getSafeName(`${doc.title}_${file.label}_watermarked`)}.pdf`,
      mimeType: "application/pdf",
    };
  }

  const img = await loadImageFromBlob(rawBlob);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable.");

  ctx.drawImage(img, 0, 0, width, height);

  // Diagonal repeating watermark
  ctx.save();
  const fontSize = Math.max(18, Math.round(Math.min(width, height) * 0.036));
  ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillStyle = "rgba(165, 29, 45, 0.28)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const diagonal = Math.hypot(width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate((-26 * Math.PI) / 180);

  const rowGap = fontSize * 5.2;
  const colGap = Math.max(ctx.measureText(stamp).width + fontSize * 3, width * 0.65);

  for (let y = -diagonal; y <= diagonal; y += rowGap) {
    for (let x = -diagonal; x <= diagonal; x += colGap) {
      ctx.fillText(stamp, x, y);
    }
  }
  ctx.restore();

  // Crisp bottom verification bar
  const barHeight = Math.max(30, Math.round(height * 0.045));
  ctx.fillStyle = "rgba(20, 20, 18, 0.78)";
  ctx.fillRect(0, height - barHeight, width, barHeight);
  ctx.fillStyle = "#FAFAF8";
  ctx.font = `600 ${Math.max(12, Math.round(barHeight * 0.44))}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(stamp, width / 2, height - barHeight / 2);

  const outBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not generate watermarked image."))),
      "image/jpeg",
      0.92
    );
  });

  return {
    blob: outBlob,
    filename: `${getSafeName(`${doc.title}_${file.label}_watermarked`)}.jpg`,
    mimeType: "image/jpeg",
  };
}

async function appendDocumentToPdf(
  pdfDoc: PDFDocument,
  doc: DocumentDTO,
  fontBold: import("pdf-lib").PDFFont,
  fontRegular: import("pdf-lib").PDFFont
) {
  const A4_W = 595.28;
  const A4_H = 841.89;
  const margin = 42;

  const isPdfFile = (f: StoredFileDTO) =>
    f.resourceType === "raw" || f.format === "pdf" || f.mimeType.includes("pdf");

  const imageFiles = doc.files.filter((f) => !isPdfFile(f));
  const pdfFiles = doc.files.filter((f) => isPdfFile(f));

  // Special ergonomic layout: Front + Back ID cards (2 images) sit together on ONE printable A4 page!
  if (imageFiles.length === 2) {
    const page = pdfDoc.addPage([A4_W, A4_H]);
    page.drawText(doc.title, {
      x: margin,
      y: A4_H - 36,
      size: 13,
      font: fontBold,
      color: rgb(0.12, 0.12, 0.11),
    });
    const subtitle = [doc.docType, doc.documentNumber].filter(Boolean).join("  •  ");
    if (subtitle) {
      page.drawText(subtitle, {
        x: margin,
        y: A4_H - 52,
        size: 9.5,
        font: fontRegular,
        color: rgb(0.42, 0.41, 0.39),
      });
    }

    const slotHeight = (A4_H - 120) / 2;
    const maxW = A4_W - margin * 2;
    const maxH = slotHeight - 28;

    for (let i = 0; i < 2; i++) {
      const f = imageFiles[i];
      const blob = await fetchFileBlob(doc.id, f.id);
      const { bytes, width, height } = await imageBlobToJpegBytes(blob);
      const embedded = await pdfDoc.embedJpg(bytes);
      const scale = Math.min(maxW / width, maxH / height);
      const drawW = width * scale;
      const drawH = height * scale;

      const slotTop = A4_H - 72 - i * (slotHeight + 10);
      page.drawText(f.label || (i === 0 ? "Front" : "Back"), {
        x: (A4_W - drawW) / 2,
        y: slotTop - 12,
        size: 9,
        font: fontBold,
        color: rgb(0.35, 0.34, 0.32),
      });
      page.drawImage(embedded, {
        x: (A4_W - drawW) / 2,
        y: slotTop - 18 - drawH,
        width: drawW,
        height: drawH,
      });
    }
  } else {
    for (const f of imageFiles) {
      const blob = await fetchFileBlob(doc.id, f.id);
      const { bytes, width, height } = await imageBlobToJpegBytes(blob);
      const embedded = await pdfDoc.embedJpg(bytes);

      const landscape = width > height * 1.15;
      const pageW = landscape ? A4_H : A4_W;
      const pageH = landscape ? A4_W : A4_H;
      const page = pdfDoc.addPage([pageW, pageH]);

      page.drawText(`${doc.title} — ${f.label}`, {
        x: margin,
        y: pageH - 32,
        size: 10.5,
        font: fontBold,
        color: rgb(0.2, 0.2, 0.19),
      });

      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2 - 22;
      const scale = Math.min(maxW / width, maxH / height);
      const drawW = width * scale;
      const drawH = height * scale;

      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - 22 - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  for (const pf of pdfFiles) {
    const blob = await fetchFileBlob(doc.id, pf.id);
    const bytes = await blob.arrayBuffer();
    const srcPdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await pdfDoc.copyPages(srcPdf, srcPdf.getPageIndices());
    for (const p of copied) {
      pdfDoc.addPage(p);
    }
  }
}

export async function exportDocumentAsPrintablePdf(
  doc: DocumentDTO,
  options?: { watermarkPurpose?: string }
): Promise<{ blob: Blob; filename: string }> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  await appendDocumentToPdf(pdfDoc, doc, fontBold, fontRegular);

  if (options?.watermarkPurpose?.trim()) {
    const stamp = formatWatermarkStamp(options.watermarkPurpose);
    for (const page of pdfDoc.getPages()) {
      stampWatermarkOnPdfPage(page, fontBold, stamp);
    }
  }

  const outBytes = await pdfDoc.save();
  const suffix = options?.watermarkPurpose?.trim() ? "_KYC_watermarked" : "_printable";
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }),
    filename: `${getSafeName(doc.title)}${suffix}.pdf`,
  };
}

export async function exportSharePackAsPdf(
  packName: string,
  documents: DocumentDTO[],
  options?: { watermarkPurpose?: string }
): Promise<{ blob: Blob; filename: string }> {
  if (documents.length === 0) {
    throw new Error("Add at least one document to export this pack.");
  }

  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  for (const doc of documents) {
    if (doc.files.length === 0) continue;
    await appendDocumentToPdf(pdfDoc, doc, fontBold, fontRegular);
  }

  if (pdfDoc.getPageCount() === 0) {
    throw new Error("No files found inside the documents in this pack.");
  }

  if (options?.watermarkPurpose?.trim()) {
    const stamp = formatWatermarkStamp(options.watermarkPurpose);
    for (const page of pdfDoc.getPages()) {
      stampWatermarkOnPdfPage(page, fontBold, stamp);
    }
  }

  const outBytes = await pdfDoc.save();
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }),
    filename: `${getSafeName(packName)}_bundle.pdf`,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function shareOrDownloadBlob(
  blob: Blob,
  filename: string,
  title: string
): Promise<"shared" | "downloaded"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title,
          files: [file],
        });
        return "shared";
      }
    } catch (err) {
      // If user dismissed native share sheet, don't force download
      if (err instanceof Error && err.name === "AbortError") {
        return "shared";
      }
    }
  }

  triggerBlobDownload(blob, filename);
  return "downloaded";
}
