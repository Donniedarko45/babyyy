import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { CategoryId } from "@/lib/types";

export interface IStoredFile {
  _id?: mongoose.Types.ObjectId;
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

export interface IDocumentItem extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  memberId?: string | null;
  title: string;
  category: CategoryId;
  docType: string;
  documentNumber: string;
  holderName: string;
  issuer: string;
  issueDate?: Date | null;
  expiryDate?: Date | null;
  notes: string;
  tags: string[];
  isPinned: boolean;
  files: IStoredFile[];
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const StoredFileSchema = new Schema<IStoredFile>(
  {
    publicId: { type: String, required: true, trim: true },
    resourceType: { type: String, enum: ["image", "raw"], required: true },
    deliveryType: {
      type: String,
      enum: ["authenticated", "upload", "local"],
      default: "authenticated",
    },
    format: { type: String, default: "" },
    bytes: { type: Number, default: 0 },
    width: { type: Number },
    height: { type: Number },
    label: { type: String, default: "Page 1", trim: true, maxlength: 60 },
    originalName: { type: String, default: "", trim: true, maxlength: 200 },
    mimeType: { type: String, default: "application/octet-stream" },
    order: { type: Number, default: 0 },
  },
  { _id: true }
);

const DocumentItemSchema = new Schema<IDocumentItem>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    memberId: {
      type: String,
      default: null,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    category: {
      type: String,
      enum: ["identity", "education", "financial", "medical", "other"],
      default: "other",
      index: true,
    },
    docType: { type: String, required: true, trim: true, maxlength: 80 },
    documentNumber: { type: String, default: "", trim: true, maxlength: 80 },
    holderName: { type: String, default: "", trim: true, maxlength: 100 },
    issuer: { type: String, default: "", trim: true, maxlength: 120 },
    issueDate: { type: Date, default: null },
    expiryDate: { type: Date, default: null },
    notes: { type: String, default: "", trim: true, maxlength: 1500 },
    tags: { type: [String], default: [] },
    isPinned: { type: Boolean, default: false, index: true },
    files: { type: [StoredFileSchema], default: [] },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

DocumentItemSchema.index({ userId: 1, deletedAt: 1, isPinned: -1, updatedAt: -1 });

export const DocumentItem: Model<IDocumentItem> =
  (mongoose.models.DocumentItem as Model<IDocumentItem>) ||
  mongoose.model<IDocumentItem>("DocumentItem", DocumentItemSchema);
