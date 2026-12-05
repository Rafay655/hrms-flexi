"use client";

/**
 * _components/SessionRevokeDialog.tsx
 * Confirmation dialog before revoking a session.
 * Used by both the "My Sessions" and "Company Sessions" pages.
 *
 * Props:
 *   open          — controlled open state
 *   onOpenChange  — setter for open state
 *   sessionInfo   — label shown in the body (e.g. "Chrome on Windows · 192.168.1.1")
 *   onConfirm     — async callback; dialog shows a spinner while pending
 *   loading       — external loading flag (from useMutation)
 */

import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ShieldOff } from "lucide-react";
import { AppLoader } from "@/components/ui/app-loader";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionInfo?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
  error?: string;
  confirmDisabled?: boolean;
};

export default function SessionRevokeDialog({
  open,
  onOpenChange,
  sessionInfo,
  onConfirm,
  loading = false,
  error,
  confirmDisabled = false,
}: Props) {
  const handleConfirm = async (e: React.MouseEvent) => {
    e.preventDefault();
    await onConfirm();
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-0 overflow-hidden rounded-sm p-0 font-sidebar [&[data-state]]:animate-none">
        <AlertDialogHeader className="border-b border-border px-6 py-5">
          <div className="flex items-center gap-3 mb-1">
            <div className="h-9 w-9 rounded-lg bg-destructive/5 flex items-center justify-center">
              <ShieldOff className="h-4 w-4 text-destructive" />
            </div>
            <AlertDialogTitle className="text-base font-semibold">
              Revoke session
            </AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-sm text-muted-foreground">
            This will immediately terminate the session
            {sessionInfo ? (
              <>
                {" "}
                for{" "}
                <span className="font-medium text-foreground">
                  {sessionInfo}
                </span>
              </>
            ) : null}
            . The user will be signed out and must log in again.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {error&&<p role="alert" className="mx-6 mt-4 rounded-sm border border-destructive/25 bg-destructive/5 px-3 py-2 text-[13px] text-destructive">{error}</p>}
        <AlertDialogFooter className="px-6 py-4">
          <AlertDialogCancel className="h-8 rounded-none text-[13px]" disabled={loading}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={loading || confirmDisabled}
            className="h-8 rounded-none text-[13px] bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive/40"
          >
            {loading ? (
              <AppLoader variant="inline" label="Revoking…" className="text-inherit"/>
            ) : (
              "Revoke session"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
