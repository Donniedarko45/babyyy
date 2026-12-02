import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { hashSecret } from "./auth";
import { isCloudinaryConfigured } from "./cloudinary";
import { isMongoConfigured } from "./mongodb";
import type {
  AvatarColorId,
  CategoryId,
  DocumentDTO,
  FamilyMemberDTO,
  SharePackDTO,
  StoredFileDTO,
  UserProfile,
} from "./types";

export const DEMO_ACCOUNT = {
  id: "demo-user-001",
  name: "Sharma Family",
  email: "demo@docunest.app",
  password: "demo1234",
  pin: "1234",
  lockedMemberPin: "4321",
};

export interface DemoMemberRecord {
  id: string;
  name: string;
  relation: string;
  avatarColor: AvatarColorId;
  pinHash: string | null;
  isPrimary: boolean;
  createdAt: string;
}

export interface DemoUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  pinHash: string | null;
  privacyBlurDefault: boolean;
  autoLockMinutes: number;
  customTypes: string[];
  members: DemoMemberRecord[];
  createdAt: string;
  updatedAt: string;
}

interface DemoDocumentRecord extends DocumentDTO {
  userId: string;
}

interface DemoPackRecord extends SharePackDTO {
  userId: string;
}

interface DemoStoreData {
  schemaVersion?: number;
  users: DemoUserRecord[];
  documents: DemoDocumentRecord[];
  packs: DemoPackRecord[];
}

const DEMO_SCHEMA_VERSION = 2; // bumped for Family Members support
const VAULT_ROOT = path.join(process.cwd(), ".local-demo-vault");
const STORE_PATH = path.join(VAULT_ROOT, "store.json");
const FILES_DIR = path.join(VAULT_ROOT, "files");

export function isLocalDbMode(): boolean {
  return !isMongoConfigured();
}

export function isLocalFileMode(): boolean {
  return !isCloudinaryConfigured();
}

function ensureDirs() {
  fs.mkdirSync(FILES_DIR, { recursive: true });
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crcBuf]);
}

