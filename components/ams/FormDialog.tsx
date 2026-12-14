'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';

/**
 * A form in a modal. Closing it (Esc, a click outside, the X, or Cancel) while `dirty` asks "Discard your changes?" first,
 * so typed input is never lost by accident; with nothing typed it just closes. Saving closes it from the page (`onClose`).
 * The body scrolls and the title and action buttons stay in view, so a long form never pushes Save off screen.
 */
export function FormDialog({ open, title, description, dirty, saving, submitLabel, savingLabel, onSubmit, onClose, children, destructive, className }: {
  open: boolean; title: string; description?: string; dirty: boolean; saving: boolean;
  submitLabel: string; savingLabel: string; onSubmit: () => void; onClose: () => void; children: ReactNode; wide?: boolean; destructive?: boolean; className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  // The pages mount this dialog only while it is open, so Radix never sees it close and cannot return focus itself. Remember what
  // had focus when it opened (read during the first render, before the dialog moves focus inside) and give it back when it goes away.
  const opener = useRef<HTMLElement | null>(typeof document === 'undefined' ? null : (document.activeElement as HTMLElement | null));
  useEffect(() => () => {
    const el = opener.current;
    setTimeout(() => { if (el && el !== document.body && document.contains(el)) el.focus(); }, 0);
  }, []);
  const requestClose = () => { if (saving) return; if (dirty) setConfirming(true); else onClose(); };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => { if (!next) requestClose(); }}>
        <DialogContent className={`flex max-h-[90vh] flex-col gap-0 p-0 w-[calc(100%-2rem)] max-w-3xl sm:max-w-3xl ${className ?? ''}`}>
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : <DialogDescription className="sr-only">{title}</DialogDescription>}
          </DialogHeader>
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); if (!saving) onSubmit(); }} noValidate>
            <div className="grid flex-1 gap-4 overflow-y-auto px-6 py-4">{children}</div>
            <DialogFooter className="border-t px-6 py-3">
              <Button type="button" variant="outline" onClick={requestClose} disabled={saving}>Cancel</Button>
              <Button type="submit" className={destructive ? "bg-red-600 hover:bg-red-700" : "bg-[#1E1B4B] hover:bg-[#2A2675]"} disabled={saving}>{saving ? savingLabel : submitLabel}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>What you have entered in this form has not been saved and will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => { setConfirming(false); onClose(); }}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
