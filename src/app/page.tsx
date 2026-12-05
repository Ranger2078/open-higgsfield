import type { Metadata } from "next";

import { OpenHiggsfieldApp } from "@/openhiggsfield/openhiggsfield-app";

import "@/openhiggsfield/openhiggsfield.css";

/* Title, description and the Open Graph block all come from the root, which
   already describes this surface. Only the canonical link is route-specific. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

/* The typeface used to be fetched at build time from Google Fonts, which makes
   a cold start — and any environment that cannot reach fonts.googleapis.com —
   pay a failing request on every render. The stack below is the same
   neo-grotesque Inter was standing in for, resolved locally: the studio has no
   web dependency for its own UI chrome. */
const FONT_STACK = [
  "Inter",
  "-apple-system",
  "BlinkMacSystemFont",
  "Segoe UI",
  "Roboto",
  "Helvetica Neue",
  "Arial",
  "sans-serif",
].join(", ");

export default function OpenHiggsfieldPage() {
  return (
    <>
      <style>{`:root { --font-ohf-inter: ${FONT_STACK}; }`}</style>
      <OpenHiggsfieldApp />
    </>
  );
}
