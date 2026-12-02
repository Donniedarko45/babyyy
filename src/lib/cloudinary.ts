import { v2 as cloudinary } from "cloudinary";

let configured = false;

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

export function getCloudinary() {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Cloudinary credentials are missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env.local."
    );
  }
  if (!configured) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

export interface SignedUploadParams {
  timestamp: number;
  signature: string;
  apiKey: string;
  cloudName: string;
  folder: string;
  type: "authenticated";
  uploadUrl: string;
  resourceType: "image" | "raw";
}

/**
 * Generates short-lived signed upload params so the browser uploads directly to Cloudinary
 * using `type: 'authenticated'` — sensitive IDs are never publicly accessible without server signing.
 */
export function generateSignedUploadParams(
  userId: string,
  resourceType: "image" | "raw",
  memberId?: string | null
): SignedUploadParams {
  const cld = getCloudinary();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;
  const apiSecret = process.env.CLOUDINARY_API_SECRET!;

  const timestamp = Math.round(Date.now() / 1000);
  const safeMember =
    memberId && /^[a-zA-Z0-9_-]{1,40}$/.test(memberId) ? memberId : "shared";
  const folder = `docunest/${userId}/${safeMember}`;
  const paramsToSign = {
    folder,
    timestamp,
    type: "authenticated",
  };

  const signature = cld.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    timestamp,
    signature,
    apiKey,
    cloudName,
    folder,
    type: "authenticated",
    resourceType,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
  };
}

export interface CloudinaryFileRef {
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "authenticated" | "upload" | "local";
  format: string;
}

/**
 * Produces a short-lived signed download URL for an authenticated Cloudinary asset.
 * Using private_download_url avoids public CDN exposure and also bypasses free-tier PDF delivery blocks.
 */
export function getSignedAssetUrl(
  file: CloudinaryFileRef,
  options?: { thumb?: boolean }
): string {
  const cld = getCloudinary();
  const deliveryType = file.deliveryType === "upload" ? "upload" : "authenticated";

  if (options?.thumb && file.resourceType === "image") {
    return cld.url(file.publicId, {
      resource_type: "image",
      type: deliveryType,
      sign_url: true,
      secure: true,
      transformation: [
        { width: 720, crop: "limit", quality: "auto", fetch_format: "auto" },
      ],
    });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + 300; // 5 minutes
  let format = file.format || "";
  if (
    file.resourceType === "raw" &&
    format &&
    file.publicId.toLowerCase().endsWith(`.${format.toLowerCase()}`)
  ) {
    // Raw public_ids often already include the extension; pass empty format to avoid double extensions.
    format = "";
  }

  return cld.utils.private_download_url(file.publicId, format, {
    resource_type: file.resourceType,
    type: deliveryType,
    expires_at: expiresAt,
    attachment: false,
  });
}

export async function deleteCloudinaryAsset(file: CloudinaryFileRef): Promise<void> {
  if (file.deliveryType === "local" || !isCloudinaryConfigured()) return;
  const cld = getCloudinary();
  await cld.uploader.destroy(file.publicId, {
    resource_type: file.resourceType,
    type: file.deliveryType,
    invalidate: true,
  });
}
