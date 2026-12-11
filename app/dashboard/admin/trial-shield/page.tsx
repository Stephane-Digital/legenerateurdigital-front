"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Action = "allow" | "deny" | "revoke";
type Item = {
  id: number; created_at: string; mode: string; risk_score: number;
  recommended_decision: string; applied_decision: string; reason_codes: string[];
  prior_mailbox_grants: number; ip_grants_24h: number | null; ip_grants_7d: number | null;
  review_action: Action | null; expires_at: string | null; admin_user_id: number | null;
  review_reason: string | null; exception_active: boolean; already_granted: boolean;
};
type Data = {
  summary: {recorded: number; granted: number; reviewed: number; denied: number; simulated_limits: number};
  items: Item[]; total: number; page: number; page_size: number; mode: string;
};
const API = (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const labels: Record<string,string> = {allow:"Autoriser",review:"Examiner",deny:"Refuser",rate_limited:"Temporiser",revoke:"Révoquer"};
const reasons: Record<string,string> = {
  disposable_email_domain:"Domaine email jetable",email_domain_invalid:"Domaine invalide",
  email_domain_allowlisted:"Messagerie autorisée",email_domain_not_listed:"Domaine non répertorié",
  email_domain_check_unavailable:"Contrôle email indisponible",ip_many_grants_24h:"Nombreuses activations IP",
  ip_repeat_grants:"Activations IP répétées",mailbox_prior_trial_30d:"Boîte mail déjà bénéficiaire",
  ip_limit_24h:"Limite IP quotidienne",ip_limit_10m:"Limite IP courte",mailbox_limit_10m:"Limite boîte mail",
  admin_review_authorized:"Dérogation administrative",
};
const tones: Record<string,string> = {allow:"text-emerald-300",review:"text-amber-300",deny:"text-red-300",rate_limited:"text-orange-300"};
const panel = "rounded-2xl border border-yellow-600/25 bg-[#11100e] p-4";
const btn = "rounded-xl border border-yellow-600/30 px-3 py-2 text-sm font-semibold text-yellow-100 hover:bg-yellow-500/10 disabled:opacity-40";
const fmt = (n: number) => n.toLocaleString("fr-FR");
const date = (v: string) => new Date(v).toLocaleString("fr-FR");

export default function TrialShieldAdminPage() {
  const [draft,setDraft] = useState("");
  const [key,setKey] = useState("");
  const [data,setData] = useState<Data|null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const [page,setPage] = useState(1);
  const [status,setStatus] = useState("all");
  const [search,setSearch] = useState("");
  const [query,setQuery] = useState("");
  const [reload,setReload] = useState(0);
  const [confirm,setConfirm] = useState<{id:number;action:Action}|null>(null);
  const [notice,setNotice] = useState("");

  const request = useCallback(async (path:string, init?:RequestInit) => {
    const session = localStorage.getItem("access_token") || localStorage.getItem("lgd_token");
    if (!session) throw new Error("Connecte-toi avec ton compte administrateur LGD.");
    const result = await fetch(API + "/admin/trial-shield" + path, {
      ...init, credentials:"omit", cache:"no-store",
      headers:{Accept:"application/json",Authorization:"Bearer "+session,"X-LGD-Admin-Key":key,
        ...(init?.body ? {"Content-Type":"application/json"} : {})},
    });
    const body = await result.json().catch(()=>({}));
    if (!result.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Registre indisponible.");
    return body;
  },[key]);

  useEffect(()=>{
    if (!key) return;
    let active=true;
    setBusy(true);setError("");setData(null);
    const params=new URLSearchParams({page:String(page),status});
    if(query) params.set("check_id",query);
    request("/checks?"+params.toString()).then((body:Data)=>{if(active)setData(body);})
      .catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[key,page,status,query,reload,request]);

  async function apply() {
    if (!confirm || busy) return;
    const target=confirm;
    setBusy(true);setError("");setNotice("");
    const reason = {allow:"legitimate_user",deny:"confirmed_abuse",revoke:"administrative_correction"}[target.action];
    try {
      await request("/checks/"+target.id+"/review",{method:"POST",body:JSON.stringify({action:target.action,reason})});
      setNotice("Décision enregistrée pour TS-"+target.id+".");
      setConfirm(null);setReload(v=>v+1);
    } catch(e) {setError(e instanceof Error?e.message:"Décision non confirmée.");}
    finally {setBusy(false);}
  }

  return <section className="mx-auto max-w-7xl space-y-5 pb-12 text-white">
    <header className={panel+" bg-gradient-to-br from-[#211a0c] to-[#090909]"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-xs font-bold tracking-widest text-[#e9be55]">LGD · ADMINISTRATION</p>
        <h1 className="mt-2 text-3xl font-bold text-[#f5bf21]">Trial Shield</h1>
        <p className="mt-2 text-sm text-white/70">Surveillance des essais et décisions administratives.</p></div>
        <Link href="/dashboard/admin/ia-quotas" className={btn}>IA Quotas</Link>
      </div>
    </header>
    {!key ? <form className={panel+" max-w-xl space-y-3"} onSubmit={e=>{e.preventDefault();setKey(draft.trim());setDraft("");}}>
      <h2 className="text-lg font-semibold">Accès administrateur sécurisé</h2>
      <p className="text-sm text-white/70">Session administrateur LGD et clé d'administration requises. La clé reste en mémoire uniquement.</p>
      <label htmlFor="trial-admin-key" className="block text-sm">Clé administrateur</label>
      <input id="trial-admin-key" type="password" autoComplete="off" value={draft} onChange={e=>setDraft(e.target.value)}
        className="w-full rounded-xl border border-yellow-600/30 bg-black px-3 py-3" required minLength={32}/>
      <button className={btn} type="submit">Ouvrir Trial Shield</button>
    </form>: <>
      <div className="flex flex-wrap gap-2">
        <button className={btn} disabled={busy} onClick={()=>setReload(v=>v+1)}>Actualiser</button>
        <button className={btn} disabled={busy} onClick={()=>{setKey("");setData(null);setConfirm(null);setError("");setNotice("");}}>Verrouiller</button>
        {data && <span className="rounded-xl border border-white/15 px-3 py-2 text-sm">Mode : {data.mode}</span>}
      </div>
      {error && <p role="alert" className={panel+" text-red-200"}>{error}</p>}
      {notice && <p role="status" className={panel+" text-emerald-200"}>{notice}</p>}
      {busy && <p role="status" className="text-yellow-200">Chargement…</p>}
      {data && <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {[
            ["Contrôles enregistrés",data.summary.recorded,"text-yellow-300"],
            ["Essais attribués",data.summary.granted,"text-emerald-300"],
            ["Examens enregistrés",data.summary.reviewed,"text-amber-300"],
            ["Refus enregistrés",data.summary.denied,"text-red-300"],
            ["Limites simulées",data.summary.simulated_limits,"text-orange-300"],
          ].map(([label,value,tone])=><div key={String(label)} className={panel}>
            <p className="text-xs text-white/65">{label}</p><p className={"mt-2 text-2xl font-bold "+tone}>{fmt(Number(value))}</p>
          </div>)}
        </div>
        <p className="text-xs leading-relaxed text-white/60">Historique enregistré sur 30 jours. Les demandes réellement temporisées ne sont pas toutes journalisées. Les examens et refus sont des événements historiques, pas le nombre de dossiers encore ouverts. Aucun montant d'économie financière estimé.</p>
      </>}
      <div className={panel+" flex flex-wrap items-end gap-3"}>
        <label className="space-y-1 text-sm"><span className="block">Décision recommandée</span>
          <select value={status} onChange={e=>{setStatus(e.target.value);setPage(1);}}
            className="rounded-lg border border-white/20 bg-black p-2">
            <option value="all">Toutes</option>{Object.entries(labels).filter(([v])=>v!=="revoke").map(([v,l])=><option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();const n=search.trim().replace(/^TS-/i,"");if(n&&!/^\d{1,15}$/.test(n)){setError("Référence TS invalide.");return;}if(n&&Number(n)<1){setError("Référence TS invalide.");return;}setQuery(n);setPage(1);}}>
          <label className="space-y-1 text-sm"><span className="block">Référence du dossier</span>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="TS-123" className="w-40 rounded-lg border border-white/20 bg-black p-2"/>
          </label>
          <button className={btn} disabled={busy}>Rechercher</button>
          <button type="button" className={btn} onClick={()=>{setSearch("");setQuery("");setPage(1);}}>Effacer</button>
        </form>
      </div>
      {data && <div className="space-y-3">
        {data.items.length===0 && <p className={panel}>Aucun contrôle enregistré pour ces filtres.</p>}
        {data.items.map(item=><article key={item.id} className={panel+" space-y-3"}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-bold text-yellow-200">TS-{item.id}</h2><p className="text-xs text-white/60">{date(item.created_at)} · {item.mode}</p></div>
            <span className={"text-xl font-bold "+(tones[item.recommended_decision]||"text-white")}>{item.risk_score}/100</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#d4aa36]" style={{width:item.risk_score+"%"}}/></div>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p>Recommandation : <strong className={tones[item.recommended_decision]}>{labels[item.recommended_decision]}</strong></p>
            <p>Décision initiale : <strong className={tones[item.applied_decision]}>{labels[item.applied_decision]}</strong></p>
            <p className="text-white/70">Essais boîte mail : {item.prior_mailbox_grants}</p>
            <p className="text-white/70">Essais IP 24 h / 7 j : {item.ip_grants_24h??"—"} / {item.ip_grants_7d??"—"}</p>
          </div>
          <div className="flex flex-wrap gap-2">{item.reason_codes.map((r,i)=><span key={i} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-white/75">{reasons[r]||r}</span>)}</div>
          {item.review_action && <p className="text-sm text-yellow-100">Dernière décision admin : {labels[item.review_action]} · Admin #{item.admin_user_id}{item.expires_at?" · "+(item.exception_active?"Valable jusqu’au ":"Expirée le ")+date(item.expires_at):""}</p>}
          {item.already_granted && <p className="text-sm text-emerald-300">Activation déjà attribuée — dossier non modifiable.</p>}
          {item.mode==="enforce"&&item.applied_decision==="review"&&!item.already_granted&&<div className="flex flex-wrap gap-2">
            {(["allow","deny","revoke"] as Action[]).filter(a=>a!=="revoke"||Boolean(item.review_action&&item.review_action!=="revoke")).map(a=>
              <button key={a} className={btn} disabled={busy} onClick={()=>setConfirm({id:item.id,action:a})}>{a==="allow"?"Autoriser 24 h":labels[a]}</button>)}
          </div>}
        </article>)}
        <div className="flex items-center justify-between gap-2 text-sm">
          <button className={btn} disabled={busy||page<=1} onClick={()=>setPage(v=>v-1)}>Précédent</button>
          <span>Page {page} / {Math.max(1,Math.ceil(data.total/data.page_size))}</span>
          <button className={btn} disabled={busy||page*data.page_size>=data.total} onClick={()=>setPage(v=>v+1)}>Suivant</button>
        </div>
      </div>}
    </>}
    {confirm && <div role="dialog" aria-modal="true" aria-labelledby="trial-confirm-title" className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-black/80 p-4">
      <div className={panel+" w-full max-w-md space-y-4 shadow-2xl"}>
        <h2 id="trial-confirm-title" className="text-xl font-bold text-yellow-200">{labels[confirm.action]} — TS-{confirm.id}</h2>
        <p className="text-sm text-white/80">{confirm.action==="allow"?"Autoriser exceptionnellement ce dossier pendant 24 heures. Le prospect doit reprendre son lien encore valide et réussir les contrôles obligatoires.":confirm.action==="deny"?"Confirmer le refus pour abus établi. Aucun compte n’est créé.":"Révoquer la décision précédente et remettre le dossier en examen."}</p>
        {error&&<p role="alert" className="text-sm text-red-200">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><button className={btn} disabled={busy} onClick={()=>setConfirm(null)}>Annuler</button>
        <button className={btn+" bg-yellow-500/15"} disabled={busy} onClick={apply}>{busy?"Enregistrement…":"Confirmer"}</button></div>
      </div>
    </div>}
  </section>;
}
