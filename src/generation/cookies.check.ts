/* The cookie attributes are the difference between a key that works and a
   modal that keeps asking for one, and the failure is invisible on the server
   side — the cookie is written either way. These are the cases that matter,
   asserted as plain functions rather than through a browser. */

import { cookieOptions } from "./cookies";

function opts(host: string, proto?: string, forwardedHost?: string, origin?: string) {
  const headers = new Headers({ host });
  if (proto) headers.set("x-forwarded-proto", proto);
  if (forwardedHost) headers.set("x-forwarded-host", forwardedHost);
  if (origin) headers.set("origin", origin);
  return cookieOptions("platform-key", headers);
}

export const CASES = [
  /* A preview is always behind TLS, whatever the proxy forwards internally. A
     Lax cookie is not sent back from inside the preview frame, so none of
     these may resolve to lax. */
  { name: "preview, forwarded https", host: "3000-abc.e2b.app", proto: "https", sameSite: "none", secure: true, partitioned: true },
  { name: "preview, forwarded http", host: "3000-abc.e2b.app", proto: "http", sameSite: "none", secure: true, partitioned: true },
  { name: "preview, no proto", host: "3000-abc.e2b.app", proto: undefined, sameSite: "none", secure: true, partitioned: true },
  { name: "preview, forwarded HTTPS", host: "3000-abc.e2b.app", proto: "HTTPS", sameSite: "none", secure: true, partitioned: true },
  { name: "preview, forwarded list", host: "3000-abc.e2b.app", proto: "https, http", sameSite: "none", secure: true, partitioned: true },
  { name: "deployment host", host: "openhiggsfield.ai", proto: undefined, sameSite: "none", secure: true, partitioned: true },
  /* Chrome discards SameSite=None without Secure, so plain http on loopback
     must not be given None — that would break first-party localhost. */
  { name: "localhost, http", host: "localhost:3000", proto: "http", sameSite: "lax", secure: false, partitioned: false },
  { name: "localhost, no proto", host: "localhost:3000", proto: undefined, sameSite: "lax", secure: false, partitioned: false },
  { name: "127.0.0.1, http", host: "127.0.0.1:3000", proto: "http", sameSite: "lax", secure: false, partitioned: false },
  /* The shape a preview proxy actually produces: dials loopback, forwards the
     public name. The public name has to win. */
  { name: "rewritten host + xfh", host: "127.0.0.1:3000", proto: "http", forwardedHost: "3000-abc.e2b.app", sameSite: "none", secure: true, partitioned: true },
  { name: "rewritten host only", host: "127.0.0.1:3000", proto: "http", forwardedHost: "3000-abc.e2b.app", sameSite: "none", secure: true, partitioned: true },
  { name: "xfh list", host: "127.0.0.1:3000", proto: "http", forwardedHost: "3000-abc.e2b.app, proxy.internal", sameSite: "none", secure: true, partitioned: true },
  { name: "xfh trailing dot", host: "127.0.0.1:3000", proto: "http", forwardedHost: "3000-abc.e2b.app.", sameSite: "none", secure: true, partitioned: true },
  /* A genuinely first-party loopback request, forwarded host and all. */
  { name: "localhost + xfh localhost", host: "localhost:3000", proto: "http", forwardedHost: "localhost:3000", sameSite: "lax", secure: false, partitioned: false },
  /* Origin is the browser's own statement of scheme, and it outranks both the
     forwarded proto and any rewritten host. This is the shape that actually
     broke: a framed preview over TLS whose request reaches the app on loopback
     with `x-forwarded-proto: http`. */
  { name: "origin https beats proto http", host: "127.0.0.1:3000", proto: "http", origin: "https://3000-abc.e2b.app", sameSite: "none", secure: true, partitioned: true },
  { name: "origin https, no proto", host: "127.0.0.1:3000", origin: "https://3000-abc.e2b.app", sameSite: "none", secure: true, partitioned: true },
  { name: "localhost origin http", host: "localhost:3000", proto: "http", origin: "http://localhost:3000", sameSite: "lax", secure: false, partitioned: false },
  { name: "sandboxed origin null", host: "3000-abc.e2b.app", proto: "http", origin: "null", sameSite: "none", secure: true, partitioned: true },
] as const;

/** Returns the failing case names, empty when every case holds. */
export function checkCookieOptions(): string[] {
  const failures: string[] = [];
  for (const item of CASES) {
    const got = opts(
      item.host,
      "proto" in item ? item.proto : undefined,
      "forwardedHost" in item ? item.forwardedHost : undefined,
      "origin" in item ? item.origin : undefined,
    );
    const ok =
      got.sameSite === item.sameSite &&
      got.secure === item.secure &&
      Boolean(got.partitioned) === item.partitioned &&
      got.httpOnly &&
      got.path === "/";
    if (!ok) {
      failures.push(
        `${item.name}: expected ${item.sameSite}/secure=${item.secure}/partitioned=${item.partitioned}, got ${got.sameSite}/secure=${got.secure}/partitioned=${Boolean(got.partitioned)}`,
      );
    }
  }
  return failures;
}

/* One line in the dev terminal, and it says nothing at all when the policy is
   right — so a broken preview can be diagnosed without opening devtools. */
export function logCookiePolicy(): void {
  const failures = checkCookieOptions();
  if (failures.length === 0) return;
  console.error("[cookies] preview cookies would not be sent back:\n" + failures.join("\n"));
}
