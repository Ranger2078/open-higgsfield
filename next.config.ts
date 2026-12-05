import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* The studio is usually opened through a proxied preview host rather than
     localhost, and Next serves its dev chunks (and HMR socket) only to origins
     it recognises. Without these the page paints from the server but never
     hydrates — the composer, the model picker and the scope tabs all render
     and none of them respond. The wildcard is what a preview proxy needs: its
     host is minted per session, so naming one is naming none. */
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai", "*.vercel.app"],

  logging: {
    /* Next prints every server action call with its arguments in development.
       The studio's actions carry a platform key and a full generation plane —
       prompt, media URLs, settings — so the terminal would hold both the
       credential and the work. Requests are still logged by the dev server;
       it is the argument dump that goes. */
    serverFunctions: false,
    /* The browser's own console reaches the terminal for the same reason.
       Keep warnings and errors — they are what a broken preview needs to
       report — and drop the routine chatter, which includes the platform
       client's request log. */
    browserToTerminal: "error",
  },
};

export default nextConfig;
