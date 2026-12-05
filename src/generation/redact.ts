/** Anything written to a server log is read by whoever can see the terminal,
    the platform's build log, or a pasted error report. The studio's own
    diagnostics are useful; the key that pays for the runs is not, and neither
    is anything shaped like it. */

/* Field names that carry a credential, matched loosely: `apiKey`, `api_key`,
    `x-api-key`, `secret`, `token`, `Authorization`. */
const SECRET_FIELD = /(api[_-]?key|secret|token|password|authorization|credential)/i;

/* A platform credential is `key-id:secret`, and the secret half is long and
    hex. Matching by shape catches a key that reaches the log in a string
    nobody labelled. */
const KEY_SHAPE = /\b[A-Za-z0-9_-]{4,}:[A-Za-z0-9_-]{16,}\b/g;

const REDACTED = "[redacted]";

/** A copy of `value` safe to print: secret-named fields blanked, key-shaped
    strings masked, everything else left readable. Depth-limited, because a
    log line is not a place to discover a cycle the hard way. */
export function redactForLog(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return value.replace(KEY_SHAPE, REDACTED);
  if (Array.isArray(value)) return value.map((item) => redactForLog(item, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_FIELD.test(key) ? REDACTED : redactForLog(inner, depth + 1);
    }
    return out;
  }
  return value;
}
