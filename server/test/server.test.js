const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateKeyPair, createQrToken, verifyQrToken } = require("@demo-id/crypto");
const { createApp } = require("../src/app");

describe("DEMO Student ID Server (Node.js + SQLite)", () => {
  let server;
  let baseUrl;
  let tempDir;
  let db;

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "demo-student-id-server-"));
    const created = createApp({
      dbPath: ":memory:",
      photosDir: path.join(tempDir, "photos"),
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

  it("serves health, server public key, and seeded fake students", async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.demo, true);
    assert.equal(typeof health.serverPublicKey, "string");

    const studentsRes = await fetch(`${baseUrl}/api/demo/students`);
    assert.equal(studentsRes.status, 200);
    const { students } = await studentsRes.json();
    assert.equal(students.length, 4);
    assert.equal(students[0].studentId, "DEMO-2026-001");
  });

  it("completes mock login, issues a signed pass, and verifies QR offline", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/mock-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-001", demoCode: "1111" }),
    });
    assert.equal(loginRes.status, 200);
    const login = await loginRes.json();
    assert.equal(login.demo, true);
    assert.ok(login.demoToken);

    // Student phone generates its own key pair
    const phoneKeys = generateKeyPair();

    const issueRes = await fetch(`${baseUrl}/api/passes/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        demoToken: login.demoToken,
        devicePublicKey: phoneKeys.publicKey,
      }),
    });
    assert.equal(issueRes.status, 200);
    const { signedPass, serverPublicKey } = await issueRes.json();

    // Student phone creates QR token, guard verifies completely offline
    const qrToken = createQrToken(signedPass, phoneKeys.privateKey);
    const result = verifyQrToken(qrToken, { serverPublicKey });

    assert.equal(result.valid, true);
    assert.equal(result.code, "VALID");
    assert.equal(result.student.studentId, "DEMO-2026-001");
    assert.equal(result.student.name, "Alex Rivera");
  });

  it("rejects invalid mock login code", async () => {
    const res = await fetch(`${baseUrl}/api/auth/mock-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-001", demoCode: "9999" }),
    });
    assert.equal(res.status, 401);
  });

  it("serves real PNG student photos", async () => {
    const res = await fetch(`${baseUrl}/api/photos/DEMO-2026-001`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    const bytes = new Uint8Array(await res.arrayBuffer());
    // PNG magic header: 89 50 4E 47
    assert.deepEqual(Array.from(bytes.slice(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
  });

  it("issues an expired pass for DEMO-2026-004 which fails offline verification", async () => {
    const loginRes = await fetch(`${baseUrl}/api/auth/mock-login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-004", demoCode: "4444" }),
    });
    const { demoToken } = await loginRes.json();
    const phoneKeys = generateKeyPair();

    const issueRes = await fetch(`${baseUrl}/api/passes/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoToken, devicePublicKey: phoneKeys.publicKey }),
    });
    const { signedPass, serverPublicKey } = await issueRes.json();

    const qrToken = createQrToken(signedPass, phoneKeys.privateKey);
    const result = verifyQrToken(qrToken, { serverPublicKey });

    assert.equal(result.valid, false);
    assert.equal(result.code, "PASS_EXPIRED");
  });

  it("syncs blocked list to guard app and supports live block/unblock", async () => {
    // Initial sync should include DEMO-2026-003 as blocked
    const sync1 = await (await fetch(`${baseUrl}/api/guard/sync`)).json();
    assert.equal(sync1.demo, true);
    assert.ok(sync1.blocked.some((b) => b.studentId === "DEMO-2026-003"));

    // Block DEMO-2026-002
    const blockRes = await fetch(`${baseUrl}/api/demo/block`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-002", reason: "DEMO test block" }),
    });
    assert.equal(blockRes.status, 200);

    const sync2 = await (await fetch(`${baseUrl}/api/guard/sync`)).json();
    const blockedIds = sync2.blocked.map((b) => b.studentId);
    assert.ok(blockedIds.includes("DEMO-2026-002"));

    // Issue pass for DEMO-2026-002 and verify offline with synced blocked list -> STUDENT_BLOCKED
    const login = await (
      await fetch(`${baseUrl}/api/auth/mock-login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: "DEMO-2026-002", demoCode: "2222" }),
      })
    ).json();
    const phoneKeys = generateKeyPair();
    const { signedPass } = await (
      await fetch(`${baseUrl}/api/passes/issue`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoToken: login.demoToken, devicePublicKey: phoneKeys.publicKey }),
      })
    ).json();

    const qrToken = createQrToken(signedPass, phoneKeys.privateKey);
    const verifyRes = verifyQrToken(qrToken, {
      serverPublicKey: sync2.serverPublicKey,
      blockedStudentIds: blockedIds,
    });
    assert.equal(verifyRes.valid, false);
    assert.equal(verifyRes.code, "STUDENT_BLOCKED");

    // Unblock DEMO-2026-002
    await fetch(`${baseUrl}/api/demo/unblock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId: "DEMO-2026-002" }),
    });
    const sync3 = await (await fetch(`${baseUrl}/api/guard/sync`)).json();
    assert.ok(!sync3.blocked.some((b) => b.studentId === "DEMO-2026-002"));
  });
});
