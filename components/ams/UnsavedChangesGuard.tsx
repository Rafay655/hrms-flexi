'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/**
 * Warns before throwing away unsaved form input. While `dirty` is true:
 *  - closing/refreshing the tab or following an external link shows the browser's own prompt (beforeunload);
 *  - clicking any in-app link (sidebar, breadcrumb, Cancel when it is a link) opens a "Leave without saving?" dialog first.
 *  - the browser's Back button: while dirty the guard keeps one extra history entry on top of this page, so Back lands on this same page
 *    and the dialog asks first ("Keep editing" puts the entry back; "Leave" goes back for real).
 * Saving navigates in code, not by link, so a successful save is never interrupted; forms should leave with router.replace so the extra
 * entry is replaced instead of left behind.
 */
export function UnsavedChangesGuard({ dirty }: { dirty: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [backPending, setBackPending] = useState(false);
  const leaving = useRef(false);
  const armed = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;                       // external: beforeunload covers it
      if (url.pathname + url.search === window.location.pathname + window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(url.pathname + url.search + url.hash);
    };
    // Browser Back: keep one extra entry on top of this page (same URL, the router's own state) and catch it being popped.
    const here = window.location.href;
    window.history.pushState(window.history.state, '', here);
    armed.current = true;
    const onPopState = () => {
      if (leaving.current) return;
      armed.current = false;           // the extra entry was just consumed
      setBackPending(true);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);                          // capture: runs before the router's own handler
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
      // Nothing is unsaved any more but we are still on the same page: drop the extra entry so the next Back is not a dead press.
      if (armed.current && !leaving.current && window.location.href === here) { armed.current = false; window.history.back(); }
    };
  }, [dirty]);

  return (
    <AlertDialog open={pending !== null || backPending} onOpenChange={(open) => {
      if (open) return;
      // Dismissing (Esc, outside click) means keep editing, same as the button.
      if (backPending) { window.history.pushState(window.history.state, '', window.location.href); armed.current = true; }
      setPending(null); setBackPending(false);
    }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>You have changes on this page that have not been saved. If you leave now they will be lost.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => {
            const to = pending;
            if (backPending) { leaving.current = true; setBackPending(false); window.history.go(-1); return; }
            setPending(null);
            if (to) router.push(to);
          }}>Leave without saving</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
