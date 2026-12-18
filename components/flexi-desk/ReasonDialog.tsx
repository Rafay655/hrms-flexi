"use client";

import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { validateReason } from "@/lib/flexi-desk";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  /** Server-side problem to show (e.g. no escalation target, level ceiling). */
  serverError?: string | null;
  /** Overrides the default 20-2000 character rule (e.g. the identity-reveal reason is capped at 500). */
  validate?: (reason: string) => string | null;
  helpText?: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
};

/** Escalate / de-escalate: a real reason (20+ characters) is mandatory, checked here and again by the API. */
export function ReasonDialog({ open, title, description, confirmLabel, busy, serverError, validate = validateReason, helpText, onCancel, onConfirm }: Props) {
  const [reason, setReason] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset the reason for each newly opened action.
      setReason("");
      setTouched(false);
      textareaRef.current?.focus();
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const problem = validate(reason);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!problem) {
      onConfirm(reason.trim());
    }
  };

  return (
    <Dialog open onOpenChange={value=>{if(!value&&!busy)onCancel();}}>
      <DialogContent showCloseButton={!busy} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}} className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-sm border-border bg-background p-0 font-sidebar sm:max-w-xl data-[state=open]:animate-none data-[state=closed]:animate-none">
      <DialogHeader className="border-b border-border px-6 py-4"><DialogTitle>{title}</DialogTitle><DialogDescription className="text-xs leading-6">{description}</DialogDescription></DialogHeader>
      <form onSubmit={submit} className="min-h-0 overflow-y-auto">
      <div className="space-y-4 px-6 py-5">
        <div>
          <label htmlFor="reason-text" className="mb-1 block text-sm font-medium text-primary">Reason</label>
          <textarea
            id="reason-text"
            ref={textareaRef}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            rows={4}
            aria-invalid={touched && !!problem}
            aria-describedby="reason-help"
            className="w-full rounded-none border border-border bg-background p-3 text-[13px] leading-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 aria-invalid:border-destructive"
          />
          <p id="reason-help" className={`mt-1 text-xs ${touched && problem ? "text-destructive" : "text-muted-foreground"}`}>
            {touched && problem ? problem : (helpText ?? "Explain why. This is recorded on the ticket history and is never shown to the requester.")}
          </p>
        </div>
        {serverError && <p role="alert" className="rounded-lg bg-destructive/5 p-2 text-sm text-destructive">{serverError}</p>}
      </div>
      <DialogFooter className="border-t border-border bg-muted/20 px-6 py-4"><Button type="button" variant="outline" disabled={busy} onClick={onCancel} className="rounded-none">Cancel</Button><Button type="submit" disabled={busy} className="rounded-none">{busy?"Working…":confirmLabel}</Button></DialogFooter>
      </form>
      </DialogContent>
    </Dialog>
  );
}
