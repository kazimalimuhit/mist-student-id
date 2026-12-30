const nacl = require("tweetnacl");

const BASE64URL_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const BASE64URL_LOOKUP = new Uint8Array(128).fill(255);
for (let i = 0; i < BASE64URL_ALPHABET.length; i++) {
  BASE64URL_LOOKUP[BASE64URL_ALPHABET.charCodeAt(i)] = i;
}

/**
 * Pure-JS Base64URL encoding (no padding), compatible with Node.js and React Native / Expo.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function toBase64Url(bytes) {
  let out = "";
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < len ? bytes[i + 1] : 0;
    const b2 = i + 2 < len ? bytes[i + 2] : 0;

    out += BASE64URL_ALPHABET[b0 >> 2];
    out += BASE64URL_ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < len) {
      out += BASE64URL_ALPHABET[((b1 & 15) << 2) | (b2 >> 6)];
    }
    if (i + 2 < len) {
      out += BASE64URL_ALPHABET[b2 & 63];
    }
  }
  return out;
}

/**
 * Pure-JS Base64URL decoding, compatible with Node.js and React Native / Expo.
 * @param {string} str
 * @returns {Uint8Array}
 */
function fromBase64Url(str) {
  if (typeof str !== "string" || str.length === 0 || str.length % 4 === 1) {
    throw new Error("Invalid base64url string");
  }
  const len = str.length;
  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < len; i += 4) {
    const c0 = str.charCodeAt(i);
    const c1 = str.charCodeAt(i + 1);
    const c2 = i + 2 < len ? str.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < len ? str.charCodeAt(i + 3) : -1;

    const v0 = c0 < 128 ? BASE64URL_LOOKUP[c0] : 255;
    const v1 = c1 < 128 ? BASE64URL_LOOKUP[c1] : 255;
    const v2 = c2 === -1 ? 0 : c2 < 128 ? BASE64URL_LOOKUP[c2] : 255;
    const v3 = c3 === -1 ? 0 : c3 < 128 ? BASE64URL_LOOKUP[c3] : 255;

    if (v0 === 255 || v1 === 255 || v2 === 255 || v3 === 255) {
      throw new Error("Invalid base64url character");
    }

    out[outIdx++] = (v0 << 2) | (v1 >> 4);
    if (c2 !== -1) {
      out[outIdx++] = ((v1 & 15) << 4) | (v2 >> 2);
    }
    if (c3 !== -1) {
      out[outIdx++] = ((v2 & 3) << 6) | v3;
    }
  }
  return out;
}

/**
 * Pure-JS UTF-8 string to Uint8Array (works even without TextEncoder).
 * @param {string} str
 * @returns {Uint8Array}
 */
function utf8ToBytes(str) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(str);
  }
  const encoded = unescape(encodeURIComponent(str));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

/**
 * Deterministic JSON serialization (recursively sorts object keys)
 * so signatures remain identical across platforms and parsers.
 * @param {unknown} value
 * @returns {string}
 */
function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalJson(item)).join(",") + "]";
  }
  const keys = Object.keys(value).sort();
  const entries = [];
  for (const key of keys) {
    if (value[key] === undefined) continue;
    entries.push(JSON.stringify(key) + ":" + canonicalJson(value[key]));
  }
  return "{" + entries.join(",") + "}";
}

/**
 * Default cryptographically secure random bytes provider.
 * @param {number} length
 * @returns {Uint8Array}
 */
function defaultRandomBytes(length) {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.getRandomValues === "function"
  ) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  throw new Error(
    "No secure random byte generator available. Pass a custom randomBytesFn (e.g. expo-crypto)."
  );
}

/**
 * Generate an Ed25519 key pair.
 * Returns base64url-encoded 32-byte seed (privateKey) and 32-byte publicKey.
 *
 * @param {(length: number) => Uint8Array} [randomBytesFn]
 * @returns {{ publicKey: string, privateKey: string }}
 */
