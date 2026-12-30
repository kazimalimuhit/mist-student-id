const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { generateKeyPair } = require("@demo-id/crypto");
const { generateDemoAvatarPng } = require("./avatar");

const FAKE_STUDENTS = [
  {
    studentId: "DEMO-2026-001",
    name: "Alex Rivera",
    department: "Computer Science",
    demoCode: "1111",
    avatarColor: "#2563EB",
    defaultExpired: 0,
  },
  {
    studentId: "DEMO-2026-002",
    name: "Samira Khan",
    department: "Electrical Engineering",
    demoCode: "2222",
    avatarColor: "#0D9488",
    defaultExpired: 0,
  },
  {
    studentId: "DEMO-2026-003",
    name: "Jordan Lee",
    department: "Mechanical Engineering",
    demoCode: "3333",
    avatarColor: "#7C3AED",
    defaultExpired: 0,
  },
  {
    studentId: "DEMO-2026-004",
    name: "Priya Patel",
    department: "Architecture",
    demoCode: "4444",
    avatarColor: "#DB2777",
    defaultExpired: 1, // Issues an already-expired pass by default for testing
  },
];

function initDatabase({ dbPath, photosDir }) {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  fs.mkdirSync(photosDir, { recursive: true });

  const db = new DatabaseSync(dbPath);

  db.exec(`
    CREATE TABLE IF NOT EXISTS server_keys (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      public_key TEXT NOT NULL,
      private_key TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      student_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      department TEXT NOT NULL,
      demo_code TEXT NOT NULL,
      avatar_color TEXT NOT NULL,
      photo_filename TEXT NOT NULL,
      default_expired INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS blocked_students (
      student_id TEXT PRIMARY KEY,
      reason TEXT NOT NULL,
      blocked_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issued_passes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id TEXT NOT NULL,
      device_public_key TEXT NOT NULL,
      issued_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  // Ensure persistent server Ed25519 key pair.
  // In cloud hosting with ephemeral disks (e.g. Render free tier), pin keys via
  // SERVER_PUBLIC_KEY and SERVER_PRIVATE_KEY env vars so restarts don't invalidate issued passes.
  const envPub = dbPath !== ":memory:" ? process.env.SERVER_PUBLIC_KEY?.trim() : "";
  const envPriv = dbPath !== ":memory:" ? process.env.SERVER_PRIVATE_KEY?.trim() : "";

  let keyRow = db.prepare("SELECT public_key, private_key FROM server_keys WHERE id = 1").get();
  if (envPub && envPriv) {
    const now = Math.floor(Date.now() / 1000);
    db.prepare(
      `INSERT INTO server_keys (id, public_key, private_key, created_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET public_key = excluded.public_key, private_key = excluded.private_key`
    ).run(envPub, envPriv, now);
    keyRow = { public_key: envPub, private_key: envPriv };
  } else if (!keyRow) {
    const kp = generateKeyPair();
    const now = Math.floor(Date.now() / 1000);
    db.prepare(
      "INSERT INTO server_keys (id, public_key, private_key, created_at) VALUES (1, ?, ?, ?)"
    ).run(kp.publicKey, kp.privateKey, now);
    keyRow = { public_key: kp.publicKey, private_key: kp.privateKey };
  }

  // Seed fake students if table is empty
  const countRow = db.prepare("SELECT COUNT(*) AS count FROM students").get();
  if (countRow.count === 0) {
    const insertStudent = db.prepare(`
      INSERT INTO students (
        student_id, name, department, demo_code, avatar_color, photo_filename, default_expired
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    for (const s of FAKE_STUDENTS) {
      const filename = `${s.studentId}.png`;
      insertStudent.run(
        s.studentId,
        s.name,
        s.department,
        s.demoCode,
        s.avatarColor,
        filename,
        s.defaultExpired
      );
    }

    // Pre-block DEMO-2026-003 so the blocked-student failure case works out of the box
    const now = Math.floor(Date.now() / 1000);
    db.prepare(
      "INSERT OR IGNORE INTO blocked_students (student_id, reason, blocked_at) VALUES (?, ?, ?)"
    ).run("DEMO-2026-003", "DEMO: Reported lost phone / revoked pass", now);
  }

  // Ensure placeholder PNG photos exist on disk for every seeded student
  const students = db.prepare("SELECT student_id, avatar_color, photo_filename FROM students").all();
  for (const s of students) {
    const filePath = path.join(photosDir, s.photo_filename);
    if (!fs.existsSync(filePath)) {
      const png = generateDemoAvatarPng(s.avatar_color);
      fs.writeFileSync(filePath, png);
    }
  }

  return {
    db,
    serverKeys: {
      publicKey: keyRow.public_key,
      privateKey: keyRow.private_key,
    },
  };
}

module.exports = { initDatabase, FAKE_STUDENTS };
