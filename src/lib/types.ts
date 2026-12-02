export type CategoryId = "identity" | "education" | "financial" | "medical" | "other";

export type AvatarColorId =
  | "emerald"
  | "indigo"
  | "rose"
  | "amber"
  | "violet"
  | "sky";

export interface FamilyMemberDTO {
  id: string;
  name: string;
  relation: string;
  avatarColor: AvatarColorId;
  hasPin: boolean;
  isPrimary: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  hasPin: boolean;
  privacyBlurDefault: boolean;
  autoLockMinutes: number;
  customTypes: string[];
  members: FamilyMemberDTO[];
  createdAt: string;
}

export interface StoredFileDTO {
  id: string;
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "authenticated" | "upload" | "local";
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  label: string;
  originalName: string;
  mimeType: string;
  order: number;
}

export interface DocumentDTO {
  id: string;
  memberId: string | null; // null = Shared Family document
  title: string;
  category: CategoryId;
  docType: string;
  documentNumber: string;
  holderName: string;
  issuer: string;
  issueDate: string | null;
  expiryDate: string | null;
  notes: string;
  tags: string[];
  isPinned: boolean;
  files: StoredFileDTO[];
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SharePackDTO {
  id: string;
  name: string;
  description: string;
  color: string;
  documentIds: string[];
  createdAt: string;
  updatedAt: string;
}