function generateKeyPair(randomBytesFn = defaultRandomBytes) {
  const seed = randomBytesFn(nacl.sign.seedLength);
  if (!(seed instanceof Uint8Array) || seed.length !== nacl.sign.seedLength) {
    throw new Error(`Expected ${nacl.sign.seedLength} random bytes for Ed25519 seed`);
  }
  const kp = nacl.sign.keyPair.fromSeed(seed);
  return {
    publicKey: toBase64Url(kp.publicKey),
    privateKey: toBase64Url(seed),
  };
}

/**
 * Derive the public key from a 32-byte base64url private key seed.
 * @param {string} privateKeyBase64Url
 * @returns {string}
 */
function publicKeyFromPrivateKey(privateKeyBase64Url) {
  const seed = fromBase64Url(privateKeyBase64Url);
  if (seed.length !== nacl.sign.seedLength) {
    throw new Error("Invalid Ed25519 private key length");
  }
  const kp = nacl.sign.keyPair.fromSeed(seed);
  return toBase64Url(kp.publicKey);
}

/**
 * Sign arbitrary bytes with a 32-byte base64url private key seed.
 * @param {Uint8Array} messageBytes
 * @param {string} privateKeyBase64Url
 * @returns {string} base64url 64-byte signature
 */
function signBytes(messageBytes, privateKeyBase64Url) {
  const seed = fromBase64Url(privateKeyBase64Url);
  if (seed.length !== nacl.sign.seedLength) {
    throw new Error("Invalid Ed25519 private key length");
  }
  const kp = nacl.sign.keyPair.fromSeed(seed);
  const sig = nacl.sign.detached(messageBytes, kp.secretKey);
  return toBase64Url(sig);
}

/**
 * Verify a detached Ed25519 signature.
 * @param {Uint8Array} messageBytes
 * @param {string} signatureBase64Url
 * @param {string} publicKeyBase64Url
 * @returns {boolean}
 */
function verifyBytes(messageBytes, signatureBase64Url, publicKeyBase64Url) {
  try {
    const sig = fromBase64Url(signatureBase64Url);
    const pub = fromBase64Url(publicKeyBase64Url);
    if (sig.length !== nacl.sign.signatureLength || pub.length !== nacl.sign.publicKeyLength) {
      return false;
    }
    return nacl.sign.detached.verify(messageBytes, sig, pub);
  } catch {
    return false;
  }
}

/**
 * Domain separation prefixes prevent cross-protocol signature reuse.
 */
const PASS_DOMAIN = "DEMO_STUDENT_ID_PASS_V1:";
const QR_DOMAIN = "DEMO_STUDENT_ID_QR_V1:";

function passSigningBytes(passPayload) {
  return utf8ToBytes(PASS_DOMAIN + canonicalJson(passPayload));
}

function qrSigningBytes(qrBody) {
  return utf8ToBytes(QR_DOMAIN + canonicalJson(qrBody));
}

/**
 * Validate pass payload fields.
 * @param {any} payload
 */
function validatePassPayload(payload) {
  if (!payload || typeof payload !== "object") return "Pass payload must be an object";
  if (payload.v !== 1) return "Unsupported pass version";
  if (payload.demo !== true) return "Pass is not marked as DEMO";
  if (typeof payload.studentId !== "string" || payload.studentId.trim() === "") {
    return "Missing studentId";
  }
  if (typeof payload.name !== "string" || payload.name.trim() === "") {
    return "Missing student name";
  }
  if (typeof payload.devicePublicKey !== "string" || payload.devicePublicKey.trim() === "") {
    return "Missing devicePublicKey";
  }
  if (typeof payload.issuedAt !== "number" || !Number.isFinite(payload.issuedAt)) {
    return "Invalid issuedAt timestamp";
  }
  if (typeof payload.expiresAt !== "number" || !Number.isFinite(payload.expiresAt)) {
    return "Invalid expiresAt timestamp";
  }
  if (payload.expiresAt <= payload.issuedAt) {
    return "expiresAt must be after issuedAt";
  }
  return null;
}

