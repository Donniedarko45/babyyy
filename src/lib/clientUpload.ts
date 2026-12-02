import type { StoredFileDTO } from "./types";

const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB per file

export interface UploadedFileDraft extends Omit<StoredFileDTO, "id"> {
  id?: string;
  localPreviewUrl?: string;
}

interface SignResponse {
  mode?: "cloudinary" | "local";
  timestamp?: number;
  signature?: string;
  apiKey?: string;
  cloudName?: string;
  folder?: string;
  type: "authenticated" | "local";
  resourceType: "image" | "raw";
  uploadUrl: string;
  error?: string;
}

export function validateUploadFile(file: File): string | null {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `"${file.name}" is larger than 12 MB. Please compress it or split into smaller files.`;
  }
  const isImage = file.type.startsWith("image/");
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isImage && !isPdf) {
    return `"${file.name}" isn't supported. Please upload an image (JPG, PNG, WebP, HEIC) or PDF.`;
  }
  return null;
}

export async function uploadFileToCloudinary(
  file: File,
  label: string,
  order: number,
  onProgress?: (percent: number) => void,
  memberId?: string | null
): Promise<UploadedFileDraft> {
  const validationError = validateUploadFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  const resourceType: "image" | "raw" = isPdf ? "raw" : "image";

  const signRes = await fetch("/api/cloudinary/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resourceType, memberId: memberId || null }),
  });

  const signData = (await signRes.json()) as SignResponse;
  if (!signRes.ok) {
    throw new Error(signData.error || "Could not prepare secure upload.");
  }

  const formData = new FormData();
  formData.append("file", file);

  const isLocal = signData.mode === "local" || signData.type === "local";
  if (!isLocal) {
    formData.append("api_key", signData.apiKey || "");
    formData.append("timestamp", String(signData.timestamp || ""));
    formData.append("signature", signData.signature || "");
    formData.append("folder", signData.folder || "");
    formData.append("type", signData.type);
  }

  const uploadResponse = await new Promise<Record<string, unknown>>(
    (resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", signData.uploadUrl);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const json = JSON.parse(xhr.responseText) as Record<string, unknown>;
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(json);
          } else {
            const msg =
              typeof json.error === "string"
                ? json.error
                : typeof (json.error as { message?: string } | undefined)?.message ===
                    "string"
                  ? (json.error as { message: string }).message
                  : "Upload failed.";
            reject(new Error(msg));
          }
        } catch {
          reject(new Error("Unexpected response during upload."));
        }
      };

      xhr.onerror = () => reject(new Error("Network error while uploading file."));
      xhr.send(formData);
    }
  );

  const publicId = String(uploadResponse.public_id || "");
  const extFromName = file.name.includes(".")
    ? file.name.split(".").pop()?.toLowerCase() || ""
    : "";
  const format = String(
    uploadResponse.format || (isPdf ? "pdf" : extFromName || "jpg")
  );

  return {
    publicId,
    resourceType,
    deliveryType: isLocal ? "local" : "authenticated",
    format,
    bytes: Number(uploadResponse.bytes || file.size),
    width:
      typeof uploadResponse.width === "number" ? uploadResponse.width : undefined,
    height:
      typeof uploadResponse.height === "number"
        ? uploadResponse.height
        : undefined,
    label,
    originalName: file.name,
    mimeType: file.type || (isPdf ? "application/pdf" : "image/jpeg"),
    order,
    localPreviewUrl: !isPdf ? URL.createObjectURL(file) : undefined,
  };
}

export async function cleanupUnsavedCloudinaryFile(file: {
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "authenticated" | "upload" | "local";
}): Promise<void> {
  await fetch("/api/cloudinary/cleanup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(file),
  }).catch(() => {});
}
