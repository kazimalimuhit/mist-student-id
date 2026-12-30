const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateKeyPair, createQrToken, verifyQrToken } = require("@demo-id/crypto");
const { createApp } = require("../src/app");

describe("Step 5 E2E — Rotating 30s QR, Blocked List Sync, and All 5 Failure Cases", () => {
  let server;
  let baseUrl;
  let tempDir;
  let db;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "demo-student-id-e2e-"));
    const created = createApp({
      dbPath: ":memory:",
      photosDir: path.join(tempDir, "photos"),
      quiet: true,
    });
    db = created.db;

    await new Promise((resolve) => {
      server = created.app.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function loginAndIssuePass(studentId, demoCode) {
    const loginRes = await fetch(`${baseUrl}/api/auth/mock-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, demoCode }),
    });
    assert.equal(loginRes.status, 200);
    const { demoToken } = await loginRes.json();

    const phoneKeys = generateKeyPair();
    const issueRes = await fetch(`${baseUrl}/api/passes/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoToken, devicePublicKey: phoneKeys.publicKey }),
    });
    assert.equal(issueRes.status, 200);
    const { signedPass } = await issueRes.json();
    return { phoneKeys, signedPass };
  }

  async function syncGuard() {
    const res = await fetch(`${baseUrl}/api/guard/sync`);
    assert.equal(res.status, 200);
    return res.json();
  }

  it("rotates QR every 30s (changing signature) and rejects old screenshots (>60s)", async () => {
    const { phoneKeys, signedPass } = await loginAndIssuePass("DEMO-2026-001", "1111");
    const guardCache = await syncGuard();

    const t0 = Math.floor(Date.now() / 1000);
    const qr0 = createQrToken(signedPass, phoneKeys.privateKey, t0);
    const qr30 = createQrToken(signedPass, phoneKeys.privateKey, t0 + 30);

    // QR code changes every 30 seconds
    assert.notEqual(qr0, qr30);
    assert.notEqual(JSON.parse(qr0).deviceSig, JSON.parse(qr30).deviceSig);

    // At t0 + 35s, both qr0 (35s old) and qr30 (5s old) are valid
    assert.equal(
      verifyQrToken(qr0, {
        serverPublicKey: guardCache.serverPublicKey,
        nowSeconds: t0 + 35,
        blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
      }).valid,
      true
    );

    // Failure 1: Old screenshot — at t0 + 75s, qr0 is 75s old (>60s) -> REJECTED
    const oldResult = verifyQrToken(qr0, {
      serverPublicKey: guardCache.serverPublicKey,
      nowSeconds: t0 + 75,
      blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
    });
    assert.equal(oldResult.valid, false);
    assert.equal(oldResult.code, "QR_EXPIRED");
  });

  it("Failure 2: rejects an edited pass (tampered name)", async () => {
    const { phoneKeys, signedPass } = await loginAndIssuePass("DEMO-2026-001", "1111");
    const guardCache = await syncGuard();

    const tamperedPass = {
      ...signedPass,
      payload: { ...signedPass.payload, name: "Alex Rivera (EDITED)" },
    };
    const qr = createQrToken(tamperedPass, phoneKeys.privateKey);
    const res = verifyQrToken(qr, {
      serverPublicKey: guardCache.serverPublicKey,
      blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
    });
    assert.equal(res.valid, false);
    assert.equal(res.code, "INVALID_SERVER_SIGNATURE");
  });

  it("Failure 3: rejects an expired pass (DEMO-2026-004)", async () => {
    const { phoneKeys, signedPass } = await loginAndIssuePass("DEMO-2026-004", "4444");
    const guardCache = await syncGuard();

    const qr = createQrToken(signedPass, phoneKeys.privateKey);
    const res = verifyQrToken(qr, {
      serverPublicKey: guardCache.serverPublicKey,
      blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
    });
    assert.equal(res.valid, false);
    assert.equal(res.code, "PASS_EXPIRED");
  });

  it("Failure 4: live-blocks a student, syncs to guard, rejects offline, then unblocks", async () => {
    const { phoneKeys, signedPass } = await loginAndIssuePass("DEMO-2026-002", "2222");
    const qr = createQrToken(signedPass, phoneKeys.privateKey);

    // Initially valid
    let guardCache = await syncGuard();
    assert.equal(
      verifyQrToken(qr, {
        serverPublicKey: guardCache.serverPublicKey,
        blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
      }).valid,
      true
    );

    // Block on server
    await fetch(`${baseUrl}/api/demo/block`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-002", reason: "DEMO: Lost phone" }),
    });

    // Guard syncs while online, then verifies offline -> STUDENT_BLOCKED
    guardCache = await syncGuard();
    const blockedRes = verifyQrToken(qr, {
      serverPublicKey: guardCache.serverPublicKey,
      blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
    });
    assert.equal(blockedRes.valid, false);
    assert.equal(blockedRes.code, "STUDENT_BLOCKED");

    // Unblock on server & re-sync -> VALID again
    await fetch(`${baseUrl}/api/demo/unblock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-002" }),
    });
    guardCache = await syncGuard();
    assert.equal(
      verifyQrToken(qr, {
        serverPublicKey: guardCache.serverPublicKey,
        blockedStudentIds: guardCache.blocked.map((b) => b.studentId),
      }).valid,
      true
    );
  });

  it("Failure 5: rejects a pass when guard has the wrong server public key", async () => {
    const { phoneKeys, signedPass } = await loginAndIssuePass("DEMO-2026-001", "1111");
    const wrongServerKeys = generateKeyPair();

    const qr = createQrToken(signedPass, phoneKeys.privateKey);
    const res = verifyQrToken(qr, {
      serverPublicKey: wrongServerKeys.publicKey,
    });
    assert.equal(res.valid, false);
    assert.equal(res.code, "INVALID_SERVER_SIGNATURE");
  });
});