function createSpecimenCardPng(options: {
  width: number;
  height: number;
  bg: [number, number, number];
  banner: [number, number, number];
  accent: [number, number, number];
  isPortrait?: boolean;
  isBackSide?: boolean;
}): Buffer {
  const { width, height, bg, banner, accent, isPortrait, isBackSide } = options;
  const rgba = Buffer.alloc(width * height * 4);

  const setPixel = (x: number, y: number, r: number, g: number, b: number) => {
    const idx = (y * width + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = 255;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let [r, g, b] = bg;

      if (x < 6 || x >= width - 6 || y < 6 || y >= height - 6) {
        r = Math.max(0, bg[0] - 24);
        g = Math.max(0, bg[1] - 24);
        b = Math.max(0, bg[2] - 24);
      } else if (y < Math.round(height * (isPortrait ? 0.14 : 0.2))) {
        [r, g, b] = banner;
      } else if (y < Math.round(height * (isPortrait ? 0.155 : 0.225))) {
        [r, g, b] = accent;
      } else if (!isPortrait && !isBackSide) {
        const photoX1 = Math.round(width * 0.06);
        const photoX2 = Math.round(width * 0.3);
        const photoY1 = Math.round(height * 0.3);
        const photoY2 = Math.round(height * 0.76);
        if (x >= photoX1 && x <= photoX2 && y >= photoY1 && y <= photoY2) {
          r = Math.max(0, bg[0] - 18);
          g = Math.max(0, bg[1] - 18);
          b = Math.max(0, bg[2] - 16);
          const cx = (photoX1 + photoX2) / 2;
          const cy = photoY1 + (photoY2 - photoY1) * 0.36;
          const headR = (photoX2 - photoX1) * 0.22;
          if ((x - cx) ** 2 + (y - cy) ** 2 <= headR ** 2) {
            [r, g, b] = banner;
          } else if (
            y > photoY1 + (photoY2 - photoY1) * 0.62 &&
            ((x - cx) / ((photoX2 - photoX1) * 0.38)) ** 2 +
              ((y - photoY2) / ((photoY2 - photoY1) * 0.35)) ** 2 <=
              1
          ) {
            [r, g, b] = banner;
          }
        }
        const lx1 = Math.round(width * 0.36);
        const lines = [
          { y1: 0.34, y2: 0.4, x2: 0.84, col: [40, 44, 48] },
          { y1: 0.46, y2: 0.5, x2: 0.72, col: [110, 114, 118] },
          { y1: 0.56, y2: 0.6, x2: 0.78, col: [110, 114, 118] },
          { y1: 0.68, y2: 0.75, x2: 0.88, col: accent },
        ];
        for (const l of lines) {
          if (
            x >= lx1 &&
            x <= Math.round(width * l.x2) &&
            y >= Math.round(height * l.y1) &&
            y <= Math.round(height * l.y2)
          ) {
            [r, g, b] = l.col as [number, number, number];
          }
        }
      } else if (!isPortrait && isBackSide) {
        const qrX1 = Math.round(width * 0.68);
        const qrX2 = Math.round(width * 0.92);
        const qrY1 = Math.round(height * 0.32);
        const qrY2 = Math.round(height * 0.78);
        if (x >= qrX1 && x <= qrX2 && y >= qrY1 && y <= qrY2) {
          const cellX = Math.floor((x - qrX1) / 10);
          const cellY = Math.floor((y - qrY1) / 10);
          const dark = (cellX * 13 + cellY * 7 + cellX * cellY) % 3 === 0;
          [r, g, b] = dark ? [35, 38, 42] : [255, 255, 255];
        }
        const lines = [0.35, 0.45, 0.55, 0.66];
        for (let i = 0; i < lines.length; i++) {
          const y1 = Math.round(height * lines[i]);
          const y2 = y1 + 12;
          const x2 = Math.round(width * (i === 0 ? 0.58 : 0.62));
          if (x >= Math.round(width * 0.08) && x <= x2 && y >= y1 && y <= y2) {
            [r, g, b] = i === 0 ? [45, 48, 52] : [120, 124, 128];
          }
        }
      } else {
        const mX1 = Math.round(width * 0.1);
        const mX2 = Math.round(width * 0.9);
        const rows = [0.24, 0.33, 0.42, 0.51, 0.6, 0.69, 0.78];
        for (let i = 0; i < rows.length; i++) {
          const ry = Math.round(height * rows[i]);
          if (x >= mX1 && x <= mX2 && y >= ry && y <= ry + (i === 0 ? 18 : 11)) {
            [r, g, b] = i === 0 ? banner : [125, 130, 136];
          }
        }
        const sx = Math.round(width * 0.78);
        const sy = Math.round(height * 0.88);
        if ((x - sx) ** 2 + (y - sy) ** 2 <= 26 ** 2) {
          [r, g, b] = accent;
        }
      }

      setPixel(x, y, r, g, b);
    }
  }

  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function writeSpecimenFile(
  userId: string,
  filename: string,
  buf: Buffer,
  label: string,
  order: number,
  width: number,
  height: number
): StoredFileDTO {
  ensureDirs();
  const safeName = `${userId}_${filename}`;
  fs.writeFileSync(path.join(FILES_DIR, safeName), buf);
  return {
    id: crypto.randomUUID().slice(0, 12),
    publicId: `docunest/${userId}/${safeName}`,
    resourceType: "image",
    deliveryType: "local",
    format: "png",
    bytes: buf.length,
    width,
    height,
    label,
    originalName: filename,
    mimeType: "image/png",
    order,
  };
}

let seedPromise: Promise<DemoStoreData> | null = null;

async function createSeedStore(): Promise<DemoStoreData> {
  ensureDirs();
  const now = new Date();
  const isoNow = now.toISOString();
  const in24Days = new Date(now.getTime() + 24 * 24 * 60 * 60 * 1000).toISOString();
  const in45Days = new Date(now.getTime() + 45 * 24 * 60 * 60 * 1000).toISOString();

  const [passwordHash, vaultPinHash, dadPinHash] = await Promise.all([
    hashSecret(DEMO_ACCOUNT.password),
    hashSecret(DEMO_ACCOUNT.pin),
    hashSecret(DEMO_ACCOUNT.lockedMemberPin),
  ]);

  const uId = DEMO_ACCOUNT.id;

  // Family Members under ONE login
  const memAnanyaId = "mem-ananya";
  const memSourabhId = "mem-sourabh";
  const memMomId = "mem-mom";
  const memDadId = "mem-dad";

  const members: DemoMemberRecord[] = [
    {
      id: memAnanyaId,
      name: "Ananya",
      relation: "Self",
      avatarColor: "emerald",
      pinHash: null,
      isPrimary: true,
      createdAt: isoNow,
    },
    {
      id: memSourabhId,
      name: "Sourabh",
      relation: "Partner",
      avatarColor: "indigo",
      pinHash: null,
      isPrimary: false,
      createdAt: isoNow,
    },
    {
      id: memMomId,
      name: "Mom",
      relation: "Mother",
      avatarColor: "rose",
      pinHash: null,
      isPrimary: false,
      createdAt: isoNow,
    },
    {
      id: memDadId,
      name: "Dad",
      relation: "Father",
      avatarColor: "amber",
      pinHash: dadPinHash, // Optional per-member Profile PIN (4321) to demo Netflix-style lock!
      isPrimary: false,
      createdAt: isoNow,
    },
  ];

  // Sample card assets
  const aadhaarFront = writeSpecimenFile(
    uId,
    "ananya_aadhaar_front.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [252, 250, 246],
      banner: [217, 107, 39],
      accent: [30, 132, 73],
    }),
    "Front",
    0,
    640,
    400
  );
  const aadhaarBack = writeSpecimenFile(
    uId,
    "ananya_aadhaar_back.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [252, 250, 246],
      banner: [217, 107, 39],
      accent: [30, 132, 73],
      isBackSide: true,
    }),
    "Back",
    1,
    640,
    400
  );

  const panFront = writeSpecimenFile(
    uId,
    "ananya_pan_front.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [232, 244, 252],
      banner: [34, 96, 158],
      accent: [95, 165, 224],
    }),
    "Front",
    0,
    640,
    400
  );

  const sourabhDlFront = writeSpecimenFile(
    uId,
    "sourabh_dl_front.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [248, 246, 236],
      banner: [45, 92, 82],
      accent: [212, 148, 42],
    }),
    "Front",
    0,
    640,
    400
  );
  const sourabhDlBack = writeSpecimenFile(
    uId,
    "sourabh_dl_back.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [248, 246, 236],
      banner: [45, 92, 82],
      accent: [212, 148, 42],
      isBackSide: true,
    }),
    "Back",
    1,
    640,
    400
  );

  const sourabhPan = writeSpecimenFile(
    uId,
    "sourabh_pan.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [232, 242, 254],
      banner: [42, 84, 164],
      accent: [99, 149, 232],
    }),
    "Front",
    0,
    640,
    400
  );

  const momAadhaarFront = writeSpecimenFile(
    uId,
    "mom_aadhaar_front.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [253, 247, 247],
      banner: [194, 65, 94],
      accent: [30, 132, 73],
    }),
    "Front",
    0,
    640,
    400
  );
  const momAadhaarBack = writeSpecimenFile(
    uId,
    "mom_aadhaar_back.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [253, 247, 247],
      banner: [194, 65, 94],
      accent: [30, 132, 73],
      isBackSide: true,
    }),
    "Back",
    1,
    640,
    400
  );

  const dadPassportBio = writeSpecimenFile(
    uId,
    "dad_passport_bio.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [245, 247, 252],
      banner: [28, 52, 108],
      accent: [198, 152, 54],
    }),
    "Bio Page",
    0,
    640,
    400
  );

  const tenthFile = writeSpecimenFile(
    uId,
    "10th_marksheet.png",
    createSpecimenCardPng({
      width: 520,
      height: 700,
      bg: [252, 251, 245],
      banner: [67, 56, 148],
      accent: [204, 154, 48],
      isPortrait: true,
    }),
    "Marksheet",
    0,
    520,
    700
  );

  const twelfthFile = writeSpecimenFile(
    uId,
    "12th_marksheet.png",
    createSpecimenCardPng({
      width: 520,
      height: 700,
      bg: [247, 251, 249],
      banner: [28, 99, 86],
      accent: [212, 148, 42],
      isPortrait: true,
    }),
    "Marksheet",
    0,
    520,
    700
  );

  const btechFile = writeSpecimenFile(
    uId,
    "btech_marksheet.png",
    createSpecimenCardPng({
      width: 520,
      height: 700,
      bg: [250, 247, 252],
      banner: [108, 46, 118],
      accent: [208, 142, 48],
      isPortrait: true,
    }),
    "Final Semester Marksheet",
    0,
    520,
    700
  );

  const familyInsuranceFile = writeSpecimenFile(
    uId,
    "family_health_insurance.png",
    createSpecimenCardPng({
      width: 640,
      height: 400,
      bg: [246, 252, 250],
      banner: [18, 110, 96],
      accent: [224, 92, 112],
    }),
    "Policy Card",
    0,
    640,
    400
  );

  const docAadhaarId = "demo-doc-aadhaar";
  const docPanId = "demo-doc-pan";
  const docDlId = "demo-doc-dl";
  const docSourabhPanId = "demo-doc-sourabh-pan";
  const docMomAadhaarId = "demo-doc-mom-aadhaar";
  const docDadPassportId = "demo-doc-dad-passport";
  const doc10Id = "demo-doc-10th";
  const doc12Id = "demo-doc-12th";
  const docBtechId = "demo-doc-btech";
  const docFamilyInsId = "demo-doc-family-insurance";

  const documents: DemoDocumentRecord[] = [
    {
      id: docAadhaarId,
      userId: uId,
      memberId: memAnanyaId,
      title: "Aadhaar Card",
      category: "identity",
      docType: "Aadhaar Card",
      documentNumber: "4821 9034 7712",
      holderName: "Ananya Sharma",
      issuer: "UIDAI",
      issueDate: "2018-04-12T00:00:00.000Z",
      expiryDate: null,
      notes: "Original laminated card is inside the home locker top drawer.",
      tags: ["kyc", "govt-id", "original"],
      isPinned: true,
      files: [aadhaarFront, aadhaarBack],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docPanId,
      userId: uId,
      memberId: memAnanyaId,
      title: "PAN Card",
      category: "identity",
      docType: "PAN Card",
      documentNumber: "ABCDE1234F",
      holderName: "Ananya Sharma",
      issuer: "Income Tax Department",
      issueDate: "2020-07-19T00:00:00.000Z",
      expiryDate: null,
      notes: "Linked with Aadhaar and salary bank account.",
      tags: ["kyc", "tax", "bank"],
      isPinned: true,
      files: [panFront],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docDlId,
      userId: uId,
      memberId: memSourabhId,
      title: "Driving License",
      category: "identity",
      docType: "Driving License",
      documentNumber: "DL04 20200048291",
      holderName: "Sourabh Sharma",
      issuer: "Delhi RTO",
      issueDate: "2020-01-15T00:00:00.000Z",
      expiryDate: in24Days,
      notes: "LMV + MCWG — renewal coming up soon!",
      tags: ["travel", "vehicle"],
      isPinned: true,
      files: [sourabhDlFront, sourabhDlBack],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docSourabhPanId,
      userId: uId,
      memberId: memSourabhId,
      title: "PAN Card",
      category: "identity",
      docType: "PAN Card",
      documentNumber: "FGHIJ5678K",
      holderName: "Sourabh Sharma",
      issuer: "Income Tax Department",
      issueDate: "2019-08-11T00:00:00.000Z",
      expiryDate: null,
      notes: "",
      tags: ["kyc", "tax"],
      isPinned: false,
      files: [sourabhPan],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docMomAadhaarId,
      userId: uId,
      memberId: memMomId,
      title: "Aadhaar Card",
      category: "identity",
      docType: "Aadhaar Card",
      documentNumber: "7192 4401 3389",
      holderName: "Sunita Sharma",
      issuer: "UIDAI",
      issueDate: "2016-02-20T00:00:00.000Z",
      expiryDate: null,
      notes: "Needed for hospital visits and bank KYC.",
      tags: ["kyc", "parents"],
      isPinned: false,
      files: [momAadhaarFront, momAadhaarBack],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docDadPassportId,
      userId: uId,
      memberId: memDadId,
      title: "Indian Passport",
      category: "identity",
      docType: "Passport",
      documentNumber: "Z4481920",
      holderName: "Rajesh Sharma",
      issuer: "Passport Seva India",
      issueDate: "2021-03-10T00:00:00.000Z",
      expiryDate: "2031-03-09T00:00:00.000Z",
      notes: "Kept inside Dad's PIN-protected folder (Demo PIN: 4321).",
      tags: ["travel", "international"],
      isPinned: true,
      files: [dadPassportBio],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docFamilyInsId,
      userId: uId,
      memberId: null, // Shared Family document
      title: "Family Floater Health Insurance",
      category: "medical",
      docType: "Health Insurance",
      documentNumber: "POL-FAM-88912034",
      holderName: "Sharma Family (4 Members)",
      issuer: "HDFC ERGO Optima",
      issueDate: "2026-01-15T00:00:00.000Z",
      expiryDate: in45Days,
      notes: "Covers Ananya, Sourabh, Mom & Dad — cashless e-card.",
      tags: ["family", "hospital", "cashless"],
      isPinned: true,
      files: [familyInsuranceFile],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: doc10Id,
      userId: uId,
      memberId: memAnanyaId,
      title: "10th Board Marksheet",
      category: "education",
      docType: "10th Marksheet",
      documentNumber: "CBSE-10-882914",
      holderName: "Ananya Sharma",
      issuer: "CBSE",
      issueDate: "2017-05-28T00:00:00.000Z",
      expiryDate: null,
      notes: "95.4% — original certificate in blue education folder.",
      tags: ["education", "cbse"],
      isPinned: false,
      files: [tenthFile],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: doc12Id,
      userId: uId,
      memberId: memAnanyaId,
      title: "12th Board Marksheet",
      category: "education",
      docType: "12th Marksheet",
      documentNumber: "CBSE-12-991042",
      holderName: "Ananya Sharma",
      issuer: "CBSE",
      issueDate: "2019-05-02T00:00:00.000Z",
      expiryDate: null,
      notes: "PCM + Computer Science.",
      tags: ["education", "cbse"],
      isPinned: false,
      files: [twelfthFile],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: docBtechId,
      userId: uId,
      memberId: memAnanyaId,
      title: "B.Tech CSE Final Marksheet",
      category: "education",
      docType: "B.Tech / Degree Marksheet",
      documentNumber: "20BCS0042",
      holderName: "Ananya Sharma",
      issuer: "University Examination Cell",
      issueDate: "2023-06-18T00:00:00.000Z",
      expiryDate: null,
      notes: "CGPA 8.92 — required for job onboarding.",
      tags: ["btech", "degree", "hr"],
      isPinned: false,
      files: [btechFile],
      deletedAt: null,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const packs: DemoPackRecord[] = [
    {
      id: "demo-pack-job",
      userId: uId,
      name: "Ananya — Job Joining Pack",
      description: "10th, 12th, B.Tech marksheets + PAN & Aadhaar ready for HR",
      color: "indigo",
      documentIds: [docAadhaarId, docPanId, doc10Id, doc12Id, docBtechId],
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: "demo-pack-family-health",
      userId: uId,
      name: "Family Hospital & Travel Pack",
      description: "Family Health Insurance + Aadhaar & DL across family members",
      color: "emerald",
      documentIds: [docFamilyInsId, docAadhaarId, docDlId, docMomAadhaarId],
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const store: DemoStoreData = {
    schemaVersion: DEMO_SCHEMA_VERSION,
    users: [
      {
        id: uId,
        name: DEMO_ACCOUNT.name,
        email: DEMO_ACCOUNT.email,
        passwordHash,
        pinHash: vaultPinHash,
        privacyBlurDefault: false,
        autoLockMinutes: 5,
        customTypes: [],
        members,
        createdAt: isoNow,
        updatedAt: isoNow,
      },
    ],
    documents,
    packs,
  };

  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  return store;
}

async function readStore(): Promise<DemoStoreData> {
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as DemoStoreData;
      if (parsed.schemaVersion === DEMO_SCHEMA_VERSION) {
        return parsed;
      }
    } catch {
      // Recreate if corrupted or old schema version
    }
  }
  if (!seedPromise) {
    seedPromise = createSeedStore().finally(() => {
      seedPromise = null;
    });
  }
  return seedPromise;
}

function writeStore(store: DemoStoreData): void {
  ensureDirs();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

function toMemberDTO(m: DemoMemberRecord): FamilyMemberDTO {
  return {
    id: m.id,
    name: m.name,
    relation: m.relation,
    avatarColor: m.avatarColor,
    hasPin: Boolean(m.pinHash),
    isPrimary: Boolean(m.isPrimary),
    createdAt: m.createdAt,
  };
}

function toUserProfile(u: DemoUserRecord): UserProfile {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    hasPin: Boolean(u.pinHash),
    privacyBlurDefault: u.privacyBlurDefault,
    autoLockMinutes: u.autoLockMinutes,
    customTypes: u.customTypes,
    members: (u.members || []).map(toMemberDTO),
    createdAt: u.createdAt,
  };
}

function toDocDTO(d: DemoDocumentRecord): DocumentDTO {
  const { userId: _unused, ...rest } = d;
  void _unused;
  return rest;
}

function toPackDTO(p: DemoPackRecord): SharePackDTO {
  const { userId: _unused, ...rest } = p;
  void _unused;
  return rest;
}

// --- Local File Storage (when Cloudinary isn't configured) ---

function resolveLocalFilePath(publicId: string): string | null {
  if (!/^docunest\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/.test(publicId)) {
    return null;
  }
  const filename = publicId.split("/")[2];
  const fullPath = path.resolve(FILES_DIR, filename);
  if (!fullPath.startsWith(path.resolve(FILES_DIR) + path.sep)) {
    return null;
  }
  return fullPath;
}

export function saveLocalDemoFile(params: {
  userId: string;
  buffer: Buffer;
  originalName: string;
  mimeType: string;
}): {
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "local";
  format: string;
  bytes: number;
} {
  ensureDirs();
  const isPdf =
    params.mimeType === "application/pdf" ||
    params.originalName.toLowerCase().endsWith(".pdf");
  const extMatch = params.originalName.toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const format = isPdf ? "pdf" : extMatch ? extMatch[1] : "jpg";
  const safeName = `${params.userId}_${crypto.randomUUID().slice(0, 12)}.${format}`;
  fs.writeFileSync(path.join(FILES_DIR, safeName), params.buffer);

  return {
    publicId: `docunest/${params.userId}/${safeName}`,
    resourceType: isPdf ? "raw" : "image",
    deliveryType: "local",
    format,
    bytes: params.buffer.length,
  };
}

export function readLocalDemoFile(publicId: string): Buffer | null {
  const filePath = resolveLocalFilePath(publicId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath);
}

export function deleteLocalDemoFile(publicId: string): void {
  const filePath = resolveLocalFilePath(publicId);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

// --- Local Demo DB Operations ---

export const demoDb = {
  async findUserByEmail(email: string): Promise<DemoUserRecord | null> {
    const store = await readStore();
    return store.users.find((u) => u.email === email.toLowerCase()) || null;
  },

  async findUserById(id: string): Promise<DemoUserRecord | null> {
    const store = await readStore();
    return store.users.find((u) => u.id === id) || null;
  },

  toUserProfile,
  toMemberDTO,

  async createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    pinHash: string | null;
  }): Promise<UserProfile> {
    const store = await readStore();
    const now = new Date().toISOString();
    const rec: DemoUserRecord = {
      id: `local-${crypto.randomUUID().slice(0, 10)}`,
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      pinHash: input.pinHash,
      privacyBlurDefault: true,
      autoLockMinutes: 5,
      customTypes: [],
      members: [
        {
          id: `mem-${crypto.randomUUID().slice(0, 8)}`,
          name: input.name,
          relation: "Self",
          avatarColor: "emerald",
          pinHash: null,
          isPrimary: true,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    store.users.push(rec);
    writeStore(store);
    return toUserProfile(rec);
  },

  async updateUser(
    id: string,
    patch: Partial<
      Pick<
        DemoUserRecord,
        "name" | "privacyBlurDefault" | "autoLockMinutes" | "pinHash" | "customTypes"
      >
    >
  ): Promise<UserProfile | null> {
    const store = await readStore();
    const user = store.users.find((u) => u.id === id);
    if (!user) return null;
    if (patch.name !== undefined) user.name = patch.name;
    if (patch.privacyBlurDefault !== undefined) {
      user.privacyBlurDefault = patch.privacyBlurDefault;
    }
    if (patch.autoLockMinutes !== undefined) {
      user.autoLockMinutes = patch.autoLockMinutes;
    }
    if (patch.pinHash !== undefined) user.pinHash = patch.pinHash;
    if (patch.customTypes !== undefined) user.customTypes = patch.customTypes;
    user.updatedAt = new Date().toISOString();
    writeStore(store);
    return toUserProfile(user);
  },

  // --- Family Member Operations ---

  async addMember(
    userId: string,
    input: {
      name: string;
      relation: string;
      avatarColor: AvatarColorId;
      pinHash: string | null;
    }
  ): Promise<{ member: FamilyMemberDTO; members: FamilyMemberDTO[] } | null> {
    const store = await readStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;

    const rec: DemoMemberRecord = {
      id: `mem-${crypto.randomUUID().slice(0, 8)}`,
      name: input.name,
      relation: input.relation,
      avatarColor: input.avatarColor,
      pinHash: input.pinHash,
      isPrimary: user.members.length === 0,
      createdAt: new Date().toISOString(),
    };
    user.members.push(rec);
    user.updatedAt = new Date().toISOString();
    writeStore(store);
    return {
      member: toMemberDTO(rec),
      members: user.members.map(toMemberDTO),
    };
  },

  async updateMember(
    userId: string,
    memberId: string,
    patch: {
      name?: string;
      relation?: string;
      avatarColor?: AvatarColorId;
      pinHash?: string | null;
    }
  ): Promise<{ member: FamilyMemberDTO; members: FamilyMemberDTO[] } | null> {
    const store = await readStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;
    const member = user.members.find((m) => m.id === memberId);
    if (!member) return null;

    if (patch.name !== undefined) member.name = patch.name;
    if (patch.relation !== undefined) member.relation = patch.relation;
    if (patch.avatarColor !== undefined) member.avatarColor = patch.avatarColor;
    if (patch.pinHash !== undefined) member.pinHash = patch.pinHash;

    user.updatedAt = new Date().toISOString();
    writeStore(store);
    return {
      member: toMemberDTO(member),
      members: user.members.map(toMemberDTO),
    };
  },

  async removeMember(
    userId: string,
    memberId: string
  ): Promise<{ members: FamilyMemberDTO[]; reassignedCount: number } | null> {
    const store = await readStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;
    const member = user.members.find((m) => m.id === memberId);
    if (!member) return null;

    user.members = user.members.filter((m) => m.id !== memberId);
    let reassignedCount = 0;
    for (const doc of store.documents) {
      if (doc.userId === userId && doc.memberId === memberId) {
        doc.memberId = null; // safely moved to Shared Family
        reassignedCount += 1;
      }
    }
    user.updatedAt = new Date().toISOString();
    writeStore(store);
    return {
      members: user.members.map(toMemberDTO),
      reassignedCount,
    };
  },

  // --- Document Operations ---

  async listDocuments(
    userId: string,
    options: {
      trash?: boolean;
      category?: string | null;
      search?: string;
      pinnedOnly?: boolean;
      memberId?: string | null; // "shared" | memberId | undefined
      lockedMemberIds?: Set<string>;
    }
  ): Promise<{ documents: DocumentDTO[]; lockedMemberCounts: Record<string, number> }> {
    const store = await readStore();
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    let mutated = false;

    store.documents = store.documents.filter((d) => {
      if (d.userId === userId && d.deletedAt && new Date(d.deletedAt).getTime() < cutoff) {
        d.files.forEach((f) => deleteLocalDemoFile(f.publicId));
        mutated = true;
        return false;
      }
      return true;
    });
    if (mutated) writeStore(store);

    const lockedSet = options.lockedMemberIds || new Set<string>();
    const lockedMemberCounts: Record<string, number> = {};
    const q = options.search?.trim().toLowerCase() || "";

    const visible: DemoDocumentRecord[] = [];
    for (const d of store.documents) {
      if (d.userId !== userId) continue;
      if (options.trash ? !d.deletedAt : Boolean(d.deletedAt)) continue;

      if (d.memberId && lockedSet.has(d.memberId)) {
        lockedMemberCounts[d.memberId] = (lockedMemberCounts[d.memberId] || 0) + 1;
        continue;
      }

      if (options.memberId === "shared") {
        if (d.memberId !== null) continue;
      } else if (options.memberId && options.memberId !== "all") {
        if (d.memberId !== options.memberId) continue;
      }

      if (!options.trash && options.category && options.category !== "all" && d.category !== options.category) {
        continue;
      }
      if (!options.trash && options.pinnedOnly && !d.isPinned) continue;
      if (q) {
        const hay = [
          d.title,
          d.docType,
          d.documentNumber,
          d.holderName,
          d.issuer,
          d.notes,
          ...d.tags,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      visible.push(d);
    }

    visible.sort((a, b) => {
      if (options.trash) {
        return new Date(b.deletedAt || 0).getTime() - new Date(a.deletedAt || 0).getTime();
      }
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return {
      documents: visible.map(toDocDTO),
      lockedMemberCounts,
    };
  },

  async getDocument(userId: string, docId: string): Promise<DocumentDTO | null> {
    const store = await readStore();
    const doc = store.documents.find((d) => d.id === docId && d.userId === userId);
    return doc ? toDocDTO(doc) : null;
  },

  async createDocument(
    userId: string,
    input: {
      memberId: string | null;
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
      files: Omit<StoredFileDTO, "id">[];
    },
    isPreset: boolean
  ): Promise<{ document: DocumentDTO; customTypes?: string[] }> {
    const store = await readStore();
    const now = new Date().toISOString();
    const doc: DemoDocumentRecord = {
      id: `doc-${crypto.randomUUID().slice(0, 10)}`,
      userId,
      memberId: input.memberId,
      title: input.title,
      category: input.category,
      docType: input.docType,
      documentNumber: input.documentNumber,
      holderName: input.holderName,
      issuer: input.issuer,
      issueDate: input.issueDate,
      expiryDate: input.expiryDate,
      notes: input.notes,
      tags: input.tags,
      isPinned: input.isPinned,
      files: input.files.map((f, idx) => ({
        ...f,
        id: crypto.randomUUID().slice(0, 10),
        order: idx,
      })),
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    store.documents.unshift(doc);

    let customTypes: string[] | undefined;
    if (!isPreset) {
      const user = store.users.find((u) => u.id === userId);
      if (user) {
        const exists = user.customTypes.some(
          (t) => t.toLowerCase() === input.docType.toLowerCase()
        );
        if (!exists && user.customTypes.length < 40) {
          user.customTypes.push(input.docType);
        }
        customTypes = user.customTypes;
      }
    }

    writeStore(store);
    return { document: toDocDTO(doc), customTypes };
  },

  async updateDocument(
    userId: string,
    docId: string,
    patch: {
      memberId?: string | null;
      title?: string;
      category?: CategoryId;
      docType?: string;
      documentNumber?: string;
      holderName?: string;
      issuer?: string;
      issueDate?: string | null;
      expiryDate?: string | null;
      notes?: string;
      tags?: string[];
      isPinned?: boolean;
      files?: Array<Omit<StoredFileDTO, "id"> & { id?: string }>;
      restore?: boolean;
    },
    isPreset: boolean
  ): Promise<{
    document: DocumentDTO;
    removedFiles: StoredFileDTO[];
    customTypes?: string[];
  } | null> {
    const store = await readStore();
    const doc = store.documents.find((d) => d.id === docId && d.userId === userId);
    if (!doc) return null;

    if (patch.restore) doc.deletedAt = null;
    if (patch.memberId !== undefined) doc.memberId = patch.memberId;
    if (patch.title !== undefined) doc.title = patch.title;
    if (patch.category !== undefined) doc.category = patch.category;
    if (patch.docType !== undefined) doc.docType = patch.docType;
    if (patch.documentNumber !== undefined) doc.documentNumber = patch.documentNumber;
    if (patch.holderName !== undefined) doc.holderName = patch.holderName;
    if (patch.issuer !== undefined) doc.issuer = patch.issuer;
    if (patch.issueDate !== undefined) doc.issueDate = patch.issueDate;
    if (patch.expiryDate !== undefined) doc.expiryDate = patch.expiryDate;
    if (patch.notes !== undefined) doc.notes = patch.notes;
    if (patch.tags !== undefined) doc.tags = patch.tags;
    if (patch.isPinned !== undefined) doc.isPinned = patch.isPinned;

    let removedFiles: StoredFileDTO[] = [];
    if (patch.files !== undefined) {
      const incomingIds = new Set(patch.files.map((f) => f.publicId));
      removedFiles = doc.files.filter((old) => !incomingIds.has(old.publicId));
      doc.files = patch.files.map((f, idx) => ({
        ...f,
        id: f.id || crypto.randomUUID().slice(0, 10),
        order: idx,
      }));
    }

    doc.updatedAt = new Date().toISOString();

    let customTypes: string[] | undefined;
    if (patch.docType && !isPreset) {
      const user = store.users.find((u) => u.id === userId);
      if (user) {
        const exists = user.customTypes.some(
          (t) => t.toLowerCase() === patch.docType!.toLowerCase()
        );
        if (!exists && user.customTypes.length < 40) {
          user.customTypes.push(patch.docType);
        }
        customTypes = user.customTypes;
      }
    }

    writeStore(store);
    return { document: toDocDTO(doc), removedFiles, customTypes };
  },

  async deleteDocument(
    userId: string,
    docId: string,
    permanent: boolean
  ): Promise<{
    trashed?: boolean;
    deleted?: boolean;
    document?: DocumentDTO;
    removedFiles?: StoredFileDTO[];
  } | null> {
    const store = await readStore();
    const doc = store.documents.find((d) => d.id === docId && d.userId === userId);
    if (!doc) return null;

    if (!permanent && !doc.deletedAt) {
      doc.deletedAt = new Date().toISOString();
      doc.isPinned = false;
      writeStore(store);
      return { trashed: true, document: toDocDTO(doc) };
    }

    const removedFiles = [...doc.files];
    store.documents = store.documents.filter((d) => !(d.id === docId && d.userId === userId));
    store.packs.forEach((p) => {
      if (p.userId === userId) {
        p.documentIds = p.documentIds.filter((id) => id !== docId);
      }
    });
    writeStore(store);
    return { deleted: true, removedFiles };
  },

  async emptyTrash(
    userId: string,
    lockedMemberIds?: Set<string>
  ): Promise<{ count: number; removedFiles: StoredFileDTO[] }> {
    const store = await readStore();
    const locked = lockedMemberIds || new Set<string>();
    const trashed = store.documents.filter(
      (d) =>
        d.userId === userId &&
        d.deletedAt &&
        !(d.memberId && locked.has(d.memberId))
    );
    const trashedIds = new Set(trashed.map((d) => d.id));
    const removedFiles = trashed.flatMap((d) => d.files);

    store.documents = store.documents.filter((d) => !trashedIds.has(d.id));
    store.packs.forEach((p) => {
      if (p.userId === userId) {
        p.documentIds = p.documentIds.filter((id) => !trashedIds.has(id));
      }
    });
    writeStore(store);
    return { count: trashed.length, removedFiles };
  },

  async listPacks(userId: string): Promise<SharePackDTO[]> {
    const store = await readStore();
    return store.packs
      .filter((p) => p.userId === userId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map(toPackDTO);
  },

  async createPack(
    userId: string,
    input: { name: string; description: string; color: string; documentIds: string[] }
  ): Promise<SharePackDTO> {
    const store = await readStore();
    const ownedActive = new Set(
      store.documents
        .filter((d) => d.userId === userId && !d.deletedAt)
        .map((d) => d.id)
    );
    const now = new Date().toISOString();
    const pack: DemoPackRecord = {
      id: `pack-${crypto.randomUUID().slice(0, 10)}`,
      userId,
      name: input.name,
      description: input.description,
      color: input.color,
      documentIds: input.documentIds.filter((id) => ownedActive.has(id)),
      createdAt: now,
      updatedAt: now,
    };
    store.packs.unshift(pack);
    writeStore(store);
    return toPackDTO(pack);
  },

  async updatePack(
    userId: string,
    packId: string,
    patch: { name?: string; description?: string; color?: string; documentIds?: string[] }
  ): Promise<SharePackDTO | null> {
    const store = await readStore();
    const pack = store.packs.find((p) => p.id === packId && p.userId === userId);
    if (!pack) return null;
    if (patch.name !== undefined) pack.name = patch.name;
    if (patch.description !== undefined) pack.description = patch.description;
    if (patch.color !== undefined) pack.color = patch.color;
    if (patch.documentIds !== undefined) {
      const ownedActive = new Set(
        store.documents
          .filter((d) => d.userId === userId && !d.deletedAt)
          .map((d) => d.id)
      );
      pack.documentIds = patch.documentIds.filter((id) => ownedActive.has(id));
    }
    pack.updatedAt = new Date().toISOString();
    writeStore(store);
    return toPackDTO(pack);
  },

  async deletePack(userId: string, packId: string): Promise<boolean> {
    const store = await readStore();
    const before = store.packs.length;
    store.packs = store.packs.filter((p) => !(p.id === packId && p.userId === userId));
    if (store.packs.length === before) return false;
    writeStore(store);
    return true;
  },
};
