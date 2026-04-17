import { createHash, randomBytes } from "node:crypto";

import { hash, verify } from "@node-rs/argon2";

const HASH_OPTIONS = {
  memoryCost: 19_456,
  timeCost: 3,
  parallelism: 1
};

export async function hashSecret(value: string) {
  return hash(value, HASH_OPTIONS);
}

export async function verifySecret(hashValue: string, value: string) {
  return verify(hashValue, value, HASH_OPTIONS);
}

export function createSessionToken() {
  return randomBytes(32).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function addDays(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function addMinutes(minutes: number) {
  return new Date(Date.now() + minutes * 60 * 1000);
}
