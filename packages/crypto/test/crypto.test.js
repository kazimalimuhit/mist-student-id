const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  generateKeyPair,
  publicKeyFromPrivateKey,
  signPass,
  createQrToken,
  verifyQrToken,
} = require("../src/index");

describe("DEMO Student ID — Ed25519 Signing & Offline Verification", () => {
  const NOW = 1798500000; // fixed test clock (Unix seconds)
  const ONE_DAY = 24 * 60 * 60;

  function makeFixture() {
    const serverKeys = generateKeyPair();
    const studentDeviceKeys = generateKeyPair();

    const signedPass = signPass(
      {
        studentId: "DEMO-2026-001",
        name: "Alex Rivera",
        devicePublicKey: studentDeviceKeys.publicKey,
        issuedAt: NOW - ONE_DAY,
        expiresAt: NOW + 30 * ONE_DAY,
      },
      serverKeys.privateKey
    );

    return { serverKeys, studentDeviceKeys, signedPass };
  }

  it("derives the same public key from the private key seed", () => {
    const kp = generateKeyPair();
    assert.equal(publicKeyFromPrivateKey(kp.privateKey), kp.publicKey);
  });

  it("accepts a valid, fresh QR code offline", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();
    const qrToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW - 10);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
      blockedStudentIds: ["DEMO-2026-999"],
    });

    assert.equal(result.valid, true);
    assert.equal(result.code, "VALID");
    assert.equal(result.student.studentId, "DEMO-2026-001");
    assert.equal(result.student.name, "Alex Rivera");
    assert.equal(result.qrTimestamp, NOW - 10);
  });

  it("FAILURE CASE 1 — rejects an old screenshot (QR code older than 60 seconds)", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();
    const qrToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW - 61);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "QR_EXPIRED");
  });

  it("FAILURE CASE 2 — rejects an edited pass (tampered name, ID, or expiry)", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();

    // Attacker edits the name on the pass and re-signs the QR with their phone key
    const editedPass = {
      ...signedPass,
      payload: {
        ...signedPass.payload,
        name: "Mallory Hacker",
      },
    };
    const qrToken = createQrToken(editedPass, studentDeviceKeys.privateKey, NOW);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "INVALID_SERVER_SIGNATURE");
  });

  it("FAILURE CASE 3 — rejects an expired pass even with a fresh QR code", () => {
    const serverKeys = generateKeyPair();
    const studentDeviceKeys = generateKeyPair();

    const expiredPass = signPass(
      {
        studentId: "DEMO-2026-002",
        name: "Samira Khan",
        devicePublicKey: studentDeviceKeys.publicKey,
        issuedAt: NOW - 60 * ONE_DAY,
        expiresAt: NOW - 1, // expired 1 second ago
      },
      serverKeys.privateKey
    );

    const qrToken = createQrToken(expiredPass, studentDeviceKeys.privateKey, NOW);
    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "PASS_EXPIRED");
  });

  it("FAILURE CASE 4 — rejects a blocked student on the guard's offline blocked list", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();
    const qrToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
      blockedStudentIds: new Set(["DEMO-2026-001"]),
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "STUDENT_BLOCKED");
  });

  it("FAILURE CASE 5 — rejects a pass signed with the wrong server key", () => {
    const { studentDeviceKeys, signedPass } = makeFixture();
    const otherServerKeys = generateKeyPair();
    const qrToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: otherServerKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "INVALID_SERVER_SIGNATURE");
  });

  it("rejects a QR code signed by a different phone (stolen pass replay)", () => {
    const { serverKeys, signedPass } = makeFixture();
    const attackerPhoneKeys = generateKeyPair();
    const qrToken = createQrToken(signedPass, attackerPhoneKeys.privateKey, NOW);

    const result = verifyQrToken(qrToken, {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "INVALID_DEVICE_SIGNATURE");
  });

  it("rejects a QR code whose timestamp was edited without re-signing", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();
    const oldToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW - 120);
    const parsed = JSON.parse(oldToken);
    parsed.body.ts = NOW; // attacker tries to fake a fresh timestamp

    const result = verifyQrToken(JSON.stringify(parsed), {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "INVALID_DEVICE_SIGNATURE");
  });

  it("verifies even if JSON keys are reordered during serialization", () => {
    const { serverKeys, studentDeviceKeys, signedPass } = makeFixture();
    const qrToken = createQrToken(signedPass, studentDeviceKeys.privateKey, NOW);
    const parsed = JSON.parse(qrToken);

    // Reverse key order of pass.payload
    const reversedPayload = {};
    for (const k of Object.keys(parsed.body.pass.payload).reverse()) {
      reversedPayload[k] = parsed.body.pass.payload[k];
    }
    parsed.body.pass.payload = reversedPayload;

    const result = verifyQrToken(JSON.stringify(parsed), {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, true);
  });

  it("rejects malformed or non-JSON QR codes cleanly", () => {
    const { serverKeys } = makeFixture();
    const result = verifyQrToken("not-a-valid-qr-code", {
      serverPublicKey: serverKeys.publicKey,
      nowSeconds: NOW,
    });

    assert.equal(result.valid, false);
    assert.equal(result.code, "INVALID_FORMAT");
  });
});
