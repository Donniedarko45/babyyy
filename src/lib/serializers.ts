import type { IDocumentItem } from "@/models/Document";
import type { ISharePack } from "@/models/SharePack";
import type { IFamilyMember, IUser } from "@/models/User";
import type {
  DocumentDTO,
  FamilyMemberDTO,
  SharePackDTO,
  UserProfile,
} from "./types";

export function serializeMember(member: IFamilyMember): FamilyMemberDTO {
  return {
    id: member._id.toString(),
    name: member.name,
    relation: member.relation || "Other",
    avatarColor: member.avatarColor || "emerald",
    hasPin: Boolean(member.pinHash),
    isPrimary: Boolean(member.isPrimary),
    createdAt: (member.createdAt || new Date()).toISOString(),
  };
}

export function serializeUser(user: IUser): UserProfile {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    hasPin: Boolean(user.pinHash),
    privacyBlurDefault: user.privacyBlurDefault,
    autoLockMinutes: user.autoLockMinutes ?? 5,
    customTypes: user.customTypes ?? [],
    members: (user.members || []).map(serializeMember),
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializeDocument(doc: IDocumentItem): DocumentDTO {
  return {
    id: doc._id.toString(),
    memberId: doc.memberId || null,
    title: doc.title,
    category: doc.category,
    docType: doc.docType,
    documentNumber: doc.documentNumber || "",
    holderName: doc.holderName || "",
    issuer: doc.issuer || "",
    issueDate: doc.issueDate ? doc.issueDate.toISOString() : null,
    expiryDate: doc.expiryDate ? doc.expiryDate.toISOString() : null,
    notes: doc.notes || "",
    tags: doc.tags || [],
    isPinned: Boolean(doc.isPinned),
    files: (doc.files || [])
      .map((f, idx) => ({
        id: f._id ? f._id.toString() : `file-${idx}`,
        publicId: f.publicId,
        resourceType: f.resourceType,
        deliveryType: f.deliveryType || "authenticated",
        format: f.format || "",
        bytes: f.bytes || 0,
        width: f.width,
        height: f.height,
        label: f.label || `Page ${idx + 1}`,
        originalName: f.originalName || "",
        mimeType: f.mimeType || "application/octet-stream",
        order: typeof f.order === "number" ? f.order : idx,
      }))
      .sort((a, b) => a.order - b.order),
    deletedAt: doc.deletedAt ? doc.deletedAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeSharePack(pack: ISharePack): SharePackDTO {
  return {
    id: pack._id.toString(),
    name: pack.name,
    description: pack.description || "",
    color: pack.color || "emerald",
    documentIds: (pack.documentIds || []).map((id) => id.toString()),
    createdAt: pack.createdAt.toISOString(),
    updatedAt: pack.updatedAt.toISOString(),
  };
}
