"use client";

import Link from "next/link";
import Markdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useEffect, useState } from "react";
import { formActionUniverses } from "../../formaction/catalog";

type DynamicDeliverable = { id: string; title: string; content: string; recorded_at?: string };
type Item = { id: number; title: string; filename?: string; file_url?: string; created_at?: string };
type Deliverable = { sourceMessageId?: string; kind: string; universeId: string; skill: string; content: string; createdAt: string };
const base = () => (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
function headers(): Record<string, string> {
  for (const key of ["access_token", "token", "jwt", "lgd_token"]) {
    const token = window.localStorage.getItem(key)?.trim();
    if (token) return { Authorization: "Bearer " + token };
  }
  return {};
}
function AlexFormattedMessage({ content }: { content: string }) {
  return (
    <div className="min-w-0 space-y-3 whitespace-normal break-words text-[15px] leading-7 sm:text-base">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={["img"]}
        urlTransform={(url) => {
          const safe = defaultUrlTransform(url);
          return /^(https?:\/\/|mailto:)/i.test(safe) ? safe : "";
        }}
        components={{
          h1: ({ children }) => <h2 className="mt-5 text-xl font-bold leading-snug text-yellow-300 sm:text-2xl">{children}</h2>,
          h2: ({ children }) => <h3 className="mt-4 text-lg font-bold leading-snug text-yellow-200 sm:text-xl">{children}</h3>,
          h3: ({ children }) => <h4 className="mt-3 text-base font-bold text-yellow-200 sm:text-lg">{children}</h4>,
          h4: ({ children }) => <h5 className="font-semibold text-yellow-100">{children}</h5>,
          h5: ({ children }) => <h6 className="font-semibold text-yellow-100">{children}</h6>,
          h6: ({ children }) => <h6 className="font-medium text-yellow-100">{children}</h6>,
          p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-yellow-100">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 marker:text-yellow-300">{children}</ul>,
          ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-6 marker:text-yellow-300">{children}</ol>,
          li: ({ children }) => <li className="pl-1">{children}</li>,
          hr: () => <hr className="my-5 border-yellow-500/25" />,
          blockquote: ({ children }) => <blockquote className="space-y-2 border-l-2 border-yellow-500/60 pl-3 text-white/80">{children}</blockquote>,
          a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-yellow-200 underline underline-offset-4">{children}</a> : <span>{children}</span>,
          table: ({ children }) => <div className="max-w-full overflow-x-auto rounded-lg border border-yellow-500/25" tabIndex={0} role="region" aria-label="Tableau de Coach Alex"><table className="w-full min-w-max border-collapse text-left text-sm">{children}</table></div>,
          th: ({ children }) => <th className="border-b border-yellow-500/30 bg-yellow-500/10 px-3 py-2 font-semibold text-yellow-100">{children}</th>,
          td: ({ children }) => <td className="border-b border-white/10 px-3 py-2 align-top">{children}</td>,
          pre: ({ children }) => <pre className="max-w-full overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-3 text-sm leading-6">{children}</pre>,
          code: ({ children }) => <code className="rounded bg-white/5 px-1 font-mono text-[0.9em] text-yellow-100">{children}</code>,
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}


export default function DeliverablesPage() {
  const [dynamic, setDynamic] = useState<DynamicDeliverable[]>([]);
  const [dynamicSelected, setDynamicSelected] = useState<string | null>(null);
  const [dynamicError, setDynamicError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function loadDynamic() {
      try {
        if (!base()) throw new Error("Adresse du serveur indisponible.");
        const response = await fetch(base() + "/coach-profile", { credentials: "include", headers: headers(), cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Impossible de charger les livrables IA Live.");
        const data = await response.json();
        const profile = data.profile;
        if (!profile || typeof profile !== "object") throw new Error("Profil Business indisponible.");
        const scope = profile.coach_v2?.context?.startedAtISO;
        const project = profile.alex_business_project;
        const records = project?.business_memory_v4?.deliverables;
        const results = project?.business_memory_v4?.mission_results;
        const rows: DynamicDeliverable[] = [];
        if (scope && project?.offerDescription && project.offerDescription === profile.coach_v2?.context?.offerDescription && records && typeof records === "object") {
          for (const [id, raw] of Object.entries(records)) {
            const v = raw as Record<string, unknown> | null;
            if (!v || v.source !== "dynamic_mission_review" || v.status !== "accepted" || v.project_scope !== scope || results?.[id]?.status !== "completed" || results[id].project_scope !== scope || results[id].deliverable_key !== id || typeof v.content !== "string" || typeof v.title !== "string") continue;
            rows.push({ id, title: v.title, content: v.content, recorded_at: typeof v.recorded_at === "string" ? v.recorded_at : undefined });
          }
        }
        if (!controller.signal.aborted) setDynamic(rows.sort((a,b) => (b.recorded_at || "").localeCompare(a.recorded_at || "")));
      } catch (e) { if (!controller.signal.aborted) setDynamicError(e instanceof Error ? e.message : "Erreur de lecture IA Live."); }
    }
    void loadDynamic();
    return () => controller.abort();
  }, []);
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [document, setDocument] = useState<Deliverable | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [universeFilter, setUniverseFilter] = useState("");
  const [metadata, setMetadata] = useState<Record<number, Deliverable>>({});
  const [copied, setCopied] = useState(false);
  const [manageBusy, setManageBusy] = useState(false);
  const [manageError, setManageError] = useState("");
  async function manage(action: "rename" | "delete") {
    if (manageBusy || selected === null || !document) return;
    const id = selected;
    const item = items.find(x => x.id === id);
    if (!item) return;
    const title = action === "rename" ? window.prompt("Nouveau titre du livrable (120 caractères maximum)", item.title)?.trim() : undefined;
    if (action === "rename" && (!title || title === item.title)) return;
    if (title && title.length > 120) { setManageError("Le titre ne doit pas dépasser 120 caractères."); return; }
    if (action === "delete" && !window.confirm("Supprimer définitivement ce livrable ? Cette action est irréversible.")) return;
    setManageBusy(true); setManageError("");
    try {
      const response = await fetch(base() + (action === "rename" ? "/library/formaction/" + id + "/title" : "/library/" + id), {
        method: action === "rename" ? "PATCH" : "DELETE",
        credentials: "include", headers: { ...headers(), "Content-Type": "application/json" },
        ...(action === "rename" ? { body: JSON.stringify({ title }) } : {})
      });
      if (!response.ok) throw new Error("Impossible de " + (action === "rename" ? "renommer" : "supprimer") + " le livrable.");
      if (action === "rename") {
        const updated = await response.json();
        if (updated.id !== id || updated.title !== title) throw new Error("Renommage non confirmé.");
        setItems(old => old.map(x => x.id === id ? { ...x, title: updated.title } : x));
      } else {
        const result = await response.json();
        if (!result.ok) throw new Error("Suppression non confirmée.");
        setSelected(null); setDocument(null); setCopied(false);
        setReload(old => old + 1);
      }
    } catch (e) { setManageError(e instanceof Error ? e.message : "Erreur de gestion."); }
    finally { setManageBusy(false); }
  }
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    async function load() {
      try {
        if (!base()) throw new Error("Adresse du serveur indisponible.");
        const response = await fetch(base() + "/library/list", { credentials: "include", headers: headers(), signal: controller.signal, cache: "no-store" });
        if (response.status === 401) throw new Error("Session non reconnue. Reconnecte-toi à LGD puis ouvre de nouveau tes livrables.");
        if (!response.ok) throw new Error("Impossible de charger tes livrables.");
        const data = await response.json();
        const list: Item[] = Array.isArray(data) ? data : data.items || [];
        const candidates = list.filter(item => /(?:^|\/)lgd_formaction_v1__/.test(item.filename || item.file_url || ""));
        const loaded: Record<number, Deliverable> = {};
        for (let i = 0; i < candidates.length; i += 6) {
          await Promise.all(candidates.slice(i, i + 6).map(async item => {
            try {
              const raw = await fetch(base() + "/library/raw/" + item.id, { credentials: "include", headers: headers(), signal: controller.signal, cache: "no-store" });
              if (!raw.ok) return;
              const value = await raw.json();
              if (value.kind === "lgd_formaction_v1" && typeof value.content === "string") loaded[item.id] = value;
            } catch { /* Keep unreadable items visible in the unfiltered list. */ }
          }));
          if (controller.signal.aborted) return;
        }
        const seen = new Set<string>();
        const unique = [...candidates].sort((a,b) => b.id-a.id).filter(item => {
          const value = loaded[item.id];
          if (!value) return true;
          const key = JSON.stringify([value.universeId, value.skill, value.content]);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setMetadata(loaded);
        setItems(unique);
      } catch (e) { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Erreur de chargement."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (selected === null) return;
    const controller = new AbortController();
    setDocument(null); setCopied(false); setError("");
    async function read() {
      try {
        const response = await fetch(base() + "/library/raw/" + selected, { credentials: "include", headers: headers(), signal: controller.signal, cache: "no-store" });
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
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <select aria-label="Filtrer par univers" value={universeFilter} disabled={manageBusy} onChange={e => { setUniverseFilter(e.target.value); setSelected(null); setDocument(null); }} className="max-w-full rounded-xl border border-yellow-400/30 bg-[#11151c] px-4 py-3 text-sm text-white">
        <option value="">Tous les univers</option>
        <option value="dynamic_ia_live">Missions IA Live</option>
        {formActionUniverses.map(u => <option key={u.id} value={u.id}>{u.title}</option>)}
      </select>
      <span className="text-xs text-white/60">{items.length + dynamic.length} livrable(s) distinct(s)</span>
    </div>
    {dynamicError && <p role="alert" className="mt-4 text-red-300">{dynamicError}</p>}
    {(!universeFilter || universeFilter === "dynamic_ia_live") && <section className="mt-5 rounded-2xl border border-yellow-400/25 p-4">
      <h2 className="font-bold text-yellow-300">Missions IA Live — projet actuel</h2>
      <p className="mt-1 text-xs text-white/60">{dynamic.length} livrable(s) validé(s)</p>
      <div className="mt-3 space-y-2">{dynamic.filter(v => v.title.toLowerCase().includes(search.toLowerCase())).map(v => <button key={v.id} type="button" onClick={() => { setDynamicSelected(v.id); setSelected(null); setDocument(null); setCopied(false); }} aria-pressed={dynamicSelected === v.id} className={`block w-full rounded-xl border p-3 text-left text-yellow-300 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-300 ${dynamicSelected === v.id ? "border-yellow-400 bg-yellow-400/10 ring-1 ring-yellow-400/40" : "border-white/15 bg-[#11151c] hover:border-yellow-400/50"}`}><span className="flex flex-wrap items-center justify-between gap-2"><span className={dynamicSelected === v.id ? "font-bold" : ""}>{v.title}</span>{dynamicSelected === v.id && <span className="rounded-md bg-yellow-400 px-2 py-1 text-xs font-bold text-black">✓ Sélectionné</span>}</span><span className="block text-xs text-white/60">{v.recorded_at ? new Date(v.recorded_at).toLocaleString("fr-FR") : ""}</span></button>)}</div>
      {dynamic.filter(v => v.id === dynamicSelected).map(v => <div key={v.id} className="mt-4 rounded-xl border border-white/15 p-4"><div className="mb-4 flex flex-wrap gap-2"><button type="button" onClick={() => setDynamicSelected(null)} className="rounded-xl border border-yellow-400/40 px-3 py-2 text-sm">Fermer</button><button type="button" onClick={async () => { try { await navigator.clipboard.writeText(v.content); setCopied(true); } catch { setDynamicError("Impossible de copier le texte."); } }} className="rounded-xl bg-yellow-400 px-3 py-2 text-sm font-bold text-black">{copied ? "Texte copié ✓" : "Copier le livrable"}</button></div><AlexFormattedMessage content={v.content}/></div>)}
    </section>}
    {error && <p role="alert" className="mt-4 text-red-300">{error}</p>}
    {loading ? <p className="mt-5">Chargement…</p> : <div className="mt-5 grid gap-4 md:grid-cols-[1fr_2fr]">
      <div className="space-y-3">
        {items.filter(item => (!universeFilter || metadata[item.id]?.universeId === universeFilter) && item.title.toLowerCase().includes(search.toLowerCase())).map(item => <button key={item.id} disabled={manageBusy} onClick={() => { setManageError(""); setDynamicSelected(null); setSelected(item.id); }} aria-pressed={selected === item.id} className={`w-full rounded-2xl border p-4 text-left ${selected === item.id ? "border-yellow-400 bg-yellow-400/10" : "border-white/15 bg-[#11151c]"}`}><span className="block font-bold text-yellow-300">{item.title}</span><span className="mt-1 block text-xs text-yellow-200/80">{formActionUniverses.find(u => u.id === metadata[item.id]?.universeId)?.title || "FormAction"}</span><span className="mt-2 block text-xs text-white/60">{item.created_at ? new Date(item.created_at).toLocaleString("fr-FR") : ""}</span></button>)}
        {!!items.length && !items.some(item => (!universeFilter || metadata[item.id]?.universeId === universeFilter) && item.title.toLowerCase().includes(search.toLowerCase())) && <p className="text-sm text-white/65">Aucun livrable ne correspond à cette recherche.</p>}
        {!items.length && !error && <p className="text-sm text-white/65">Aucun livrable enregistré pour le moment.</p>}
      </div>
      <section className="min-w-0 rounded-2xl border border-white/15 bg-[#11151c] p-5">
        {document ? <><div className="mb-4 flex flex-wrap justify-end gap-2"><button type="button" disabled={manageBusy} onClick={() => void manage("rename")} className="rounded-xl border border-yellow-400/40 px-3 py-2 text-xs font-semibold text-yellow-300">Renommer</button><button type="button" disabled={manageBusy} onClick={() => void manage("delete")} className="rounded-xl border border-red-400/40 px-3 py-2 text-xs font-semibold text-red-300">Supprimer</button><button disabled={manageBusy} type="button" onClick={() => { setSelected(null); setDocument(null); setCopied(false); setError(""); }} className="rounded-xl border border-yellow-400/40 px-3 py-2 text-xs font-semibold text-yellow-300 hover:bg-yellow-400/10">Fermer le livrable ×</button></div><p className="text-xs text-yellow-300">{formActionUniverses.find(u => u.id === document.universeId)?.title || "FormAction"}</p><h2 className="mt-2 text-xl font-bold">{items.find(x => x.id === selected)?.title || document.skill}</h2>{manageError && <p role="alert" className="mt-3 text-sm text-red-300">{manageError}</p>}<div className="mt-5 text-white/85"><AlexFormattedMessage content={document.content} /></div><Link href={`/dashboard/coach-ia/conversation?livrable=${selected}`} className="mt-5 mr-3 inline-flex rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-black">Reprendre avec Alex →</Link><button onClick={async () => { try { await navigator.clipboard.writeText(document.content); setCopied(true); } catch { setError("Impossible de copier le texte."); } }} className="mt-5 rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-black">{copied ? "Texte copié ✓" : "Copier le livrable"}</button></> : <p className="text-sm text-white/60">{selected === null ? "Sélectionne un livrable pour le consulter." : error ? "Lecture indisponible." : "Chargement du document…"}</p>}
      </section>
    </div>}
  </main>;
}
