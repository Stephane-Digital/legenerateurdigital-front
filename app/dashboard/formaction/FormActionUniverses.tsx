"use client";

import { FaCompass, FaBook, FaCog, FaMobileAlt, FaPalette, FaUsers, FaEnvelope, FaShoppingCart, FaChartLine, FaBriefcase } from "react-icons/fa";
import { formActionUniverses } from "./catalog";

const icons = [FaCompass, FaBook, FaCog, FaMobileAlt, FaPalette, FaUsers, FaEnvelope, FaShoppingCart, FaChartLine, FaBriefcase];

export default function FormActionUniverses({ onOpenCoach }: { onOpenCoach: () => void }) {
  return (
    <section aria-labelledby="formaction-title" className="mt-6 rounded-[28px] border border-yellow-400/20 bg-[#11151c] p-3 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ffcf39]">TON DÉVELOPPEMENT BUSINESS</p>
      <h2 id="formaction-title" className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">FormAction <span className="text-[#ffcf39]">360°</span></h2>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">Apprends, applique et construis ton business. Explore les dix univers de compétences et retrouve Coach Alex pour avancer sur ton projet.</p>
      <p className="mt-2 text-xs text-white/55">Choisis un univers et travaille une compétence avec Coach Alex.</p>
      <div className="mt-6 grid grid-cols-1 items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {formActionUniverses.map((universe, index) => {
          const Icon = icons[index];
          return (
            <details key={universe.id} className="group rounded-2xl border border-yellow-400/20 bg-gradient-to-br from-[#161b23] to-[#0b0e13] transition hover:border-yellow-400/50">
              <summary className="flex min-h-40 cursor-pointer list-none flex-col gap-3 rounded-2xl p-3 sm:p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400 [&::-webkit-details-marker]:hidden">
                <div className="flex items-center justify-between">
                  <Icon aria-hidden="true" className="text-2xl text-[#ffcf39]" />
                  <span className="text-xs font-bold tracking-widest text-yellow-300/70">{String(index + 1).padStart(2, "0")}</span>
                </div>
                <h3 className="text-lg font-bold text-white">{universe.title}</h3>
                <p className="text-sm leading-6 text-white/65">{universe.description}</p>
                <span className="mt-auto text-xs font-semibold text-yellow-300">{universe.skills.length} compétences <span aria-hidden="true" className="group-open:hidden">＋</span><span aria-hidden="true" className="hidden group-open:inline">−</span></span>
              </summary>
              <ul className="space-y-2 border-t border-white/10 px-5 py-4 text-sm text-white/75">
                {universe.skills.map(skill => <li key={skill} className="flex gap-2"><span aria-hidden="true" className="text-yellow-400">•</span>{skill}</li>)}
              </ul>
              <div className="px-5 pb-5"><a href={`/dashboard/formaction?univers=${universe.id}`} className="block rounded-xl border border-yellow-400/50 px-4 py-3 text-center text-sm font-semibold text-yellow-300 hover:bg-yellow-400/10">Explorer cet univers →</a></div>
            </details>
          );
        })}
      </div>
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-white/10 bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-6 text-white/70">Besoin d'aide pour choisir ta prochaine action ?</p>
        <button type="button" onClick={onOpenCoach} className="min-h-11 rounded-xl border border-yellow-400/65 px-4 py-3 text-sm font-semibold text-white transition hover:bg-yellow-400/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400">Retrouver Coach Alex →</button>
      </div>
    </section>
  );
}
