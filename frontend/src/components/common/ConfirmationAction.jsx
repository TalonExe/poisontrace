import React, { lazy, Suspense, useRef, useState } from "react";
import { AlertDialog, AlertDialogTrigger } from "@ui-sdk/react/alert-dialog";

const ConfirmationDialog = lazy(() => import("./ConfirmationDialog"));

export function ConfirmationAction({
  children, className = "text-button", triggerLabel, disabled,
  title, description, confirmLabel, errorMessage, onConfirm, onSuccess,
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  function changeOpen(next, details) {
    if (inFlight.current) {
      details.cancel();
      return;
    }
    setError("");
    setOpen(next);
  }

  async function confirm() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      await onConfirm();
      setOpen(false);
      onSuccess?.();
    } catch (failure) {
      setError(errorMessage || failure.message || "Could not complete the request. Try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={changeOpen}>
      <AlertDialogTrigger type="button" className={className} aria-label={triggerLabel} disabled={disabled}>{children}</AlertDialogTrigger>
      {open && <Suspense fallback={null}>
        <ConfirmationDialog title={title} description={description} confirmLabel={confirmLabel}
          pending={pending} error={error} onConfirm={confirm} />
      </Suspense>}
    </AlertDialog>
  );
}
