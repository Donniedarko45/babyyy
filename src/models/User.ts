import mongoose, { Schema, type Document, type Model } from "mongoose";
import type { AvatarColorId } from "@/lib/types";

export interface IFamilyMember {
  _id: mongoose.Types.ObjectId;
  name: string;
  relation: string;
  avatarColor: AvatarColorId;
  pinHash?: string | null;
  isPrimary: boolean;
  createdAt: Date;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  pinHash?: string | null;
  privacyBlurDefault: boolean;
  autoLockMinutes: number;
  customTypes: string[];
  members: IFamilyMember[];
  createdAt: Date;
  updatedAt: Date;
}

const FamilyMemberSchema = new Schema<IFamilyMember>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    relation: { type: String, default: "Other", trim: true, maxlength: 40 },
    avatarColor: {
      type: String,
      enum: ["emerald", "indigo", "rose", "amber", "violet", "sky"],
      default: "emerald",
    },
    pinHash: { type: String, default: null },
    isPrimary: { type: Boolean, default: false },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: true }
);

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true },
    pinHash: { type: String, default: null },
    privacyBlurDefault: { type: Boolean, default: true },
    autoLockMinutes: { type: Number, default: 5, min: 0, max: 120 },
    customTypes: { type: [String], default: [] },
    members: { type: [FamilyMemberSchema], default: [] },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>("User", UserSchema);
