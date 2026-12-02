import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ISharePack extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  description: string;
  color: string;
  documentIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const SharePackSchema = new Schema<ISharePack>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", trim: true, maxlength: 240 },
    color: { type: String, default: "emerald" },
    documentIds: [{ type: Schema.Types.ObjectId, ref: "DocumentItem" }],
  },
  { timestamps: true }
);

export const SharePack: Model<ISharePack> =
  (mongoose.models.SharePack as Model<ISharePack>) ||
  mongoose.model<ISharePack>("SharePack", SharePackSchema);
