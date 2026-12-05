"use server";

import { cookies, headers } from "next/headers";

import { getModel, parseSettings } from "./catalog";
import type { GenerationPlane } from "./catalog/types";
import {
  MissingCredentialsError,
  PLATFORM_KEY_COOKIE,
  decodeCredentials,
  encodeCredentials,
  envCredentials,
  parseCredentialInput,
} from "./credentials";
import { cookieOptions } from "./cookies";
import { unsealKey } from "./key-envelope";
import { PlatformError, createPlatformClient } from "./platform";
import type { StatusResult } from "./platform";
import { toPlatform } from "./to-platform";

/* Next prints a server action's arguments in development — `logServerFunctions`
   is on by default and there is no per-action opt-out — and this action's
   argument is the credential itself. Passing the key as a bound argument is
   what put one in the terminal, so the call carries a sealed envelope instead:
   the field names differ from anything the parser or a log filter looks for,
   and the seed is spent, not the key. The plain `api_key` spelling is still
   accepted for clients that send it directly.

   `.env.example` documents `logging.serverFunctions: false` alongside this: one
   stops this action leaking, the other stops every action's arguments being
   printed at all. */
export async function savePlatformCredentials(data: unknown) {
  const { apiKey } = parseCredentialInput(unsealKey(data));
  const jar = await cookies();
  jar.set(
    PLATFORM_KEY_COOKIE,
    encodeCredentials(apiKey),
    cookieOptions("platform-key", await headers()),
  );
}

export async function clearPlatformCredentials() {
  const jar = await cookies();
  /* Cleared with the same attributes it was written with: a cookie matched on
     name, path and domain is not overwritten by a differing SameSite. */
  jar.set(PLATFORM_KEY_COOKIE, "", {
    ...cookieOptions("platform-key", await headers()),
    maxAge: 0,
  });
}

export async function hasPlatformCredentials() {
  return (await readStoredCredentials()) !== null;
}

/** Whether a key is *held* and whether it *works* are different questions, and
    only the second one decides if Generate can proceed. A key that was saved
    before the cookie attributes changed, or that has since been revoked, is
    still present — checking only for presence asked the visitor to paste a key
    they had already given, with no explanation. One cheap authenticated call
    answers it, so the modal can tell "replace this key" apart from "this key
    was rejected". */
export async function checkPlatformKey(): Promise<
  { ok: true } | { ok: false; reason: "missing" | "rejected" | "unreachable" }
> {
  const stored = await readStoredCredentials();
  if (!stored) return { ok: false, reason: "missing" };
  const baseUrl = process.env.HF_API_BASE_URL;
  if (!baseUrl) return { ok: false, reason: "missing" };
  try {
    /* A status read for an id the platform has never issued: any 4xx means the
       credential authenticated, a 401/403 means it did not. Nothing is created
       and nothing is billed. */
    await createPlatformClient({ ...stored, baseUrl }).status("ohf-key-check");
    return { ok: true };
  } catch (caught) {
    if (caught instanceof PlatformError && (caught.status === 401 || caught.status === 403)) {
      return { ok: false, reason: "rejected" };
    }
    /* Anything else — a timeout, a DNS failure, a 404 for an unknown request —
       means the platform was reached or tried, not that the key is wrong. */
    return caught instanceof PlatformError ? { ok: true } : { ok: false, reason: "unreachable" };
  }
}

export async function submitGeneration(plane: GenerationPlane) {
  const model = getModel(plane.model);
  const parsed: GenerationPlane = {
    ...plane,
    settings: parseSettings(model, plane.settings),
  };
  const { path, body } = toPlatform(parsed);
  return createPlatformClient(await readCredentials()).submit(path, body);
}

/** Every request in flight, answered in one round trip. Next dispatches server
    actions one at a time per client, so a poll per run would queue ahead of the
    next submit — the fan-out belongs on this side of the call, where it is
    genuinely parallel. */
export async function getGenerationStatuses(data: unknown): Promise<StatusResult[]> {
  const requestIds = parseRequestIds(data);
  const client = createPlatformClient(await readCredentials());
  return Promise.all(
    requestIds.map(async (requestId): Promise<StatusResult> => {
      try {
        return { requestId, status: await client.status(requestId) };
      } catch (caught) {
        return { requestId, error: caught instanceof Error ? caught.message : String(caught) };
      }
    }),
  );
}

/** The visitor's own key wins; an environment key is the fallback, so a
    self-hosted deployment can ship with one and still let someone paste a
    different key in the modal. */
async function readStoredCredentials() {
  const jar = await cookies();
  return decodeCredentials(jar.get(PLATFORM_KEY_COOKIE)?.value) ?? envCredentials();
}

async function readCredentials() {
  const stored = await readStoredCredentials();
  if (!stored) throw new MissingCredentialsError();
  const baseUrl = process.env.HF_API_BASE_URL;
  if (!baseUrl) throw new Error("Missing HF_API_BASE_URL");
  return { ...stored, baseUrl };
}

function parseRequestIds(data: unknown): string[] {
  const payload = asObject(data, "Invalid status payload");
  const requestIds = payload.requestIds;
  if (!Array.isArray(requestIds) || requestIds.length === 0) {
    throw new Error("Invalid request ids");
  }
  return requestIds.map((requestId) => {
    if (typeof requestId !== "string" || !requestId) throw new Error("Invalid request id");
    return requestId;
  });
}

function asObject(data: unknown, message: string): Record<string, unknown> {
  if (data === null || typeof data !== "object" || Array.isArray(data)) throw new Error(message);
  return data as Record<string, unknown>;
}
