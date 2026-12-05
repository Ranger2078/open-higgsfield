"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import {
  clearPlatformCredentials,
  savePlatformCredentials,
  verifySavedKey,
} from "@/generation/actions";
import { sealKey } from "@/generation/key-envelope";

import { CloseIcon } from "./icons";

export function KeyModal({
  configured,
  problem,
  onClose,
  onSaved,
  onSavedUnverified,
  onCleared,
}: {
  configured: boolean;
  /* Why the modal is open when a key is already held — a rejected or
     unreachable credential. Null when there is simply no key yet. */
  problem?: string | null;
  onClose: () => void;
  /* The key was saved and the platform accepted it. */
  onSaved: () => void;
  /* The key was saved but could not be proven — the platform did not answer.
     The dialog closes so the key is not lost, and the studio says so. */
  onSavedUnverified: () => void;
  onCleared: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    panelRef.current?.focus();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      /* Sealed, not plain: Next prints an action's arguments in development,
         and this argument is the key. See key-envelope.ts. */
      await savePlatformCredentials(sealKey(apiKey));

      /* Saved is not the same as accepted, and closing on "saved" is what made
         the dialog reappear a moment later with no explanation. Ask the
         platform before the dialog goes away. */
      const verdict = await verifySavedKey();
      if (verdict.ok) {
        onSaved();
        return;
      }
      if (verdict.reason === "unreachable") {
        onSavedUnverified();
        return;
      }
      /* Refused, or the cookie never came back. Both leave the visitor in the
         dialog with the reason, rather than closing and reopening it. */
      setError(
        verdict.reason === "rejected"
          ? "The platform rejected that key. Check the id:secret pair in the console and paste it again."
          : "The key was saved but the browser did not send it back. Allow cookies for this site, then try again.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the key");
    } finally {
      setBusy(false);
    }
  }

  async function onClear() {
    setBusy(true);
    setError(null);
    try {
      await clearPlatformCredentials();
      setApiKey("");
      onCleared();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the key");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="ohf-keys-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div ref={panelRef} tabIndex={-1} className="ohf-dialog-panel ohf-keys-panel">
        <div className="ohf-keys-head">
          <div>
            <div id="ohf-keys-title" className="ohf-keys-title">
              API key
            </div>
            <p className="ohf-keys-copy">
              {problem ??
                (configured
                  ? "A key is saved in this browser. Enter a new id:secret pair to replace it."
                  : "Paste your platform key as id:secret. It stays in a cookie the page cannot read, and is sent as Authorization: Key id:secret.")}
            </p>
          </div>
          <button type="button" className="ohf-icon-btn" aria-label="Close" onClick={onClose}>
            <CloseIcon size={13} />
          </button>
        </div>

        <form className="ohf-keys-form" onSubmit={(event) => void onSubmit(event)}>
          <label className="ohf-field">
            <div className="ohf-field-label">API key</div>
            <input
              className="ohf-input ohf-input--mono"
              name="api_key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </label>

          {error && (
            <div className="ohf-alert" role="alert">
              <span className="ohf-alert-text">{error}</span>
            </div>
          )}

          <div className="ohf-keys-actions">
            {configured && (
              <button type="button" className="ohf-btn-quiet" disabled={busy} onClick={() => void onClear()}>
                Remove key
              </button>
            )}
            <button type="submit" className="ohf-keys-save" disabled={busy || !apiKey.trim()}>
              {busy ? "Saving…" : configured ? "Replace key" : "Save key"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}