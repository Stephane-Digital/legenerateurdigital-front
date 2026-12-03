"use client";

import { useEffect, useRef, type ReactNode } from "react";

const phases = ["Ton projet", "Ton objectif", "Ton offre", "Le besoin", "Le résultat", "Ta situation", "Tes blocages", "Tes clients", "Tes canaux", "Ton temps"];

export default function SmartOnboarding({ step, total, children, navigation, onLegacy }: {
  step: number;
  total: number;
  children: ReactNode;
  navigation: ReactNode;
  onLegacy: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current !== step) {
      previous.current = step;
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "nearest" });
    }
  }, [step]);
  const progress = Math.round(((step + 1) / total) * 100);
  return (
    <section aria-label="Questionnaire Coach Alex" className="mx-auto w-full min-w-0 max-w-3xl rounded-3xl border border-[#544321] bg-[#090d13] p-4 text-white shadow-xl sm:p-10">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-2xl border border-yellow-400/30 bg-yellow-400/10 text-xl text-yellow-300">✦</div>
          <div><p className="text-xl font-bold text-yellow-300">Coach Alex IA</p><p className="text-xs text-white/60">Ton partenaire stratégique business</p></div>
        </div>
        <button type="button" onClick={onLegacy} className="min-h-11 rounded-xl px-2 text-xs text-white/70 underline underline-offset-4 focus-visible:outline focus-visible:outline-yellow-300">Interface classique</button>
      </header>
      <div className="mt-8">
        <div className="flex justify-between gap-2 text-xs font-medium text-yellow-200"><span>Étape {step + 1} sur {total}</span><span>{progress} %</span></div>
        <div role="progressbar" aria-label="Progression du questionnaire" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-yellow-400 motion-safe:transition-all" style={{width: progress + "%"}} /></div>
        <h2 ref={heading} tabIndex={-1} className="mt-6 text-3xl font-semibold tracking-tight text-white outline-none sm:text-4xl">{phases[step] || "Ton projet"}</h2>
        <p className="mt-2 text-base leading-7 text-white/70">Avance à ton rythme. Tu peux revenir à une question précédente.</p>
      </div>
      <div className="mt-6 min-w-0 rounded-2xl border border-white/10 bg-[#11151c] p-4 sm:p-8 [&_textarea]:max-w-full [&_textarea]:text-base [&_button]:min-h-14 [&_button]:text-base [&_button]:leading-relaxed [&_button]:break-words [&_button]:focus-visible:outline [&_button]:focus-visible:outline-yellow-300">
        {children}
      </div>
      <div className="mt-5 [&_button]:min-h-12 [&_button]:text-base [&_button]:disabled:opacity-50">{navigation}</div>
      <p className="mt-5 text-center text-xs leading-5 text-white/50">Le Générateur Digital · FormAction</p>
    </section>
  );
}
