"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formActionUniverses } from "./catalog";

type Progress = Record<string, Record<string, number>>;
const endpoint = () => (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "") + "/library/formaction/progress";
function headers(): Record<string, string> {
  for (const key of ["access_token", "token", "jwt", "lgd_token"]) {
    const token = window.localStorage.getItem(key)?.trim();
    if (token) return { Authorization: "Bearer " + token };
  }
  return {};
}
const labels = ["À découvrir", "En cours", "Livrable enregistré", "Compétence validée"];
const colors = ["text-white/60", "text-blue-300", "text-yellow-300", "text-green-400"];

export default function FormActionPage() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(endpoint(), { credentials: "include", headers: headers(), cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error("Impossible de charger la progression.");
        const data = await response.json();
        if (!data.states || typeof data.states !== "object") throw new Error("Progression indisponible.");
        if (!controller.signal.aborted) setProgress(data.states);
      }).catch(() => { if (!controller.signal.aborted) { setProgress(null); setError("Progression indisponible. Réessaie."); } });
    return () => controller.abort();
  }, [reload]);
  async function validate(universeId: string, skill: string) {
    if (busy || !progress || !window.confirm("Confirme que tu as réellement réalisé le travail associé à cette compétence.")) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(endpoint(), { method: "POST", credentials: "include", headers: { ...headers(), "Content-Type": "application/json" }, body: JSON.stringify({ universeId, skill, state: 3, confirmed: true }) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (data.state !== 3 || data.universeId !== universeId || data.skill !== skill) throw new Error();
      setProgress(old => ({ ...old, [universeId]: { ...old?.[universeId], [skill]: 3 } }));
    } catch { setError("Validation non confirmée. Réessaie."); }
    finally { setBusy(false); }
  }
  const [selected, setSelected] = useState("");
  useEffect(() => {
    const sync = () => setSelected(new URLSearchParams(window.location.search).get("univers") || "");
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const universe = formActionUniverses.find(item => item.id === selected);
  const count = universe && progress ? universe.skills.filter(skill => progress[universe.id]?.[skill] === 3).length : 0;
  const percent = universe ? Math.round(count * 100 / universe.skills.length) : 0;
  return (
    <main className="min-h-screen bg-gradient-to-br from-[#252c38] via-[#171e29] to-[#10151e] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-[1200px]">
        <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/dashboard/coach-ia/v2" className="text-sm text-yellow-300 hover:underline">← Retour à Coach Alex</Link><Link href="/dashboard/coach-ia/livrables" className="rounded-xl border border-yellow-400/40 px-4 py-3 text-sm font-bold text-yellow-300">Mes livrables Business →</Link></div>
        <header className="mt-6 rounded-[28px] border border-yellow-400/20 bg-[#11151c] p-6 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#ffcf39]">FormAction 360°</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{universe?.title || "Les 10 univers Business"}</h1>
          <p className="mt-3 text-sm leading-7 text-white/70">{universe?.description || "Choisis un univers pour développer tes compétences avec Coach Alex."}</p>
          {universe && <p className="mt-3 text-sm text-yellow-300">{universe.skills.length} compétences · À ton rythme</p>}
        {universe && progress && <div className="mt-4"><div className="flex justify-between text-sm text-yellow-300"><span>{count} / {universe.skills.length} compétences validées</span><span>{percent} %</span></div><div role="progressbar" aria-label="Progression de l’univers" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-yellow-400" style={{width: percent + "%"}} /></div></div>}
        </header>
        {error && <div role="alert" className="mt-3 text-sm text-red-300">{error} <button type="button" onClick={() => setReload(n => n + 1)} className="underline">Actualiser</button></div>}
        {!progress && !error && <p className="mt-3 text-sm text-white/60">Chargement de la progression…</p>}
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
              {progress && <p className={`text-xs font-semibold ${colors[progress[universe.id]?.[skill] ?? 0]}`}>● {labels[progress[universe.id]?.[skill] ?? 0]}</p>}
              <Link href={`/dashboard/coach-ia/conversation?formaction=${encodeURIComponent(universe.id)}&skill=${index}`} className="mt-auto rounded-xl border border-yellow-400/40 px-4 py-3 text-center text-sm font-semibold text-yellow-300 hover:bg-yellow-400/10">{(progress?.[universe.id]?.[skill] ?? 0) > 0 ? "Poursuivre avec Alex →" : "Travailler avec Alex →"}</Link>
              {progress && (progress[universe.id]?.[skill] ?? 0) > 0 && progress[universe.id]?.[skill] !== 3 && <button type="button" disabled={busy} onClick={() => void validate(universe.id, skill)} className="rounded-xl border border-green-400/40 px-4 py-2 text-sm font-semibold text-green-300 disabled:opacity-50">Valider ma compétence</button>}
            </article>)}
          </div>
        </section> : <p className="mt-8 text-white/65">Sélectionne un univers ci-dessus pour explorer ses compétences.</p>}
      </div>
    </main>
  );
}
