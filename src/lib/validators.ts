import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Please enter a name").max(80),
  email: z.string().trim().email("Please enter a valid email").toLowerCase(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128),
  pin: z
    .string()
    .regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits")
    .optional()
    .or(z.literal("")),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const pinVerifySchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/, "Enter your 4–6 digit PIN"),
});

export const settingsUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  privacyBlurDefault: z.boolean().optional(),
  autoLockMinutes: z.number().int().min(0).max(120).optional(),
  newPin: z
    .string()
    .regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits")
    .nullable()
    .optional(),
  currentPassword: z.string().optional(),
});

export const storedFileInputSchema = z.object({
  id: z.string().optional(),
  publicId: z.string().trim().min(1),
  resourceType: z.enum(["image", "raw"]),
  deliveryType: z.enum(["authenticated", "upload", "local"]).default("authenticated"),
  format: z.string().default(""),
  bytes: z.number().nonnegative().default(0),
  width: z.number().optional(),
  height: z.number().optional(),
  label: z.string().trim().min(1).max(60).default("Page 1"),
  originalName: z.string().trim().max(200).default(""),
  mimeType: z.string().default("application/octet-stream"),
  order: z.number().int().nonnegative().default(0),
});

export const createDocumentSchema = z.object({
  memberId: z.string().trim().min(1).nullable().optional().default(null),
  title: z.string().trim().min(1, "Document title is required").max(140),
  category: z.enum(["identity", "education", "financial", "medical", "other"]),
  docType: z.string().trim().min(1, "Document type is required").max(80),
  documentNumber: z.string().trim().max(80).optional().default(""),
  holderName: z.string().trim().max(100).optional().default(""),
  issuer: z.string().trim().max(120).optional().default(""),
  issueDate: z.string().nullable().optional(),
  expiryDate: z.string().nullable().optional(),
  notes: z.string().trim().max(1500).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional().default([]),
  isPinned: z.boolean().optional().default(false),
  files: z.array(storedFileInputSchema).min(1, "Please attach at least one image or PDF").max(20),
});

export const updateDocumentSchema = z.object({
  memberId: z.string().trim().min(1).nullable().optional(),
  title: z.string().trim().min(1, "Document title is required").max(140).optional(),
  category: z
    .enum(["identity", "education", "financial", "medical", "other"])
    .optional(),
  docType: z.string().trim().min(1).max(80).optional(),
  documentNumber: z.string().trim().max(80).optional(),
  holderName: z.string().trim().max(100).optional(),
  issuer: z.string().trim().max(120).optional(),
  issueDate: z.string().nullable().optional(),
  expiryDate: z.string().nullable().optional(),
  notes: z.string().trim().max(1500).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(15).optional(),
  isPinned: z.boolean().optional(),
  files: z.array(storedFileInputSchema).min(1).max(20).optional(),
  restore: z.boolean().optional(),
});

export const createMemberSchema = z.object({
  name: z.string().trim().min(1, "Member name is required").max(60),
  relation: z.string().trim().min(1).max(40).default("Other"),
  avatarColor: z
    .enum(["emerald", "indigo", "rose", "amber", "violet", "sky"])
    .default("emerald"),
  pin: z
    .string()
    .regex(/^\d{4,6}$/, "Profile PIN must be 4 to 6 digits")
    .optional()
    .or(z.literal("")),
});

export const updateMemberSchema = z.object({
  name: z.string().trim().min(1, "Member name is required").max(60).optional(),
  relation: z.string().trim().min(1).max(40).optional(),
  avatarColor: z
    .enum(["emerald", "indigo", "rose", "amber", "violet", "sky"])
    .optional(),
  newPin: z
    .string()
    .regex(/^\d{4,6}$/, "Profile PIN must be 4 to 6 digits")
    .nullable()
    .optional(),
  currentSecret: z.string().optional(), // current member PIN or account password when changing/disabling an existing PIN
});

export const createSharePackSchema = z.object({
  name: z.string().trim().min(1, "Pack name is required").max(80),
  description: z.string().trim().max(240).optional().default(""),
  color: z.string().trim().max(24).optional().default("emerald"),
  documentIds: z.array(z.string().trim().min(1)).max(50).optional().default([]),
});

export const updateSharePackSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(240).optional(),
  color: z.string().trim().max(24).optional(),
  documentIds: z.array(z.string().trim().min(1)).max(50).optional(),
});

export function parseOptionalDate(val?: string | null): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val.trim() === "") return null;
  const parsed = new Date(val);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date format");
  }
  return parsed;
}
