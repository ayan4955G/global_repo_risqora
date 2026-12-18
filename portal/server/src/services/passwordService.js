import crypto from "crypto";

const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const raw = String(password ?? "");
  if (raw.length < 8) {
    throw new Error("Password must be at least 8 characters long");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(raw, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function validatePasswordStrength(password) {
  const raw = String(password ?? "");
  if (raw.length < 8) {
    return "Password must be at least 8 characters long";
  }
  if (raw.length > 128) {
    return "Password must be 128 characters or fewer";
  }
  return null;
}
