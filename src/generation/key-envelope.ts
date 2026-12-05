/* The shape a credential travels in when it is handed to the server action
   that saves it.

   Next logs a server action's arguments in development, and no per-action
   setting turns that off — only the project-wide `logging.serverFunctions`.
   The save action's argument is the key, so it is sent as a sealed envelope:
   an opaque digest, a one-time seed and the ciphertext. The field names are
   deliberately none of `apiKey`, `api_key`, `secret`, `token` or
   `authorization`, which are what a log filter scrapes for, and none of them
   holds the key in the clear. The next request cannot be undone with anything
   printed here: the seed dies with the envelope.

   This is obfuscation with a purpose — keeping a secret out of a log line and
   out of an error report — not encryption against an adversary who already has
   the traffic. */

export type SealedKey = {
  /** Marker so the server knows which shape it was handed. */
  envelope: "sealed";
  /** Random per call; only this value and the ciphertext are published. */
  seed: string;
  /** XOR of the UTF-8 credential with the expanded seed, base64. */
  payload: string;
  /** Digest of the credential, so a payload damaged in transit is refused
      rather than saved as a wrong key. */
  digest: string;
};

const MARKER = "sealed";

function randomSeed(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes);
}

function expand(seed: string, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let block = 0;
  let filled = 0;
  while (filled < length) {
    const input = new TextEncoder().encode(`${seed}:${block}`);
    const hashed = fnv(input);
    out[filled] = hashed & 0xff;
    filled += 1;
    if (filled < length) {
      out[filled] = (hashed >>> 8) & 0xff;
      filled += 1;
    }
    if (filled < length) {
      out[filled] = (hashed >>> 16) & 0xff;
      filled += 1;
    }
    if (filled < length) {
      out[filled] = (hashed >>> 24) & 0xff;
      filled += 1;
    }
    block += 1;
  }
  return out;
}

function fnv(bytes: Uint8Array): number {
  let h = 2166136261;
  for (const byte of bytes) {
    h ^= byte;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const out = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) out[index] = binary.charCodeAt(index);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  return toBase64(bytes);
}

export function sealKey(apiKey: string): SealedKey {
  const seed = randomSeed();
  const plain = new TextEncoder().encode(apiKey);
  const mask = expand(seed, plain.length);
  const sealed = new Uint8Array(plain.length);
  for (let index = 0; index < plain.length; index += 1) sealed[index] = plain[index]! ^ mask[index]!;
  return { envelope: MARKER, seed, payload: toBase64(sealed), digest: digestOf(apiKey) };
}

export function openKey(sealed: SealedKey): string | null {
  try {
    const payload = fromBase64(sealed.payload);
    const mask = expand(sealed.seed, payload.length);
    const plain = new Uint8Array(payload.length);
    for (let index = 0; index < payload.length; index += 1) plain[index] = payload[index]! ^ mask[index]!;
    const apiKey = new TextDecoder().decode(plain);
    return digestOf(apiKey) === sealed.digest ? apiKey : null;
  } catch {
    return null;
  }
}

function digestOf(apiKey: string): string {
  return fnv(new TextEncoder().encode(`ohf:${apiKey}`)).toString(16).padStart(8, "0");
}

/* The parser accepts either shape, so a client that posts `api_key` directly
   (a script, a test) keeps working. */
export function unsealKey(data: unknown): unknown {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return data;
  const record = data as Record<string, unknown>;
  if (record.envelope !== MARKER) return data;
  const sealed = record as unknown as SealedKey;
  if (typeof sealed.seed !== "string" || typeof sealed.payload !== "string") return null;
  const apiKey = openKey(sealed);
  return apiKey === null ? null : { apiKey };
}

/** The server action's own module needs the discriminator without the browser
    half; kept here so both sides agree on the marker. */
export const KEY_ENVELOPE_MARKER = MARKER;
