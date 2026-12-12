import React, { useRef } from "react";
import {
  AlertDialogBackdrop, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import "./confirmationAction.css";

export default function ConfirmationDialog({ title, description, confirmLabel, pending, error, onConfirm }) {
  const cancel = useRef(null);

  return (
    <>
      <AlertDialogBackdrop className="confirmation-overlay" />
      <AlertDialogContent className="confirmation-modal confirmation-dialog card" initialFocus={() => cancel.current}>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{description}</AlertDialogDescription>
        {error && <p role="alert" className="form-error">{error}</p>}
        {pending && <p role="status">Submitting request…</p>}
        <div className="confirmation-actions">
          <AlertDialogClose ref={cancel} className="text-button" disabled={pending}>Cancel</AlertDialogClose>
          <Button type="button" className="small-button" onClick={onConfirm} pendingAnnouncement="">
            <span>{confirmLabel}</span>
          </Button>
        </div>
      </AlertDialogContent>
    </>
  );
}
