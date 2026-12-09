"use client";

import { useEffect, useRef, useState } from "react";

type Asset = { id: string; filename: string; size_bytes: number; state: string; created_at: string };
type Inventory = { items: Asset[]; used_bytes: number; limit_bytes: number; max_file_bytes: number; max_files: number };
const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const token = () => localStorage.getItem("access_token") || localStorage.getItem("lgd_token") || localStorage.getItem("token") || localStorage.getItem("jwt") || "";
const size = (n: number) => n >= 1048576 ? (n / 1048576).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " Mio" : Math.ceil(n / 1024) + " Kio";
const category = (name: string) => /\.(png|jpe?g|webp|gif|svg)$/i.test(name) ? "Visuels" : /\.(pdf|docx?|txt|odt)$/i.test(name) ? "Documents" : "Ressources";
const btn = "rounded-xl border border-yellow-500/30 px-4 py-2 text-sm text-yellow-100 hover:bg-yellow-500/10 disabled:opacity-40";
async function request(path: string, session: string, init: RequestInit = {}) {
  if (!base) throw new Error("Configuration API indisponible.");
  if (!session || token() !== session) throw new Error("Session expirée. Reconnectez-vous.");
  const res = await fetch(base + "/business-assets" + path, { ...init, cache: "no-store", credentials: "include", headers: { Authorization: "Bearer " + session } });
  if (token() !== session) throw new Error("Session modifiée. Actualisez la page.");
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(typeof data?.detail === "string" ? data.detail : "Opération impossible (" + res.status + ").");
  }
  return res;
}
export default function BusinessAssetsPage() {
  const [data, setData] = useState<Inventory | null>(null);
  const [query, setQuery] = useState("");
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
    const res = await request("", session.current);
    const next: Inventory = await res.json();
    if (alive.current && token() === session.current) setData(next);
  }
  async function run(label: string, action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(label); setError(""); setNotice("");
    try { await action(); }
    catch (e) { if (alive.current) { setError(e instanceof Error ? e.message : "Erreur inattendue."); if (token() !== session.current) { setData(null); setSelected(null); } } }
    finally { lock.current = false; if (alive.current) setBusy(""); }
  }
  useEffect(() => {
    alive.current = true; session.current = token();
    void run("Chargement", load);
    const changed = () => { if (token() !== session.current) { setData(null); setSelected(null); setError("Session modifiée. Actualisez la page."); } };
    window.addEventListener("storage", changed);
    return () => { alive.current = false; window.removeEventListener("storage", changed); };
  }, []);
  function upload(file: File) {
    if (!data) return;
    void run("Importation", async () => {
      if (!file.size || file.size > data.max_file_bytes) throw new Error("Fichier vide ou trop volumineux.");
      if (data.items.length >= data.max_files || data.used_bytes + file.size > data.limit_bytes) throw new Error("Limite de stockage atteinte.");
      const body = new FormData(); body.append("file", file);
      try { await request("", session.current, { method: "POST", body }); }
      catch (e) { await load().catch(() => {}); throw e; }
      await load(); setNotice("Fichier importé.");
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
  return <main className="mx-auto max-w-6xl space-y-6 p-4 text-white sm:p-8">
    <header className="rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-[#211b0d] to-[#090909] p-6 sm:p-9">
      <p className="text-xs font-semibold tracking-widest text-green-300">● IA Business Active</p>
      <h1 className="mt-3 text-3xl font-bold text-yellow-200 sm:text-4xl">Mon patrimoine Business</h1>
      <p className="mt-3 max-w-2xl text-white/70">Centralisez vos fichiers professionnels dans votre espace privé. Vos documents restent accessibles depuis votre compte.</p>
      <p className="mt-4 text-sm text-yellow-100">🔒 Stockage privé européen · Aucun token IA consommé</p>
    </header>
    {data && <section className="rounded-2xl border border-yellow-500/20 bg-[#101010] p-5">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold text-yellow-100">Mon stockage</h2><span>{size(data.used_bytes)} / {size(data.limit_bytes)}</span></div>
      <progress className="mt-3 h-3 w-full accent-yellow-500" value={data.used_bytes} max={data.limit_bytes}/>
      <p className="mt-2 text-sm text-white/65">{data.items.length} / {data.max_files} fichiers · {size(data.max_file_bytes)} maximum par fichier</p>
    </section>}
    <section className="rounded-2xl border border-yellow-500/20 bg-[#101010] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold text-yellow-100">Mes fichiers</h2><div className="flex flex-wrap gap-2">
      <button className={btn} disabled={!!busy} onClick={() => void run("Chargement", load)}>Actualiser</button>
      <button className="rounded-xl bg-yellow-500 px-4 py-2 font-semibold text-black disabled:opacity-40" disabled={!!busy || !data} onClick={() => input.current?.click()}>+ Importer un fichier</button>
      <input ref={input} type="file" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }}/></div></div>
      <div className="mt-5 flex flex-wrap gap-3"><input aria-label="Rechercher un fichier" placeholder="Rechercher un fichier…" className="min-w-0 flex-1 rounded-xl border border-yellow-500/20 bg-black p-3" value={query} onChange={e => setQuery(e.target.value)}/>
      <select aria-label="Type de fichier" className="rounded-xl border border-yellow-500/20 bg-black p-3" value={filter} onChange={e => setFilter(e.target.value)}>{["Tous","Documents","Visuels","Ressources"].map(c => <option key={c}>{c}</option>)}</select></div>
      {busy && <p role="status" className="mt-4 animate-pulse text-yellow-200">◌ {busy}…</p>}
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-500/30 p-3 text-red-200">{error}</p>}
      {notice && <p role="status" className="mt-4 text-green-300">{notice}</p>}
      {data && !visible.length && <p className="py-12 text-center text-white/60">{data.items.length ? "Aucun fichier correspondant." : "Votre patrimoine est vide. Importez votre premier fichier."}</p>}
      <div className="mt-4 grid gap-3">{visible.map(a => <article key={a.id} className="flex flex-col gap-3 rounded-xl border border-yellow-500/15 bg-black/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><p className="break-all font-medium">{a.filename}</p><p className="mt-1 text-xs text-white/60">{category(a.filename)} · {size(a.size_bytes)} · {new Date(a.created_at).toLocaleDateString("fr-FR")} · {a.state === "ready" ? "Disponible" : a.state === "deleting" ? "Suppression à reprendre" : "Import incomplet"}</p></div>
        <div className="flex flex-wrap gap-2"><button className={btn} disabled={!!busy || a.state !== "ready"} onClick={() => download(a)}>Télécharger</button><button className={btn + " text-red-200"} disabled={!!busy} onClick={() => setSelected(a)}>Supprimer</button></div>
      </article>)}</div>
    </section>
    {selected && <div className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/80 p-4" onKeyDown={e => { if (e.key === "Escape" && !busy) setSelected(null); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="delete-title" className="w-full max-w-md rounded-3xl border border-yellow-500/40 bg-[#111] p-6 shadow-2xl">
        <h2 id="delete-title" className="text-xl font-bold text-yellow-200">Supprimer ce fichier ?</h2><p className="mt-3 break-all text-white/80">{selected.filename}</p><p className="mt-3 text-sm text-white/65">Cette action est définitive.</p>
        {error && <p role="alert" className="mt-3 text-red-200">{error}</p>}
        <div className="mt-5 flex justify-end gap-3"><button autoFocus className={btn} disabled={!!busy} onClick={() => setSelected(null)}>Annuler</button><button className="rounded-xl bg-red-700 px-4 py-2 text-white disabled:opacity-40" disabled={!!busy} onClick={() => remove(selected)}>{busy ? "Suppression…" : "Confirmer"}</button></div>
      </section></div>}
  </main>;
}
