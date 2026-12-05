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
function isSecure(headers: Headers): boolean {
  if (process.env.NODE_ENV === "production") return true;
  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  const host = headers.get("host");
  if (!host) return false;
  return !LOCAL.test(host);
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
