import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* The studio is usually opened through a proxied preview host rather than
     localhost, and Next serves its dev chunks (and HMR socket) only to origins
     it recognises. Without these the page paints from the server but never
     hydrates — the composer, the model picker and the scope tabs all render
     and none of them respond. The wildcard is what a preview proxy needs: its
     host is minted per session, so naming one is naming none. */
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai", "*.vercel.app"],
};

export default nextConfig;
