import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CategoryId } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  description: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "identity",
    label: "Govt IDs",
    shortLabel: "IDs",
    description: "Aadhaar, PAN, Driving License, Passport & Voter ID",
    accentBg: "bg-emerald-500/10 dark:bg-emerald-400/15",
    accentText: "text-emerald-700 dark:text-emerald-300",
    accentBorder: "border-emerald-500/20",
  },
  {
    id: "education",
    label: "Education",
    shortLabel: "Education",
    description: "10th, 12th, B.Tech, Degree marksheets & certificates",
    accentBg: "bg-indigo-500/10 dark:bg-indigo-400/15",
    accentText: "text-indigo-700 dark:text-indigo-300",
    accentBorder: "border-indigo-500/20",
  },
  {
    id: "financial",
    label: "Financial",
    shortLabel: "Finance",
    description: "Bank passbooks, cheques, cards, ITR & rent agreements",
    accentBg: "bg-amber-500/10 dark:bg-amber-400/15",
    accentText: "text-amber-700 dark:text-amber-300",
    accentBorder: "border-amber-500/20",
  },
  {
    id: "medical",
    label: "Medical",
    shortLabel: "Medical",
    description: "Insurance, lab reports, prescriptions & vaccination",
    accentBg: "bg-rose-500/10 dark:bg-rose-400/15",
    accentText: "text-rose-700 dark:text-rose-300",
    accentBorder: "border-rose-500/20",
  },
  {
    id: "other",
    label: "Other Docs",
    shortLabel: "Other",
    description: "Vehicle RC, offer letters, resumes & custom documents",
    accentBg: "bg-stone-500/10 dark:bg-stone-400/15",
    accentText: "text-stone-700 dark:text-stone-300",
    accentBorder: "border-stone-500/20",
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>
);

export interface DocTypePreset {
  name: string;
  category: CategoryId;
  numberLabel: string;
  numberPlaceholder: string;
  hasExpiry?: boolean;
  suggestedLabels: string[];
}

export const DOCUMENT_TYPE_PRESETS: DocTypePreset[] = [
  // Identity
  {
    name: "Aadhaar Card",
    category: "identity",
    numberLabel: "Aadhaar Number",
    numberPlaceholder: "1234 5678 9012",
    suggestedLabels: ["Front", "Back"],
  },
  {
    name: "PAN Card",
    category: "identity",
    numberLabel: "PAN Number",
    numberPlaceholder: "ABCDE1234F",
    suggestedLabels: ["Front", "Back"],
  },
  {
    name: "Driving License",
    category: "identity",
    numberLabel: "DL Number",
    numberPlaceholder: "MH12 20210012345",
    hasExpiry: true,
    suggestedLabels: ["Front", "Back"],
  },
  {
    name: "Passport",
    category: "identity",
    numberLabel: "Passport Number",
    numberPlaceholder: "Z1234567",
    hasExpiry: true,
    suggestedLabels: ["Front Bio Page", "Back Address Page"],
  },
  {
    name: "Voter ID",
    category: "identity",
    numberLabel: "EPIC Number",
    numberPlaceholder: "ABC1234567",
    suggestedLabels: ["Front", "Back"],
  },
  {
    name: "Birth Certificate",
    category: "identity",
    numberLabel: "Registration Number",
    numberPlaceholder: "REG-2001-00123",
    suggestedLabels: ["Full Document"],
  },

  // Education
  {
    name: "10th Marksheet",
    category: "education",
    numberLabel: "Roll / Certificate No.",
    numberPlaceholder: "1234567",
    suggestedLabels: ["Marksheet", "Passing Certificate"],
  },
  {
    name: "12th Marksheet",
    category: "education",
    numberLabel: "Roll / Certificate No.",
    numberPlaceholder: "7654321",
    suggestedLabels: ["Marksheet", "Migration Certificate"],
  },
  {
    name: "B.Tech / Degree Marksheet",
    category: "education",
    numberLabel: "University Roll / Reg No.",
    numberPlaceholder: "20BCS0042",
    suggestedLabels: ["Page 1", "Page 2"],
  },
  {
    name: "Degree Certificate",
    category: "education",
    numberLabel: "Certificate / Convocation No.",
    numberPlaceholder: "DEG-2024-8891",
    suggestedLabels: ["Original Certificate"],
  },
  {
    name: "Provisional / Migration Certificate",
    category: "education",
    numberLabel: "Certificate Number",
    numberPlaceholder: "PROV-2024-112",
    suggestedLabels: ["Page 1"],
  },
  {
    name: "College / Student ID",
    category: "education",
    numberLabel: "Student ID",
    numberPlaceholder: "STU-2024-091",
    hasExpiry: true,
    suggestedLabels: ["Front", "Back"],
  },

  // Financial
  {
    name: "Bank Passbook / Cancelled Cheque",
    category: "financial",
    numberLabel: "Account / IFSC Reference",
    numberPlaceholder: "XXXX 1234 · SBIN0001234",
    suggestedLabels: ["Front Page", "Cancelled Cheque"],
  },
  {
    name: "Salary Slip / Form 16",
    category: "financial",
    numberLabel: "Reference / FY",
    numberPlaceholder: "FY 2025-26",
    suggestedLabels: ["Full PDF"],
  },
  {
    name: "Rent / Property Agreement",
    category: "financial",
    numberLabel: "Agreement ID",
    numberPlaceholder: "RENT-2026",
    hasExpiry: true,
    suggestedLabels: ["Page 1", "Page 2"],
  },

  // Medical
  {
    name: "Health Insurance",
    category: "medical",
    numberLabel: "Policy Number",
    numberPlaceholder: "POL-88912034",
    hasExpiry: true,
    suggestedLabels: ["Policy Card", "Policy PDF"],
  },
  {
    name: "Medical Report / Prescription",
    category: "medical",
    numberLabel: "Patient / Report ID",
    numberPlaceholder: "LAB-44210",
    suggestedLabels: ["Report Page 1"],
  },
  {
    name: "Vaccination Certificate",
    category: "medical",
    numberLabel: "Beneficiary ID",
    numberPlaceholder: "BEN-987654",
    suggestedLabels: ["Certificate"],
  },

  // Other
  {
    name: "Vehicle RC",
    category: "other",
    numberLabel: "Registration Number",
    numberPlaceholder: "DL 01 AB 1234",
    hasExpiry: true,
    suggestedLabels: ["Front", "Back"],
  },
  {
    name: "Offer / Experience Letter",
    category: "other",
    numberLabel: "Employee ID",
    numberPlaceholder: "EMP-1024",
    suggestedLabels: ["Full Letter"],
  },
  {
    name: "Resume / CV",
    category: "other",
    numberLabel: "Version",
    numberPlaceholder: "v2026",
    suggestedLabels: ["Resume PDF"],
  },
  {
    name: "Other Document",
    category: "other",
    numberLabel: "Document / Ref Number",
    numberPlaceholder: "Optional ID or reference",
    suggestedLabels: ["Page 1"],
  },
];

