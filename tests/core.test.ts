import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createSessionToken,
  hashSecret,
  verifySecret,
  verifySessionToken,
} from "../src/lib/auth";
import {
  generateSignedUploadParams,
  getSignedAssetUrl,
} from "../src/lib/cloudinary";
import {
  formatBytes,
  getExpiryStatus,
  getPresetByDocType,
  maskDocumentNumber,
} from "../src/lib/constants";
import {
  createDocumentSchema,
  createMemberSchema,
  createSharePackSchema,
  registerSchema,
  updateDocumentSchema,
  updateMemberSchema,
} from "../src/lib/validators";
import { getLockedMemberIdSet, isMemberLocked } from "../src/lib/familyAccess";

describe("Auth helpers", () => {
  it("hashes and verifies passwords and PINs", async () => {
    const hash = await hashSecret("MyStrongPass123");
    assert.equal(await verifySecret("MyStrongPass123", hash), true);
    assert.equal(await verifySecret("WrongPass", hash), false);

    const pinHash = await hashSecret("2468");
    assert.equal(await verifySecret("2468", pinHash), true);
    assert.equal(await verifySecret("0000", pinHash), false);
  });

  it("creates and verifies JWT session tokens", async () => {
    const token = await createSessionToken({
      userId: "507f1f77bcf86cd799439011",
      email: "darling@example.com",
    });
    const decoded = await verifySessionToken(token);
    assert.deepEqual(decoded, {
      userId: "507f1f77bcf86cd799439011",
      email: "darling@example.com",
    });
    assert.equal(await verifySessionToken("invalid.token.value"), null);
  });
});

describe("Document helpers", () => {
  it("masks document numbers while keeping the last 4 characters visible", () => {
    assert.equal(maskDocumentNumber("1234 5678 9012"), "•••• •••• 9012");
    assert.equal(maskDocumentNumber("ABCDE1234F"), "••••••234F");
    assert.equal(maskDocumentNumber("123"), "•••");
    assert.equal(maskDocumentNumber(""), "");
  });

  it("calculates expiry statuses accurately", () => {
    const yesterday = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
    const in200Days = new Date(Date.now() + 200 * 24 * 60 * 60 * 1000);

    assert.equal(getExpiryStatus(yesterday).status, "expired");
    assert.equal(getExpiryStatus(in15Days).status, "soon");
    assert.equal(getExpiryStatus(in200Days).status, "valid");
    assert.equal(getExpiryStatus(null).status, "none");
  });

  it("formats byte sizes and resolves presets", () => {
    assert.equal(formatBytes(0), "0 B");
    assert.equal(formatBytes(1536), "1.5 KB");
    assert.equal(formatBytes(2 * 1024 * 1024), "2.0 MB");

    const pan = getPresetByDocType("PAN Card");
    assert.equal(pan?.category, "identity");
    assert.deepEqual(pan?.suggestedLabels, ["Front", "Back"]);

    const btech = getPresetByDocType("B.Tech / Degree Marksheet");
    assert.equal(btech?.category, "education");
  });
});

describe("Zod validators", () => {
  it("validates register input including optional PIN", () => {
    const ok = registerSchema.parse({
      name: "Ananya",
      email: "Ananya@Example.com",
      password: "secretpassword",
      pin: "1234",
    });
    assert.equal(ok.email, "ananya@example.com");

    assert.throws(() =>
      registerSchema.parse({
        name: "Ananya",
        email: "bad-email",
        password: "short",
      })
    );
  });

  it("validates document creation & updates with custom types and multi-side files", () => {
    const doc = createDocumentSchema.parse({
      title: "My Custom University Diploma",
      category: "education",
      docType: "Postgrad Diploma",
      documentNumber: "PGD-2026-01",
      files: [
        {
          publicId: "docunest/user1/file1",
          resourceType: "image",
          deliveryType: "authenticated",
          format: "jpg",
          bytes: 204800,
          label: "Front",
          originalName: "front.jpg",
          mimeType: "image/jpeg",
          order: 0,
        },
        {
          publicId: "docunest/user1/file2",
          resourceType: "image",
          deliveryType: "authenticated",
          format: "jpg",
          bytes: 198400,
          label: "Back",
          originalName: "back.jpg",
          mimeType: "image/jpeg",
          order: 1,
        },
      ],
    });
    assert.equal(doc.files.length, 2);

    const patch = updateDocumentSchema.parse({
      title: "Renamed Title",
      docType: "B.Tech / Degree Marksheet",
    });
    assert.equal(patch.title, "Renamed Title");

    const pack = createSharePackSchema.parse({
      name: "Job Joining Pack",
      documentIds: ["507f1f77bcf86cd799439011"],
    });
    assert.equal(pack.color, "emerald");
  });
});