/**
 * Server: Sign a student pass with the server's Ed25519 private key.
 *
 * @param {{
 *   studentId: string,
 *   name: string,
 *   devicePublicKey: string,
 *   issuedAt: number,
 *   expiresAt: number
 * }} fields
 * @param {string} serverPrivateKey
 * @returns {{ payload: object, serverSig: string }}
 */
function signPass(fields, serverPrivateKey) {
  const payload = {
    v: 1,
    demo: true,
    studentId: fields.studentId,
    name: fields.name,
    devicePublicKey: fields.devicePublicKey,
    issuedAt: Math.floor(fields.issuedAt),
    expiresAt: Math.floor(fields.expiresAt),
  };

  const err = validatePassPayload(payload);
  if (err) {
    throw new Error(`Invalid pass payload: ${err}`);
  }

  const serverSig = signBytes(passSigningBytes(payload), serverPrivateKey);
  return { payload, serverSig };
}

/**
 * Verify only the server's signature on a signed pass.
 *
 * @param {{ payload: object, serverSig: string }} signedPass
 * @param {string} serverPublicKey
 * @returns {{ valid: boolean, code?: string, reason?: string }}
 */
function verifyPassSignature(signedPass, serverPublicKey) {
  if (
    !signedPass ||
    typeof signedPass !== "object" ||
    !signedPass.payload ||
    typeof signedPass.serverSig !== "string"
  ) {
    return { valid: false, code: "INVALID_FORMAT", reason: "Malformed signed pass" };
  }

  const payloadErr = validatePassPayload(signedPass.payload);
  if (payloadErr) {
    return { valid: false, code: "INVALID_FORMAT", reason: payloadErr };
  }

  const ok = verifyBytes(
    passSigningBytes(signedPass.payload),
    signedPass.serverSig,
    serverPublicKey
  );
  if (!ok) {
    return {
      valid: false,
      code: "INVALID_SERVER_SIGNATURE",
      reason: "Invalid server signature (pass was edited or signed with wrong server key)",
    };
  }
  return { valid: true };
}

/**
 * Student phone: Build a time-stamped QR token signed with the phone's private key.
 *
 * @param {{ payload: object, serverSig: string }} signedPass
 * @param {string} devicePrivateKey
 * @param {number} [nowSeconds]
 * @returns {string} JSON string to encode into the QR code
 */
function createQrToken(signedPass, devicePrivateKey, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!signedPass || !signedPass.payload || !signedPass.serverSig) {
    throw new Error("signedPass must include payload and serverSig");
  }
  const body = {
    v: 1,
    demo: true,
    pass: {
      payload: signedPass.payload,
      serverSig: signedPass.serverSig,
    },
    ts: Math.floor(nowSeconds),
  };

  const deviceSig = signBytes(qrSigningBytes(body), devicePrivateKey);
  return JSON.stringify({ body, deviceSig });
}

/**
 * Guard app (offline): Verify a scanned QR code string.
 *
 * Checks:
 * 1. Format & DEMO marker
 * 2. Server's Ed25519 signature on the pass
 * 3. Phone's Ed25519 signature on the QR code (using devicePublicKey from the pass)
 * 4. QR freshness (< maxAgeSeconds old, default 60s)
 * 5. Pass validity window (not expired, not issued in the future)
 * 6. Offline blocked list
 *
 * @param {string} rawQrString
 * @param {{
 *   serverPublicKey: string,
 *   nowSeconds?: number,
 *   maxAgeSeconds?: number,
 *   maxClockSkewSeconds?: number,
 *   blockedStudentIds?: Set<string> | string[]
 * }} options
 * @returns {{
 *   valid: boolean,
 *   code: string,
 *   reason: string,
 *   student?: { studentId: string, name: string, issuedAt: number, expiresAt: number },
 *   qrTimestamp?: number
 * }}
 */
