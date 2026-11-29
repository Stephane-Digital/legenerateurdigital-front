"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formActionUniverses } from "../../formaction/catalog";

type Item = { id: number; title: string; filename?: string; file_url?: string; created_at?: string };
type Deliverable = { kind: string; universeId: string; skill: string; content: string; createdAt: string };
const base = () => (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
function headers(): Record<string, string> {
  for (const key of ["access_token", "lgd_token", "token", "jwt"]) {
    const token = window.localStorage.getItem(key)?.trim();
    if (token) return { Authorization: "Bearer " + token };
  }
  return {};
}
export default function DeliverablesPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [document, setDocument] = useState<Deliverable | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        if (!base() || !headers().Authorization) throw new Error("Reconnecte-toi pour consulter tes livrables.");
        const response = await fetch(base() + "/library/list", { headers: headers(), signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Impossible de charger tes livrables.");
        const data = await response.json();
        const list: Item[] = Array.isArray(data) ? data : data.items || [];
        setItems(list.filter(item => /(?:^|\/)lgd_formaction_v1__/.test(item.filename || item.file_url || "")));
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Erreur de chargement."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (selected === null) return;
    const controller = new AbortController();
    setDocument(null); setCopied(false); setError("");
    async function read() {
      try {
        const response = await fetch(base() + "/library/raw/" + selected, { headers: headers(), signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error("Impossible de lire ce livrable.");
        const data = await response.json();
        if (data.kind !== "lgd_formaction_v1" || typeof data.content !== "string") throw new Error("Contenu indisponible.");
        if (!controller.signal.aborted) setDocument(data);
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Erreur de lecture."); }
    }
    void read();
    return () => controller.abort();
  }, [selected]);
  return <main className="mx-auto max-w-6xl px-4 py-8 text-white sm:px-8">
    <Link href="/dashboard/coach-ia/v2" className="text-sm text-yellow-300 hover:underline">← Retour à Coach Alex</Link>
    <header className="mt-5 rounded-3xl border border-yellow-400/25 bg-gradient-to-br from-[#252c38] to-[#11151c] p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-[#ffcf39]">FormAction 360°</p>
      <h1 className="mt-2 text-3xl font-extrabold">Mes livrables Business</h1>
      <p className="mt-2 text-sm text-white/70">Retrouve les documents enregistrés avec Coach Alex, indépendamment de tes conversations.</p>
    </header>
    <input aria-label="Rechercher un livrable" placeholder="Rechercher un livrable…" value={search} onChange={e => setSearch(e.target.value)} className="mt-5 w-full rounded-xl border border-white/20 bg-[#11151c] p-3 text-sm" />
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    {loading ? <p className="mt-5">Chargement…</p> : <div className="mt-5 grid gap-4 md:grid-cols-[1fr_2fr]">
      <div className="space-y-3">
        {items.filter(item => item.title.toLowerCase().includes(search.toLowerCase())).map(item => <button key={item.id} onClick={() => setSelected(item.id)} aria-pressed={selected === item.id} className={`w-full rounded-2xl border p-4 text-left ${selected === item.id ? "border-yellow-400 bg-yellow-400/10" : "border-white/15 bg-[#11151c]"}`}><span className="block font-bold text-yellow-300">{item.title}</span><span className="mt-2 block text-xs text-white/60">{item.created_at ? new Date(item.created_at).toLocaleString("fr-FR") : ""}</span></button>)}
        {!items.length && !error && <p className="text-sm text-white/65">Aucun livrable enregistré pour le moment.</p>}
      </div>
      <section className="min-w-0 rounded-2xl border border-white/15 bg-[#11151c] p-5">
        {document ? <><p className="text-xs text-yellow-300">{formActionUniverses.find(u => u.id === document.universeId)?.title || "FormAction"}</p><h2 className="mt-2 text-xl font-bold">{document.skill}</h2><div className="mt-5 whitespace-pre-wrap break-words text-sm leading-7 text-white/85">{document.content}</div><button onClick={async () => { try { await navigator.clipboard.writeText(document.content); setCopied(true); } catch { setError("Impossible de copier le texte."); } }} className="mt-5 rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-black">{copied ? "Texte copié ✓" : "Copier le livrable"}</button></> : <p className="text-sm text-white/60">{selected === null ? "Sélectionne un livrable pour le consulter." : error ? "Lecture indisponible." : "Chargement du document…"}</p>}
      </section>
    </div>}
  </main>;
}
