import React from "react";
import { Button } from "@ui-sdk/react/button";

export function PendingButton({ pending, disabled, onPress, onClick, ...props }) {
  return <Button {...props} disabled={disabled || pending} focusableWhenDisabled={pending} onClick={onClick ?? onPress} />;
}