function verifyQrToken(rawQrString, options) {
  const {
    serverPublicKey,
    nowSeconds = Math.floor(Date.now() / 1000),
    maxAgeSeconds = 60,
    maxClockSkewSeconds = 15,
    blockedStudentIds = [],
  } = options || {};

  if (!serverPublicKey || typeof serverPublicKey !== "string") {
    return {
      valid: false,
      code: "MISSING_SERVER_KEY",
      reason: "Guard app has no trusted server public key configured",
    };
  }

  let parsed;
  try {
    parsed = typeof rawQrString === "string" ? JSON.parse(rawQrString) : rawQrString;
  } catch {
    return {
      valid: false,
      code: "INVALID_FORMAT",
      reason: "QR code is not valid JSON",
    };
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    !parsed.body ||
    typeof parsed.body !== "object" ||
    typeof parsed.deviceSig !== "string"
  ) {
    return {
      valid: false,
      code: "INVALID_FORMAT",
      reason: "QR code is missing required fields",
    };
  }

  const { body, deviceSig } = parsed;
  if (body.v !== 1 || body.demo !== true || typeof body.ts !== "number" || !Number.isFinite(body.ts)) {
    return {
      valid: false,
      code: "INVALID_FORMAT",
      reason: "QR code has invalid version, DEMO flag, or timestamp",
    };
  }

  // 1. Verify server signature on the pass
  const passCheck = verifyPassSignature(body.pass, serverPublicKey);
  if (!passCheck.valid) {
    return {
      valid: false,
      code: passCheck.code,
      reason: passCheck.reason,
    };
  }

  const passPayload = body.pass.payload;

  // 2. Verify phone signature on the QR body using the devicePublicKey embedded in the server-signed pass
  const deviceSigOk = verifyBytes(
    qrSigningBytes(body),
    deviceSig,
    passPayload.devicePublicKey
  );
  if (!deviceSigOk) {
    return {
      valid: false,
      code: "INVALID_DEVICE_SIGNATURE",
      reason: "Invalid phone signature (QR code was tampered with or signed by another device)",
    };
  }

  // 3. Check QR code freshness (< 60 seconds old, with small tolerance for clock skew)
  const ageSeconds = nowSeconds - body.ts;
  if (ageSeconds > maxAgeSeconds) {
    return {
      valid: false,
      code: "QR_EXPIRED",
      reason: `QR code is too old (${Math.floor(ageSeconds)}s old; max ${maxAgeSeconds}s — possible screenshot)`,
    };
  }
  if (ageSeconds < -maxClockSkewSeconds) {
    return {
      valid: false,
      code: "QR_FUTURE_TIMESTAMP",
      reason: "QR code timestamp is too far in the future (check device clock)",
    };
  }

  // 4. Check pass expiry
  if (nowSeconds > passPayload.expiresAt) {
    return {
      valid: false,
      code: "PASS_EXPIRED",
      reason: "Student pass has expired",
    };
  }
  if (nowSeconds < passPayload.issuedAt - maxClockSkewSeconds) {
    return {
      valid: false,
      code: "PASS_NOT_YET_VALID",
      reason: "Student pass is not valid yet",
    };
  }

  // 5. Check offline blocked list
  const blockedSet =
    blockedStudentIds instanceof Set
      ? blockedStudentIds
      : new Set(Array.isArray(blockedStudentIds) ? blockedStudentIds : []);

  if (blockedSet.has(passPayload.studentId)) {
    return {
      valid: false,
      code: "STUDENT_BLOCKED",
      reason: `Student ${passPayload.studentId} is on the blocked list`,
    };
  }

  return {
    valid: true,
    code: "VALID",
    reason: "Valid DEMO student pass",
    student: {
      studentId: passPayload.studentId,
      name: passPayload.name,
      issuedAt: passPayload.issuedAt,
      expiresAt: passPayload.expiresAt,
    },
    qrTimestamp: body.ts,
  };
}

module.exports = {
  toBase64Url,
  fromBase64Url,
  canonicalJson,
  generateKeyPair,
  publicKeyFromPrivateKey,
  signPass,
  verifyPassSignature,
  createQrToken,
  verifyQrToken,
};
