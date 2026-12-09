'use client';

import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Video, X } from 'lucide-react';
import { api, ApiError } from '@/lib/api';

export interface Uploaded {
  id: string;
  fileName: string;
  kind: string;
}

/** Uploads photos/videos immediately and returns their ids; the parent form links them on save. */
export function PhotoUploader({ value, onChange, max = 6, accept = 'image/*,video/mp4,video/quicktime', context }: { value: Uploaded[]; onChange: (v: Uploaded[]) => void; max?: number; accept?: string; context?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setBusy(true);
    const next = [...value];
    try {
      for (const f of Array.from(files).slice(0, max - value.length)) {
        const r = await api.upload<Uploaded>('/files', f, context ? { context } : {});
        next.push(r);
        onChange([...next]);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {value.map((f) => (
          <div key={f.id} className="relative size-20 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
            {f.kind === 'PHOTO' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/v1/files/${f.id}`} alt={f.fileName} className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center text-slate-500"><Video className="size-6" /></div>
            )}
            <button type="button" onClick={() => onChange(value.filter((x) => x.id !== f.id))} className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5 text-slate-700 shadow" aria-label={`Remove ${f.fileName}`}>
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {value.length < max && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="grid size-20 place-items-center rounded-lg border-2 border-dashed border-slate-300 text-slate-500 hover:border-brand-400 hover:text-brand-600">
            {busy ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
            <span className="sr-only">Add photo</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept={accept} multiple capture={undefined} className="hidden" onChange={(e) => onFiles(e.target.files)} />
      {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
