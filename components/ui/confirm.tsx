"use client";
// Asking before something irreversible, in the app's own dialog.
//
// `window.confirm` was the quick answer and the wrong one: it paints a browser dialog over a designed
// screen, it cannot be styled, and on some mobile browsers it is suppressed — the press then does nothing
// at all, which reads as a dead button. This is the same Modal the rest of the app already uses, with the
// one thing a confirmation needs: a sentence that says what will happen, and a button that says it too.
import { Button, Modal } from "./kit";

export function Confirm({
  open,
  title,
  body,
  confirmLabel = "أيوه، امسح",
  cancelLabel = "إلغاء",
  tone = "danger",
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` for a delete, `primary` for an ordinary «هل أكمّل؟». */
  tone?: "danger" | "primary";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      footer={
        <>
          <Button kind="tertiary" size="sm" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button size="sm" loading={busy} onClick={onConfirm} data-confirm-action>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: "var(--text-13)", lineHeight: 1.8, color: tone === "danger" ? "var(--text-primary)" : "var(--text-secondary)" }}>
        {body}
      </p>
    </Modal>
  );
}
