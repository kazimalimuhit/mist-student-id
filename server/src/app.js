const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const cors = require("cors");
const { signPass } = require("@demo-id/crypto");
const { initDatabase } = require("./db");

function createApp(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, "..", "data");
  const dbPath = options.dbPath || path.join(dataDir, "demo.sqlite");
  const photosDir = options.photosDir || path.join(dataDir, "photos");
  const apksDir = options.apksDir || path.join(__dirname, "..", "..", "apks");

  const { db, serverKeys } = initDatabase({ dbPath, photosDir });

  // In-memory mock login sessions (DEMO only, never real credentials)
  const mockSessions = new Map();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  if (!options.quiet) {
    app.use((req, _res, next) => {
      console.log(`[DEMO SERVER] ${req.method} ${req.path}`);
      next();
    });
  }

  // Simple DEMO status page (marked DEMO)
  app.get("/", (_req, res) => {
    const students = db
      .prepare(
        `SELECT s.student_id, s.name, s.department, s.demo_code, s.default_expired,
                CASE WHEN b.student_id IS NOT NULL THEN 1 ELSE 0 END AS is_blocked
         FROM students s
         LEFT JOIN blocked_students b ON b.student_id = s.student_id
         ORDER BY s.student_id`
      )
      .all();

    const rowsHtml = students
      .map(
        (s) => `
      <tr>
        <td><img src="/api/photos/${s.student_id}" width="40" height="40" style="border-radius:6px;vertical-align:middle;" /></td>
        <td><code>${s.student_id}</code></td>
        <td>${s.name}</td>
        <td>${s.department}</td>
        <td><code>${s.demo_code}</code></td>
        <td><strong>${s.is_blocked ? "BLOCKED" : s.default_expired ? "EXPIRED BY DEFAULT" : "ACTIVE"}</strong></td>
        <td>
          <button onclick="toggleBlock('${s.student_id}', ${s.is_blocked ? "true" : "false"})"
            style="padding:5px 10px;border:none;border-radius:6px;cursor:pointer;font-weight:700;color:#fff;background:${s.is_blocked ? "#16a34a" : "#dc2626"}">
            ${s.is_blocked ? "Unblock" : "Block"}
          </button>
        </td>
      </tr>`
      )
      .join("");

    res.type("html").send(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>DEMO — Offline Student ID Server</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 900px; margin: 24px auto; padding: 0 16px; color: #0f172a; }
    .banner { background: #f59e0b; color: #111827; font-weight: 800; padding: 10px 14px; border-radius: 8px; margin-bottom: 18px; }
    .downloads { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0 24px; }
    .dl-btn { display: inline-block; background: #141413; color: #fff; text-decoration: none; font-weight: 700; padding: 12px 18px; border-radius: 10px; }
    .dl-btn.secondary { background: #1e4d3b; }
    table { border-collapse: collapse; width: 100%; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; }
  </style>
</head>
<body>
  <div class="banner">DEMO ONLY — Fake students & mock login. Not connected to any real university portal.</div>
  <h1>DEMO Student ID Server</h1>
  <div class="downloads">
    <a class="dl-btn" href="/download/student-app.apk">Download Student App (APK)</a>
    <a class="dl-btn secondary" href="/download/guard-app.apk">Download Guard App (APK)</a>
  </div>
  <p><strong>Server Ed25519 Public Key:</strong><br/><code>${serverKeys.publicKey}</code></p>
  <h2>Seeded Fake Students (Click Block/Unblock, then re-sync Guard App)</h2>
  <table>
    <thead>
      <tr><th>Photo</th><th>Student ID</th><th>Name</th><th>Department</th><th>Mock Code</th><th>Status</th><th>Action</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <script>
    async function toggleBlock(studentId, currentlyBlocked) {
      const endpoint = currentlyBlocked ? "/api/demo/unblock" : "/api/demo/block";
      await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, reason: "DEMO: Blocked from server dashboard" })
      });
      location.reload();
    }
  </script>
</body>
</html>`);
  });

  // Public APK downloads (supports optional external URLs via env vars or local apks/ folder)
  const apkRoutes = [
    { route: "/download/student-app.apk", filename: "student-app.apk", envVar: "STUDENT_APK_URL" },
    { route: "/download/guard-app.apk", filename: "guard-app.apk", envVar: "GUARD_APK_URL" },
  ];
  for (const { route, filename, envVar } of apkRoutes) {
    app.get(route, (_req, res) => {
      const externalUrl = process.env[envVar]?.trim();
      if (externalUrl) {
        return res.redirect(302, externalUrl);
      }
      const apkPath = path.join(apksDir, filename);
      if (!fs.existsSync(apkPath)) {
        return res.status(404).json({ demo: true, error: `${filename} not available on server` });
      }
      res.download(path.resolve(apkPath), filename);
    });
  }

  // Health & public key
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      demo: true,
      serverPublicKey: serverKeys.publicKey,
      serverTime: Math.floor(Date.now() / 1000),
    });
  });

  app.get("/api/public-key", (_req, res) => {
    res.json({
      demo: true,
      serverPublicKey: serverKeys.publicKey,
    });
  });

  // List fake students for the mock login picker
  app.get("/api/demo/students", (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.student_id, s.name, s.department, s.demo_code, s.default_expired,
                b.reason AS block_reason
         FROM students s
         LEFT JOIN blocked_students b ON b.student_id = s.student_id
         ORDER BY s.student_id`
      )
      .all();

    res.json({
      demo: true,
      students: rows.map((r) => ({
        studentId: r.student_id,
        name: r.name,
        department: r.department,
        demoCode: r.demo_code,
        defaultExpired: Boolean(r.default_expired),
        isBlocked: Boolean(r.block_reason),
        blockReason: r.block_reason || null,
        photoUrl: `/api/photos/${r.student_id}`,
      })),
    });
  });

  // Mock login (fake students + 4-digit demo code only)
  app.post("/api/auth/mock-login", (req, res) => {
    const { studentId, demoCode } = req.body || {};
    if (typeof studentId !== "string" || typeof demoCode !== "string") {
      return res.status(400).json({
        demo: true,
        error: "studentId and demoCode are required",
      });
    }

    const student = db
      .prepare(
        "SELECT student_id, name, department, demo_code, default_expired FROM students WHERE student_id = ?"
      )
      .get(studentId.trim());

    if (!student || student.demo_code !== demoCode.trim()) {
      return res.status(401).json({
        demo: true,
        error: "Invalid DEMO student ID or mock code",
      });
    }

    const demoToken = crypto.randomBytes(24).toString("hex");
    mockSessions.set(demoToken, {
      studentId: student.student_id,
      createdAt: Math.floor(Date.now() / 1000),
    });

    res.json({
      demo: true,
      demoToken,
      student: {
        studentId: student.student_id,
        name: student.name,
        department: student.department,
        defaultExpired: Boolean(student.default_expired),
        photoUrl: `/api/photos/${student.student_id}`,
      },
    });
  });

  // Issue an Ed25519-signed pass bound to the student phone's public key
  app.post("/api/passes/issue", (req, res) => {
    const { demoToken, devicePublicKey, forceExpired } = req.body || {};

    if (typeof demoToken !== "string" || !mockSessions.has(demoToken)) {
      return res.status(401).json({
        demo: true,
        error: "Valid mock login demoToken is required",
      });
    }
    if (typeof devicePublicKey !== "string" || devicePublicKey.trim().length < 32) {
      return res.status(400).json({
        demo: true,
        error: "Valid Ed25519 devicePublicKey (base64url) is required",
      });
    }

    const session = mockSessions.get(demoToken);
    const student = db
      .prepare("SELECT student_id, name, default_expired FROM students WHERE student_id = ?")
      .get(session.studentId);

    if (!student) {
      return res.status(404).json({ demo: true, error: "Fake student not found" });
    }

    const now = Math.floor(Date.now() / 1000);
    const shouldExpire = Boolean(forceExpired) || Boolean(student.default_expired);
    const issuedAt = shouldExpire ? now - 90 * 24 * 60 * 60 : now;
    const expiresAt = shouldExpire ? now - 60 : now + 180 * 24 * 60 * 60; // expired 60s ago OR valid 180 days

    const signedPass = signPass(
      {
        studentId: student.student_id,
        name: student.name,
        devicePublicKey: devicePublicKey.trim(),
        issuedAt,
        expiresAt,
      },
      serverKeys.privateKey
    );

    db.prepare(
      `INSERT INTO issued_passes (student_id, device_public_key, issued_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(student.student_id, devicePublicKey.trim(), issuedAt, expiresAt, now);

    res.json({
      demo: true,
      signedPass,
      serverPublicKey: serverKeys.publicKey,
    });
  });

  // Serve student photo PNG
  app.get("/api/photos/:studentId", (req, res) => {
    const student = db
      .prepare("SELECT photo_filename FROM students WHERE student_id = ?")
      .get(req.params.studentId);

    if (!student) {
      return res.status(404).json({ demo: true, error: "Photo not found" });
    }

    const filePath = path.join(photosDir, student.photo_filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ demo: true, error: "Photo file missing" });
    }

    res.type("image/png").sendFile(path.resolve(filePath));
  });

  // Blocked list endpoint
  app.get("/api/blocked", (_req, res) => {
    const rows = db
      .prepare("SELECT student_id, reason, blocked_at FROM blocked_students ORDER BY student_id")
      .all();

    res.json({
      demo: true,
      updatedAt: Math.floor(Date.now() / 1000),
      blocked: rows.map((r) => ({
        studentId: r.student_id,
        reason: r.reason,
        blockedAt: r.blocked_at,
      })),
    });
  });

  // Guard app full offline sync bundle (server public key + blocked list + student photo catalog)
  app.get("/api/guard/sync", (_req, res) => {
    const blockedRows = db
      .prepare("SELECT student_id, reason, blocked_at FROM blocked_students ORDER BY student_id")
      .all();
    const studentRows = db
      .prepare("SELECT student_id, name, department FROM students ORDER BY student_id")
      .all();

    res.json({
      demo: true,
      syncedAt: Math.floor(Date.now() / 1000),
      serverPublicKey: serverKeys.publicKey,
      blocked: blockedRows.map((r) => ({
        studentId: r.student_id,
        reason: r.reason,
        blockedAt: r.blocked_at,
      })),
      students: studentRows.map((s) => ({
        studentId: s.student_id,
        name: s.name,
        department: s.department,
        photoUrl: `/api/photos/${s.student_id}`,
      })),
    });
  });

  // DEMO admin endpoints to toggle blocked status for live testing
  app.post("/api/demo/block", (req, res) => {
    const { studentId, reason = "DEMO: Blocked by gate administrator" } = req.body || {};
    if (typeof studentId !== "string") {
      return res.status(400).json({ demo: true, error: "studentId is required" });
    }
    const student = db
      .prepare("SELECT student_id FROM students WHERE student_id = ?")
      .get(studentId.trim());
    if (!student) {
      return res.status(404).json({ demo: true, error: "Fake student not found" });
    }

    const now = Math.floor(Date.now() / 1000);
    db.prepare(
      `INSERT INTO blocked_students (student_id, reason, blocked_at)
       VALUES (?, ?, ?)
       ON CONFLICT(student_id) DO UPDATE SET reason = excluded.reason, blocked_at = excluded.blocked_at`
    ).run(student.student_id, reason, now);

    res.json({ demo: true, blocked: true, studentId: student.student_id, reason });
  });

  app.post("/api/demo/unblock", (req, res) => {
    const { studentId } = req.body || {};
    if (typeof studentId !== "string") {
      return res.status(400).json({ demo: true, error: "studentId is required" });
    }
    db.prepare("DELETE FROM blocked_students WHERE student_id = ?").run(studentId.trim());
    res.json({ demo: true, blocked: false, studentId: studentId.trim() });
  });

  return { app, db, serverKeys };
}

module.exports = { createApp };
