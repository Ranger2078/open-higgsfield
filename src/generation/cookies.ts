/* Both cookies are read by the same server actions that write them, so the one
   question that decides their attributes is: does the browser send them back?

   Normally `SameSite=Lax` is enough — the studio and its actions share an
   origin, and a first-party cookie is sent on every request. But a preview
   deploy is routinely framed by another site (the editor's own preview pane),
   and a browser refuses to send an unpartitioned `Lax` cookie from inside a
   cross-site frame. The key was therefore saved and never read back: every
   generate found no credential, opened the key modal again, and looked like it
   had forgotten what it was just told.

   `SameSite=None; Secure; Partitioned` is the shape that works in both places.
   A partitioned cookie is stored in a per-top-level-site jar, so it is still
   not readable by other sites — the frame gets its own copy, and a third-party
   frame cannot touch the studio's first-party one. Browsers that predate
   partitioned cookies ignore the attribute and fall back to `None`, which is
   sent in both contexts.

   `None` is only honoured on a Secure cookie — Chrome discards the pair
   outright otherwise — so plain http on localhost, which is first-party by
   definition, keeps `Lax` and stays usable. */

const THIRTY_DAYS = 60 * 60 * 24 * 30;
const FOUR_HUNDRED_DAYS = 60 * 60 * 24 * 400;

const LOCAL = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?$/;

/** A preview is served over TLS by its proxy even in development, and the
    proxy states that in `X-Forwarded-Proto`. Trusting it is what separates
    "https behind a frame" from "plain http on localhost", which need opposite
    attributes. Without the header, a host that is not a loopback address is
    assumed to be reached over https the way a preview always is. */
/** Exported for the check below; the decision is one line of policy and it is
    worth being able to assert it without a browser. */
export function isSecure(headers: Headers): boolean {
  if (process.env.NODE_ENV === "production") return true;
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  /* Only `https` is decisive. A proxy that terminates TLS and then speaks
     plain http to the app forwards `http`, and treating that as "the browser
     is on http" is wrong twice over: the browser is on a TLS preview, and a
     `Lax` cookie is precisely what it will not send back from inside the
     preview frame. So `http` falls through to the host instead of deciding. */
  if (forwarded === "https") return true;
  /* Another accepted spelling of the same claim. */
  if (forwarded === "wss") return true;
  /* The browser states the scheme it used, and a proxy cannot rewrite it away:
     `Origin` is written by the browser on every action POST. It is the one
     honest answer to "is this page on TLS", so it is asked first. */
  const origin = parseOrigin(headers.get("origin"));
  if (origin) return origin === "https:";
  /* Failing that, the host the browser used rather than the one this process
     was dialled on: a preview proxy forwards the public name and connects to
     loopback, so `host` alone can say "127.0.0.1" for a request that arrived
     over TLS — the exact misreading that hands out a Lax cookie the frame will
     not return. */
  const host = firstHost(headers.get("x-forwarded-host")) ?? headers.get("host");
  if (!host) return false;
  /* Loopback is the one address a browser reaches over plain http; any other
     host is a preview or a deployment, both served over TLS. */
  return !LOCAL.test(host);
}

/** The scheme of an Origin header, or null when it is absent or unparseable
    (`"null"` appears when a page is sandboxed; it says nothing useful). */
function parseOrigin(value: string | null): string | null {
  if (!value || value === "null") return null;
  try {
    return new URL(value).protocol;
  } catch {
    return null;
  }
}

/** `x-forwarded-host` may be a list, or carry a port and a trailing dot. */
function firstHost(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim().toLowerCase();
  return first ? first.replace(/\.$/, "") : null;
}

type CookieOpts = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax" | "none";
  partitioned?: boolean;
  path: string;
  maxAge: number;
};

export function cookieOptions(
  kind: "platform-key" | "device",
  headers: Headers,
): CookieOpts {
  const secure = isSecure(headers);
  return {
    httpOnly: true,
    secure,
    sameSite: secure ? "none" : "lax",
    ...(secure ? { partitioned: true } : {}),
    path: "/",
    maxAge: kind === "device" ? FOUR_HUNDRED_DAYS : THIRTY_DAYS,
  };
}