describe("Cloudinary signed private storage", () => {
  it("generates authenticated upload signatures and signed download URLs", () => {
    process.env.CLOUDINARY_CLOUD_NAME = "demo-vault";
    process.env.CLOUDINARY_API_KEY = "1234567890";
    process.env.CLOUDINARY_API_SECRET = "test_secret_value_for_signing";

    const imgParams = generateSignedUploadParams("user123", "image", "mem-ananya");
    assert.equal(imgParams.type, "authenticated");
    assert.equal(imgParams.folder, "docunest/user123/mem-ananya");
    assert.equal(
      imgParams.uploadUrl,
      "https://api.cloudinary.com/v1_1/demo-vault/image/upload"
    );
    assert.ok(imgParams.signature.length >= 20);

    const sharedParams = generateSignedUploadParams("user123", "raw", null);
    assert.equal(sharedParams.folder, "docunest/user123/shared");
    assert.equal(
      sharedParams.uploadUrl,
      "https://api.cloudinary.com/v1_1/demo-vault/raw/upload"
    );

    const signedImg = getSignedAssetUrl({
      publicId: "docunest/user123/aadhaar_front",
      resourceType: "image",
      deliveryType: "authenticated",
      format: "jpg",
    });
    assert.ok(signedImg.includes("api.cloudinary.com/v1_1/demo-vault/image/download"));
    assert.ok(signedImg.includes("signature="));

    const signedPdf = getSignedAssetUrl({
      publicId: "docunest/user123/marksheet.pdf",
      resourceType: "raw",
      deliveryType: "authenticated",
      format: "pdf",
    });
    assert.ok(signedPdf.includes("api.cloudinary.com/v1_1/demo-vault/raw/download"));
    assert.ok(signedPdf.includes("signature="));
  });
});

describe("Family Profiles & Local Demo Store", () => {
  it("validates member schemas and enforces per-member PIN lock checks", () => {
    const m = createMemberSchema.parse({
      name: "Mom",
      relation: "Mother",
      avatarColor: "rose",
      pin: "4321",
    });
    assert.equal(m.avatarColor, "rose");

    const upd = updateMemberSchema.parse({ name: "Mummy", newPin: null, currentSecret: "4321" });
    assert.equal(upd.newPin, null);

    const locks = [
      { id: "m1", hasPin: false },
      { id: "m2", hasPin: true },
    ];
    assert.equal(isMemberLocked(locks, [], null), false); // Shared is never locked
    assert.equal(isMemberLocked(locks, [], "m1"), false);
    assert.equal(isMemberLocked(locks, [], "m2"), true);
    assert.equal(isMemberLocked(locks, ["m2"], "m2"), false);
    assert.deepEqual(Array.from(getLockedMemberIdSet(locks, [])), ["m2"]);
  });

  it("seeds demo family vault with 4 members, Shared docs, and hides PIN-locked member docs until unlocked", async () => {
    const { DEMO_ACCOUNT, demoDb, readLocalDemoFile } = await import("../src/lib/demoStore");
    const user = await demoDb.findUserByEmail(DEMO_ACCOUNT.email);
    assert.ok(user);
    assert.equal(user.email, "demo@docunest.app");
    assert.equal(user.members.length, 4);
    assert.equal(await verifySecret(DEMO_ACCOUNT.password, user.passwordHash), true);
    assert.ok(user.pinHash);
    assert.equal(await verifySecret(DEMO_ACCOUNT.pin, user.pinHash), true);

    const dad = user.members.find((m) => m.name === "Dad");
    assert.ok(dad?.pinHash);
    assert.equal(await verifySecret(DEMO_ACCOUNT.lockedMemberPin, dad.pinHash), true);

    // Locked query: Dad's Passport hidden, counted in lockedMemberCounts
    const lockedRes = await demoDb.listDocuments(user.id, {
      lockedMemberIds: new Set([dad.id]),
    });
    assert.equal(lockedRes.lockedMemberCounts[dad.id], 1);
    assert.equal(
      lockedRes.documents.some((d) => d.memberId === dad.id),
      false
    );
    // Shared Family document exists
    assert.equal(
      lockedRes.documents.some((d) => d.memberId === null),
      true
    );

    // Unlocked query: Dad's Passport now visible
    const unlockedRes = await demoDb.listDocuments(user.id, {
      lockedMemberIds: new Set(),
    });
    assert.equal(
      unlockedRes.documents.some((d) => d.memberId === dad.id && d.docType === "Passport"),
      true
    );

    const aadhaar = unlockedRes.documents.find((d) => d.id === "demo-doc-aadhaar");
    assert.ok(aadhaar);
    assert.equal(aadhaar.files.length, 2);
    const bytes = readLocalDemoFile(aadhaar.files[0].publicId);
    assert.ok(bytes && bytes.length > 100);
    assert.deepEqual(Array.from(bytes.subarray(0, 4)), [137, 80, 78, 71]);

    const packs = await demoDb.listPacks(user.id);
    assert.ok(packs.length >= 2);
  });
});
