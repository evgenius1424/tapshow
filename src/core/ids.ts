import { ed25519 } from "@noble/curves/ed25519.js";
import { hexToBytes } from "@noble/hashes/utils.js";

import { digest } from "./digest";

const CODE_LENGTH = 26;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const KEY_BYTES = 32;

export function createKey(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(KEY_BYTES)));
}

export function identityOf(key: string): string {
  return toHex(ed25519.getPublicKey(hexToBytes(key)));
}

export function sign(key: string, value: object): string {
  return toHex(ed25519.sign(hexToBytes(digest(value)), hexToBytes(key)));
}

export function isSigned(
  identity: string,
  signature: string,
  value: object,
): boolean {
  try {
    return ed25519.verify(
      hexToBytes(signature),
      hexToBytes(digest(value)),
      hexToBytes(identity),
    );
  } catch {
    return false;
  }
}

export function codeOf(key: string): string {
  return codeOfIdentity(identityOf(key));
}

export function codeOfIdentity(identity: string): string {
  const hash = digest({ room: identity });
  return Array.from({ length: CODE_LENGTH }, (_, index) => {
    const byte = parseInt(hash.slice(index * 2, index * 2 + 2), 16);
    return CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }).join("");
}

export function isCode(input: string): boolean {
  return (
    input.length === CODE_LENGTH &&
    Array.from(input).every((char) => CODE_ALPHABET.includes(char))
  );
}

export function createId(): string {
  return crypto.randomUUID().slice(0, 13);
}

export async function hashBlob(blob: Blob): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return toHex(new Uint8Array(hash));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
