import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/** Shown instead of a form the user's role cannot submit, so they are told why instead of failing on Save. */
export function NoAccess({ title, what, backHref, backLabel }: { title: string; what: string; backHref: string; backLabel: string }) {
  return (
    <div className="p-3 max-w-2xl">
      <Card>
        <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
        <CardContent className="grid gap-3 text-sm text-gray-700" data-testid="no-access">
          <p>Your role does not allow you to {what}. If you need to, ask an AMS administrator to give you access.</p>
          <Link href={backHref} className="text-blue-700 underline w-fit">{backLabel}</Link>
        </CardContent>
      </Card>
    </div>
  );
}
