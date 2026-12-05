export const PLATFORM_KEY_COOKIE = "api_key";

export const PLATFORM_KEY_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

export class MissingCredentialsError extends Error {
  constructor() {
    super("Missing platform key");
    this.name = "MissingCredentialsError";
  }
}

export function encodeCredentials(apiKey: string): string {
  return JSON.stringify({ apiKey });
}

export function decodeCredentials(raw: string | undefined): { apiKey: string } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const apiKey = (parsed as { apiKey?: unknown }).apiKey;
    if (typeof apiKey !== "string" || !apiKey.trim()) return null;
    return { apiKey: requireIdAndSecret(apiKey.trim()) };
  } catch {
    return null;
  }
}

export function parseCredentialInput(data: unknown): { apiKey: string } {
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Enter an API key");
  }
  const record = data as { apiKey?: unknown; api_key?: unknown };
  const apiKey = record.apiKey ?? record.api_key;
  if (typeof apiKey !== "string" || !apiKey.trim()) throw new Error("Enter an API key");
  return { apiKey: requireIdAndSecret(apiKey.trim()) };
}

export function toAuthorizationHeader(apiKey: string): string {
  return `Key ${requireIdAndSecret(apiKey)}`;
}

/** A key held in the deployment's environment rather than in a visitor's
    cookie. Both spellings are read: one `id:secret` pair, or the two halves
    the platform's own docs name separately, which keeps the secret out of the
    same string as the id. A value that is not a well-formed pair is treated as
    absent rather than thrown, so a half-filled .env leaves the studio usable
    with the modal instead of failing every request. */
export function envCredentials(
  env: Record<string, string | undefined> = process.env,
): { apiKey: string } | null {
  const pair = env.HF_KEY?.trim();
  if (pair && !isPlaceholder(pair)) {
    try {
      return { apiKey: requireIdAndSecret(pair) };
    } catch {
      /* fall through to the split pair */
    }
  }
  const id = env.HF_API_KEY_ID?.trim();
  const secret = env.HF_API_KEY_SECRET?.trim();
  if (!id || !secret) return null;
  return { apiKey: requireIdAndSecret(`${id}:${secret}`) };
}

/** The value shipped in .env.example. Left in place it would read as a
    configured key — the lamp would go green and every run would 401 — so it is
    treated as unset and the studio asks for a real one instead. */
function isPlaceholder(apiKey: string): boolean {
  return apiKey.includes("your-api-key-id") || apiKey.includes("your-api-key-secret");
}

function requireIdAndSecret(apiKey: string): string {
  const colon = apiKey.indexOf(":");
  if (colon <= 0 || colon === apiKey.length - 1) {
    throw new Error("API key must be id:secret");
  }
  return apiKey;
}
