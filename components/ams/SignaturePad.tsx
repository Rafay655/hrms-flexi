'use client';

import { useRef, useState } from 'react';
import SignatureCanvas from 'react-signature-canvas';
import { Button } from '@/components/ui/button';

interface SignaturePadProps {
  onSave: (dataUrl: string) => void;
  disabled?: boolean;
  /** A failure from saving (for example the server refusing the signer); shown under the box and kept until the next attempt. */
  error?: string | null;
}

export function SignaturePad({ onSave, disabled, error }: SignaturePadProps) {
  const ref = useRef<SignatureCanvas>(null);
  const [empty, setEmpty] = useState(false);

  const clear = () => { ref.current?.clear(); setEmpty(false); };

  const save = () => {
    if (!ref.current) return;
    if (ref.current.isEmpty()) { setEmpty(true); return; }   // say so rather than leaving the button looking dead
    setEmpty(false);
    // Not getTrimmedCanvas(): react-signature-canvas's trim-canvas import resolves to a non-function
    // in the Next.js bundle ("trim_canvas is not a function"), which made every signature fail.
    // The full canvas is a valid signature image and the backend column is TEXT.
    const dataUrl = ref.current.getCanvas().toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div>
      <p id="sig-hint" className="mb-1 text-xs text-gray-500">Sign inside the box with your mouse, finger or stylus.</p>
      <div className={`border rounded-lg bg-white ${empty || error ? 'border-red-400' : 'border-gray-300'}`}>
        <SignatureCanvas
          ref={ref}
          penColor="black"
          onBegin={() => setEmpty(false)}
          canvasProps={{ width: 400, height: 150, className: 'w-full', 'aria-label': 'Signature box', 'aria-describedby': 'sig-hint' }}
        />
      </div>
      {empty && <p role="alert" className="mt-1 text-sm text-red-700">Draw your signature in the box first.</p>}
      {error && !empty && <p role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      <div className="flex gap-2 mt-2">
        <Button type="button" variant="outline" size="sm" onClick={clear} disabled={disabled}>Clear</Button>
        <Button type="button" size="sm" className="bg-[#1E1B4B] hover:bg-[#2A2675]" onClick={save} disabled={disabled}>
          {disabled ? 'Saving…' : 'Confirm Signature'}
        </Button>
      </div>
    </div>
  );
}