export const WATERMARK_PRESETS = [
  "For Bank KYC verification only",
  "For SIM / Telecom KYC only",
  "For Job Onboarding / HR only",
  "For Rent Agreement verification only",
  "For Hotel Check-in only",
];

export const PACK_COLORS = [
  { id: "emerald", label: "Emerald", swatch: "#1E6B5C" },
  { id: "indigo", label: "Indigo", swatch: "#4338CA" },
  { id: "amber", label: "Amber", swatch: "#B45309" },
  { id: "rose", label: "Rose", swatch: "#BE123C" },
  { id: "slate", label: "Slate", swatch: "#334155" },
];

export const MEMBER_RELATIONS = [
  "Self",
  "Partner",
  "Mother",
  "Father",
  "Son",
  "Daughter",
  "Sister",
  "Brother",
  "Grandparent",
  "Other",
] as const;

export const AVATAR_COLORS = [
  { id: "emerald", label: "Emerald", bg: "#1E6B5C", soft: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" },
  { id: "indigo", label: "Indigo", bg: "#4338CA", soft: "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300" },
  { id: "rose", label: "Rose", bg: "#BE123C", soft: "bg-rose-500/12 text-rose-700 dark:text-rose-300" },
  { id: "amber", label: "Amber", bg: "#B45309", soft: "bg-amber-500/12 text-amber-700 dark:text-amber-300" },
  { id: "violet", label: "Violet", bg: "#6D28D9", soft: "bg-violet-500/12 text-violet-700 dark:text-violet-300" },
  { id: "sky", label: "Sky", bg: "#0369A1", soft: "bg-sky-500/12 text-sky-700 dark:text-sky-300" },
] as const;

export function getAvatarColorMeta(colorId?: string) {
  return AVATAR_COLORS.find((c) => c.id === colorId) || AVATAR_COLORS[0];
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function maskDocumentNumber(value?: string | null): string {
  if (!value) return "";
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "•".repeat(trimmed.length);
  const visible = trimmed.slice(-4);
  const maskedPart = trimmed
    .slice(0, -4)
    .replace(/[A-Za-z0-9]/g, "•");
  return `${maskedPart}${visible}`;
}

export interface ExpiryStatusInfo {
  status: "expired" | "soon" | "valid" | "none";
  daysLeft?: number;
  label?: string;
}

export function getExpiryStatus(expiryDate?: string | Date | null): ExpiryStatusInfo {
  if (!expiryDate) return { status: "none" };
  const date = typeof expiryDate === "string" ? new Date(expiryDate) : expiryDate;
  if (Number.isNaN(date.getTime())) return { status: "none" };

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysLeft = Math.ceil((targetDay - startOfToday) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) {
    return {
      status: "expired",
      daysLeft,
      label: `Expired ${Math.abs(daysLeft)}d ago`,
    };
  }
  if (daysLeft === 0) {
    return { status: "soon", daysLeft: 0, label: "Expires today" };
  }
  if (daysLeft <= 60) {
    return {
      status: "soon",
      daysLeft,
      label: `Expires in ${daysLeft}d`,
    };
  }
  return {
    status: "valid",
    daysLeft,
    label: `Valid until ${date.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatShortDate(date?: string | Date | null): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function getPresetByDocType(docType: string): DocTypePreset | undefined {
  return DOCUMENT_TYPE_PRESETS.find(
    (p) => p.name.toLowerCase() === docType.trim().toLowerCase()
  );
}
