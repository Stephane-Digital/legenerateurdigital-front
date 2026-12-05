"use client";

import { useEffect, useRef, useState } from "react";

type Confirmation = { title: string; message: string; action: string };

export function useLGDConfirm() {
  const [pending, setPending] = useState<Confirmation | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  function finish(value: boolean) {
    const resolve = resolver.current;
    resolver.current = null;
    dialog.current?.close();
    setPending(null);
    previousFocus.current?.focus();
    resolve?.(value);
  }

  function confirm(options: Confirmation): Promise<boolean> {
    if (resolver.current) return Promise.resolve(false);
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return new Promise(resolve => {
      resolver.current = resolve;
      setPending(options);
    });
  }

  useEffect(() => {
    if (pending && dialog.current && !dialog.current.open) {
      try { dialog.current.showModal(); }
      catch { finish(false); }
    }
  }, [pending]);

  useEffect(() => () => {
    resolver.current?.(false);
    resolver.current = null;
  }, []);

  const modal = pending ? (
    <dialog ref={dialog} aria-label={pending.title}
      onCancel={event => { event.preventDefault(); finish(false); }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-yellow-400/40 bg-[#151922] p-5 text-white shadow-2xl backdrop:bg-black/80 sm:p-7">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-yellow-400">Coach Alex · Confirmation</p>
      <h2 className="text-xl font-bold text-white">{pending.title}</h2>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-white/80">{pending.message}</p>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" autoFocus onClick={() => finish(false)} className="min-h-12 rounded-xl border border-yellow-400/40 px-4 py-3 font-semibold text-yellow-200">Annuler</button>
        <button type="button" onClick={() => finish(true)} className="min-h-12 rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">{pending.action}</button>
      </div>
    </dialog>
  ) : null;
  return { confirm, modal };
}
