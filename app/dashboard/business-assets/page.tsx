"use client";

import { useEffect, useRef, useState } from "react";
import { LGDBusinessStatus } from "../components/LGDQuotaMonitor";
import {getAuthToken} from "../../lib/auth";
import {currentSession,clearSession,subscribeSession} from "../../lib/preprod-bridge/session-client";

type Asset = { id: string; filename: string; size_bytes: number; state: string; created_at: string };
type Inventory = { items: Asset[]; used_bytes: number; limit_bytes: number; max_file_bytes: number; max_files: number };
const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const token=()=>getAuthToken()||"";
const size = (n: number) => n >= 1048576 ? (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " Mio" : Math.ceil(n / 1024) + " Kio";
const category = (name: string) => /\.(png|jpe?g|webp|gif|svg)$/i.test(name) ? "Visuels" : /\.(pdf|docx?|txt|odt)$/i.test(name) ? "Documents" : "Ressources";
const btn = "rounded-xl border border-[#8b702d] px-4 py-2.5 text-sm font-medium text-yellow-100 transition-colors hover:bg-[#292113] focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400 disabled:opacity-40";
async function request(path: string, session: string, init: RequestInit = {}) {
  if (!base) throw new Error("Configuration API indisponible.");
  if (!session || token() !== session) throw new Error("Session expirée. Reconnectez-vous.");
  const res = await fetch(base + "/business-assets" + path, { ...init, cache: "no-store", credentials: "include", headers: { Authorization: "Bearer " + session } });
  if (token() !== session) throw new Error("Session modifiée. Actualisez la page.");
  if (!res.ok) {
    if(res.status===401){const owner=currentSession();if(owner?.marker===session)clearSession(owner);}
    const data = await res.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" ? data.detail : "Opération impossible (" + res.status + ").");
  }
  return res;
}
export default function BusinessAssetsPage() {
  const [data, setData] = useState<Inventory | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("Tous");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Asset | null>(null);
  const session = useRef("");
  const lock = useRef(false);
  const alive = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  async function load() {
    const captured=session.current;
    const res = await request("", captured);
    const next: Inventory = await res.json();
    if (alive.current && token() === captured && session.current===captured) setData(next);
  }
  async function run(label: string, action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(label); setError(""); setNotice("");
    try { if(!session.current||token()!==session.current)throw Error("Session modifiée.");await action(); }
    catch (e) { if (alive.current) { setError(e instanceof Error ? e.message : "Erreur inattendue."); if (token() !== session.current) { setData(null); setSelected(null); } } }
    finally { lock.current = false; if (alive.current) setBusy(""); }
  }
  useEffect(() => {
    alive.current = true; session.current = token();
    void run("Chargement", load);
    const changed = () => { if (token() !== session.current) { setData(null);setSelected(null);setQuery("");setFilter("Tous");setNotice("");setError("Session modifiée. Reconnectez-vous."); } };
    const stop=subscribeSession(changed);
    return () => {
      alive.current = false;
      stop();
    };
  }, []);
  function upload(file: File) {
    if (!data) return;
    void run("Importation", async () => {
      if (!file.size || file.size > data.max_file_bytes) throw new Error("Fichier vide ou trop volumineux.");
      if (data.items.length >= data.max_files || data.used_bytes + file.size > data.limit_bytes) throw new Error("Limite de stockage atteinte.");
      const body = new FormData(); body.append("file", file);
      try { await request("", session.current, { method: "POST", body }); }
      catch (e) { await load().catch(() => {}); throw e; }
      await load(); setExpanded(true); setNotice("Fichier importé.");
    });
  }
  function download(asset: Asset) {
    void run("Téléchargement", async () => {
      const res = await request("/" + encodeURIComponent(asset.id) + "/download", session.current);
      const blob = await res.blob();
      if (!alive.current || token() !== session.current) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = asset.filename; document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
  }
  function remove(asset: Asset) {
    void run("Suppression", async () => {
      try { await request("/" + encodeURIComponent(asset.id), session.current, { method: "DELETE" }); }
      catch (e) { await load().catch(() => {}); throw e; }
      setSelected(null); await load(); setNotice("Fichier supprimé.");
    });
  }
  const visible = (data?.items || []).filter(a => a.filename.toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")) && (filter === "Tous" || category(a.filename) === filter));
  const percent = data && data.limit_bytes > 0 ? Math.min(100, Math.max(0, data.used_bytes / data.limit_bytes * 100)) : 0;
  return <main className="mx-auto max-w-6xl space-y-5 px-3 py-5 text-white sm:px-8 sm:py-8">
    <header className="rounded-2xl border border-[#59471e] bg-gradient-to-br from-[#211b0d] to-[#090909] p-5 shadow-lg sm:p-7">
      <p aria-live="polite"><LGDBusinessStatus className="text-xs font-semibold tracking-widest" /></p>
      <h1 className="mt-3 text-3xl font-bold text-yellow-200 sm:text-4xl">Mon patrimoine Business</h1>
      <p className="mt-3 max-w-2xl text-white/70">Centralisez vos fichiers professionnels dans votre espace privé. Vos documents restent accessibles depuis votre compte.</p>
      <p className="mt-4 text-sm text-yellow-100">🔒 Stockage privé européen · Aucun token IA consommé</p>
    </header>
    {data && <section className="rounded-2xl border border-yellow-500/20 bg-[#101010] p-5">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold text-yellow-100">Mon stockage</h2><span>{size(data.used_bytes)} / {size(data.limit_bytes)}</span></div>
      <div role="progressbar" aria-label="Stockage utilisé" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#30291c]"><div className="h-full rounded-full bg-gradient-to-r from-[#a67c22] to-[#facc59]" style={{ width: `${percent}%`, minWidth: percent > 0 ? 4 : 0 }}/></div>
      <p className="mt-2 text-xs text-yellow-200/80">{percent.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} % utilisé</p>
      <p className="mt-2 text-sm text-white/65">{data.items.length} / {data.max_files} fichiers · {size(data.max_file_bytes)} maximum par fichier</p>
    </section>}
    <section className="rounded-2xl border border-yellow-500/20 bg-[#101010] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold text-yellow-100">Mes fichiers</h2><div className="flex flex-wrap gap-2">
      <button className={btn} disabled={!!busy} onClick={() => void run("Chargement", load)}>Actualiser</button>
      <button className="rounded-xl bg-yellow-500 px-4 py-2 font-semibold text-black disabled:opacity-40" disabled={!!busy || !data} onClick={() => input.current?.click()}>+ Importer un fichier</button>
      <input ref={input} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }}/></div></div>
      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]"><input aria-label="Rechercher un fichier" placeholder="Rechercher un fichier…" className="min-w-0 flex-1 rounded-xl border border-yellow-500/20 bg-black p-3" value={query} onChange={e => { setQuery(e.target.value); setExpanded(true); }}/>
      <select aria-label="Type de fichier" className="rounded-xl border border-yellow-500/20 bg-black p-3" value={filter} onChange={e => { setFilter(e.target.value); setExpanded(true); }}>{["Tous","Documents","Visuels","Ressources"].map(c => <option key={c}>{c}</option>)}</select></div>
      {busy && <p role="status" className="mt-4 flex items-center gap-3 rounded-xl border border-[#59471e] bg-[#211b0d] p-3 text-yellow-200"><span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-yellow-500/30 border-t-yellow-400"/> {busy}…</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 p-3 text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-4 text-green-300">{notice}</p>}
      {data && !visible.length && <p className="py-12 text-center text-white/60">{data.items.length ? "Aucun fichier correspondant." : "Votre patrimoine est vide. Importez votre premier fichier."}</p>}
      {data && <button type="button" className={btn + " mt-4 flex w-full items-center justify-between gap-3"} aria-expanded={expanded} aria-controls="business-assets-list" onClick={() => setExpanded(v => !v)}><span>{expanded ? "Masquer les fichiers" : "Afficher les fichiers"} ({visible.length})</span><span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span></button>}
      <div id="business-assets-list" hidden={!expanded}><div className="mt-3 grid gap-3">{visible.map(a => <article key={a.id} className="flex flex-col gap-3 rounded-xl border border-yellow-500/15 bg-black/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3"><span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#59471e] bg-[#211b0d] text-xl">{category(a.filename) === "Visuels" ? "🖼️" : category(a.filename) === "Documents" ? "📄" : "📁"}</span><div className="min-w-0"><p className="break-words font-medium">{a.filename}</p><p className="mt-1 text-xs text-white/60">{category(a.filename)} · {size(a.size_bytes)} · {new Date(a.created_at).toLocaleDateString("fr-FR")} · {a.state === "ready" ? "Disponible" : a.state === "deleting" ? "Suppression à reprendre" : "Import incomplet"}</p></div></div>
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex"><button className={btn} disabled={!!busy || a.state !== "ready"} onClick={() => download(a)}>Télécharger</button><button className="rounded-xl border border-red-500/30 px-3 py-2.5 text-sm text-red-200 hover:bg-red-950/40 disabled:opacity-40" disabled={!!busy} onClick={() => setSelected(a)}>Supprimer</button></div>
      </article>)}</div></div>
    </section>
    {selected && <div className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/80 p-4" onKeyDown={e => { if (e.key === "Escape" && !busy) setSelected(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="delete-title" className="w-full max-w-md rounded-3xl border border-yellow-500/40 bg-[#111] p-6 shadow-2xl">
        <h2 id="delete-title" className="text-xl font-bold text-yellow-200">Supprimer ce fichier ?</h2><p className="mt-3 break-all text-white/80">{selected.filename}</p><p className="mt-3 text-sm text-white/65">Cette action est définitive.</p>
        {error && <p role="alert" className="mt-3 text-red-200">{error}</p>}
        <div className="mt-5 flex justify-end gap-3"><button autoFocus className={btn} disabled={!!busy} onClick={() => setSelected(null)}>Annuler</button><button className="rounded-xl bg-red-700 px-4 py-2 text-white disabled:opacity-40" disabled={!!busy} onClick={() => remove(selected)}>{busy ? "Suppression…" : "Confirmer"}</button></div>
      </section></div>}
  </main>;
}
