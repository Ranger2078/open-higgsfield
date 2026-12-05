import { useActive } from "./active";
import { useImageMedia, useVideoMedia } from "./media";
import { useImagePrompt, useVideoPrompt } from "./prompt";
import { useSettings } from "./settings";

/* The persisted stores all skip hydration so the client's first pass matches
   the served markup — the server can read cookies but not this browser's
   storage, so any value replayed before hydration is an attribute React has to
   give up on patching. This reads them once the studio has mounted.

   Order matters: the active model decides which prompt and which media the
   composer reads, so it lands first and the rest follow it. */
export function rehydrateSavedState(): Promise<void> {
  return Promise.all([
    useActive.persist.rehydrate(),
    useSettings.persist.rehydrate(),
    useImagePrompt.persist.rehydrate(),
    useVideoPrompt.persist.rehydrate(),
    useImageMedia.persist.rehydrate(),
    useVideoMedia.persist.rehydrate(),
  ]).then(
    () => undefined,
    () => undefined,
  );
}
