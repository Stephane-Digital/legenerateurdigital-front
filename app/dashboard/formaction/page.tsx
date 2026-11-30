"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formActionUniverses } from "./catalog";

export default function FormActionPage() {
  const [selected, setSelected] = useState("");
  useEffect(() => {
    const sync = () => setSelected(new URLSearchParams(window.location.search).get("univers") || "");
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const universe = formActionUniverses.find(item => item.id === selected);
  return (
    <main className="min-h-screen bg-gradient-to-br from-[#252c38] via-[#171e29] to-[#10151e] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/dashboard/coach-ia/v2" className="text-sm text-yellow-300 hover:underline">← Retour à Coach Alex</Link><Link href="/dashboard/coach-ia/livrables" className="rounded-xl border border-yellow-400/40 px-4 py-3 text-sm font-bold text-yellow-300">Mes livrables Business →</Link></div>
        <header className="mt-6 rounded-[28px] border border-yellow-400/20 bg-[#11151c] p-6 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ffcf39]">FormAction 360°</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{universe?.title || "Les 10 univers Business"}</h1>
          <p className="mt-3 text-sm leading-7 text-white/70">{universe?.description || "Choisis un univers pour développer tes compétences avec Coach Alex."}</p>
          {universe && <p className="mt-3 text-sm text-yellow-300">{universe.skills.length} compétences · À ton rythme</p>}
        </header>
        <nav aria-label="Univers Business" className="mt-6 flex flex-wrap gap-2">
          {formActionUniverses.map(item => <button key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => { window.history.replaceState(null, "", "?univers=" + item.id); setSelected(item.id); }} className={`rounded-xl border px-3 py-3 text-sm font-semibold ${selected === item.id ? "border-yellow-400 bg-yellow-400/15 text-yellow-300" : "border-white/15 bg-[#11151c] text-white/75 hover:border-yellow-400/50"}`}>{item.title}</button>)}
        </nav>
        {universe ? <section className="mt-8">
          <h2 className="text-xl font-bold">Choisis ta compétence</h2>
          <p className="mt-2 text-sm leading-6 text-white/65">Alex prépare un accompagnement adapté à ton projet. Tu peux modifier la demande avant de l’envoyer.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {universe.skills.map((skill, index) => <article key={skill} className="flex flex-col gap-3 rounded-2xl border border-yellow-400/20 bg-[#11151c] p-5">
              <span className="text-xs font-bold text-[#ffcf39]">{String(index + 1).padStart(2, "0")}</span>
              <h3 className="text-lg font-bold">{skill}</h3>
              <Link href={`/dashboard/coach-ia/conversation?formaction=${encodeURIComponent(universe.id)}&skill=${index}`} className="mt-auto rounded-xl border border-yellow-400/40 px-4 py-3 text-center text-sm font-semibold text-yellow-300 hover:bg-yellow-400/10">Travailler avec Alex →</Link>
            </article>)}
          </div>
        </section> : <p className="mt-8 text-white/65">Sélectionne un univers ci-dessus pour explorer ses compétences.</p>}
      </div>
    </main>
  );
}
