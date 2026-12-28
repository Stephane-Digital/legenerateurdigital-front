"use client";
import { useEffect, useRef, useState } from "react";
import ui from "./intertools.module.css";
import StrategyAdvice, { strategyEnabled, defaultParams, fetchAdvice, type PreparedAdvice, type AdviceParams } from "./StrategyAdvice";
import { takeHandoff } from "./adviceHandoff";

type Asset = { id: string; filename: string; size_bytes: number };
type ExcerptRef = {asset_id:string;sha256:string;excerpt_sha256:string;offset:number;length:number;version:number};
type Preview = {ref:ExcerptRef;filename:string;excerpt:string;partial:boolean};
const textual = (a:Asset) => /\.(txt|md|csv|pdf|docx)$/i.test(a.filename);
type Work = { id: string; tool: string; goal: string; prompt: string; created_at: string; status: string; assets: Asset[]; missing_count: number; review_note?: string; content_ready?:boolean; content_count?:number; prompt_available?:boolean; prompt_version?:number };
type State = { scope: string; offer: string; catalog: Record<string, {label:string; goals: Record<string,string>}>; assets: Asset[]; records: Work[]; content_enabled?:boolean };
const enabled = process.env.NEXT_PUBLIC_LGD_ALEX_INTERTOOLS === "true";
const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
const token = () => localStorage.getItem("access_token") || localStorage.getItem("lgd_token") || localStorage.getItem("token") || localStorage.getItem("jwt") || "";
const urls: Record<string,string> = {canva:"https://www.canva.com/ai/", systemeio:"https://systeme.io/", stan:"https://stan.store/"};
const btn = "rounded-xl border border-yellow-400/40 px-4 py-2 text-sm font-semibold text-yellow-100 hover:bg-yellow-400/10 disabled:opacity-40 " + ui.action;
const field = "w-full rounded-xl border border-yellow-400/20 bg-[#0b0f16] p-3 text-white " + ui.field;
const panel = "rounded-2xl p-5 space-y-4 " + ui.panel;
const names: Record<string,string> = {prepared:"Prompt préparé",user_reviewed:"Relu et confirmé par toi",evidence_missing:"Fichier manquant — à vérifier"};

function rankAsset(a: Asset, goal: string) {
  const visual = /\.(png|jpe?g|webp|pdf)$/i.test(a.filename);
  const written = /\.(txt|docx|pdf|html|md)$/i.test(a.filename);
  return (goal === "carousel" || goal === "visual" || goal === "ebook") ? Number(visual) : Number(written);
}

export default function InterToolsPage() {
  const [data,setData] = useState<State|null>(null);
  const [tool,setTool] = useState("");
  const [goal,setGoal] = useState("");
  const [brief,setBrief] = useState("");
  const [autoBrief,setAutoBrief] = useState("");
  const [reuse,setReuse] = useState("");
  const [includeContent,setIncludeContent] = useState(false);
  const [extractIds,setExtractIds] = useState<string[]>([]);
  const [excerptQuery,setExcerptQuery] = useState("");
  const [previews,setPreviews] = useState<Preview[]>([]);
  const [approved,setApproved] = useState(false);
  const [extractErrors,setExtractErrors] = useState<string[]>([]);
  const [selected,setSelected] = useState("");
  const [ids,setIds] = useState<string[]>([]);
  const [note,setNote] = useState("");
  const [confirmed,setConfirmed] = useState(false);
  const [query,setQuery] = useState("");
  const [assetQuery,setAssetQuery] = useState("");
  const [filter,setFilter] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [canvaFallback,setCanvaFallback] = useState(false);
  const session = useRef("");
  const alive = useRef(false);
  const lock = useRef(false);
  const pending = useRef<{fingerprint:string; id:string}|null>(null);
  const current = data?.records.find(r => r.id === selected);

  function validSession() {
    return alive.current && Boolean(session.current) && token() === session.current;
  }
  async function request(path="", body?:unknown) {
    if (!enabled || !base) throw new Error("Module ou configuration API indisponible.");
    if (!validSession()) throw new Error("Session modifiée. Reconnecte-toi.");
    const result = await fetch(base + "/coach-intertools" + path, {
      method: body === undefined ? "GET" : "POST", cache:"no-store",
      headers:{Authorization:"Bearer "+session.current, ...(body===undefined?{}:{"Content-Type":"application/json"})},
      ...(body === undefined ? {} : {body:JSON.stringify(body)})
    });
    const output = await result.json().catch(() => null);
    if (!validSession()) throw new Error("Session modifiée.");
    if (!result.ok || !output) throw new Error(typeof output?.detail==="string"?output.detail:"Opération impossible ("+result.status+").");
    return output;
  }
  function clearPreviews(){setPreviews([]);setApproved(false);setExtractErrors([]);}
  function clearExtraction(){clearPreviews();setExtractIds([]);setExcerptQuery("");}
  function clearSelection() {clearExtraction();setIncludeContent(false);setSelected("");setIds([]);setNote("");setConfirmed(false);setReuse("");}
  function invalidateSession() {
    session.current=""; pending.current=null; setData(null); clearSelection();
    setTool("");setGoal("");setBrief("");setAutoBrief("");setQuery("");setAssetQuery("");setFilter("");
    setNotice("");setCanvaFallback(false);setError("Session modifiée. Actualise la page.");
  }
  async function load() {
    const next: State = await request();
    if (validSession()) {
      if (data && (data.scope !== next.scope || data.offer !== next.offer)) {
        clearSelection(); setTool(""); setGoal(""); setBrief(""); setAutoBrief(""); pending.current=null;
      }
      setData(next);
      if (!data && next.records.length) setTool(next.records[0].tool);
    }
    return next;
  }
  async function run(action:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try {await action();}
    catch(e) {if(alive.current){if(!validSession())invalidateSession();else setError(e instanceof Error?e.message:"Erreur inattendue.");}}
    finally {lock.current=false;if(alive.current)setBusy(false);}
  }
  useEffect(()=>{
    if(!enabled)return;
    alive.current=true;session.current=token();
    void run(async()=>{
      const next=await load();
      if(!strategyEnabled||!validSession()||!new URLSearchParams(window.location.search).has("handoff"))return;
      const params=defaultParams(window.location.search);
      let handoff=null;
      try{handoff=takeHandoff(sessionStorage,window.location.search);}catch{/* Storage disabled */}
      const clean=new URL(window.location.href);clean.searchParams.delete("handoff");
      window.history.replaceState(window.history.state,"",clean.pathname+clean.search+clean.hash);
      if(!handoff)throw new Error("Le lien du conseil a expiré. Obtiens à nouveau un conseil avant de préremplir.");
      const fresh=await verifyAdvice(next,params,handoff.ownerKey);
      if(!validSession()||fresh.signature!==handoff.signature)throw new Error("Le conseil ou le projet a changé. Obtiens à nouveau un conseil avant de préremplir.");
      applyVerifiedAdvice(fresh,next);
    });
    function check(){if(session.current&&!validSession())invalidateSession();}
    window.addEventListener("storage",check);window.addEventListener("focus",check);
    const interval=window.setInterval(check,1000);
    return()=>{alive.current=false;window.removeEventListener("storage",check);window.removeEventListener("focus",check);window.clearInterval(interval);};
    // Initial session capture only; a different account must reload the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  function open(w:Work) {
    setCanvaFallback(false);clearExtraction();setSelected(w.id);setIds(w.assets.map(a=>a.id));setNote(w.review_note||"");setConfirmed(false);setAssetQuery("");
  }
  function copyPrompt(openCanva = false) {
    if (!data || !current || lock.current || current.prompt_available === false) return;
    if (openCanva && current.tool !== "canva") return;
    setCanvaFallback(false);
    void run(async()=>{
      if (!validSession()) throw new Error("Session modifiée");
      const latest:State = await request();
      const fresh = latest.records.find(r=>r.id===current.id);
      if (latest.scope!==data.scope || latest.offer!==data.offer || !fresh ||
          fresh.prompt_available===false || fresh.prompt!==current.prompt ||
          fresh.tool!==current.tool) {
        setData(latest);
        throw new Error("Prompt ou sources modifiés. Relis le travail avant de copier.");
      }
      if (!validSession()) throw new Error("Session modifiée");
      if (!navigator.clipboard?.writeText) throw new Error("Copie indisponible. Sélectionne le prompt et copie-le manuellement.");
      try { await navigator.clipboard.writeText(fresh.prompt); }
      catch { throw new Error("Le navigateur a refusé la copie. Sélectionne le prompt et copie-le manuellement."); }
      if (!validSession()) throw new Error("Session modifiée");
      if (!openCanva) { setNotice("Prompt copié."); return; }
      // Never put Business data in a URL. Open the trusted destination only after
      // confirmed clipboard write, and cut opener access before navigation.
      let tab:Window|null = null;
      try {
        tab = window.open("about:blank","_blank");
        if (tab && !tab.closed) {
          tab.opener = null;
          tab.location.replace(urls.canva);
          setNotice("Prompt copié. Dans Canva IA, colle-le puis lance la génération.");
          return;
        }
      } catch { try { tab?.close(); } catch { /* browser denied access */ } }
      setCanvaFallback(true);
      setNotice("Prompt copié. Le nouvel onglet est bloqué : utilise le lien Canva IA ci-dessous, puis colle le prompt.");
    });
  }
  function generate() {
    if(!data||!tool||!goal)return;
    void run(async()=>{
      const payload={scope:data.scope,offer:data.offer,tool,goal,brief,reuse_id:reuse||null,...(data.content_enabled?{include_content:includeContent}:{})};
      const fingerprint=JSON.stringify(payload);
      if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,id:crypto.randomUUID()};
      const r:Work=await request("/prompts",{...payload,request_id:pending.current.id});
      const next=await load();
      if(next.scope!==data.scope||next.offer!==data.offer||!next.records.some(x=>x.id===r.id))throw new Error("Projet modifié. Recharge la page.");
      pending.current=null;open(r);setNotice("Prompt enregistré dans ta mémoire Business.");
    });
  }
  function save() {
    if(!data||!current||!confirmed||!ids.length)return;
    void run(async()=>{
      await request("/prompts/"+encodeURIComponent(current.id)+"/review",{scope:data.scope,offer:data.offer,asset_ids:ids,note,confirmed:true,...(data.content_enabled?{content_refs:approved?previews.map(p=>p.ref):[],content_confirmed:approved}:{})});
      const next=await load();
      if(next.scope!==data.scope||next.offer!==data.offer)throw new Error("Projet modifié. Recharge la page.");
      setConfirmed(false);clearExtraction();setNotice("Relecture et fichiers associés enregistrés. La mission Alex reste indépendante.");
    });
  }
  function extract() {
    if(!data?.content_enabled||!extractIds.length)return;
    void run(async()=>{
      clearPreviews();
      const failures:string[]=[];
      const ready:string[]=[];
      for(const id of extractIds){
        if(!validSession())throw new Error("Session modifiée");
        const response=await fetch(base+"/business-assets/"+encodeURIComponent(id)+"/extract",{
          method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.current}
        });
        if(!validSession())throw new Error("Session modifiée");
        if(response.ok){ready.push(id);}else{failures.push((data.assets.find(a=>a.id===id)?.filename||"Fichier")+": extraction indisponible ("+response.status+").");}
      }
      if(ready.length){
        const result=await request("/content-preview",{scope:data.scope,offer:data.offer,asset_ids:ready,query:excerptQuery});
        setPreviews(result.previews);
        for(const f of result.failures)failures.push((data.assets.find(a=>a.id===f.asset_id)?.filename||"Fichier")+": "+f.detail);
      }
      setExtractErrors(failures);
    });
  }
  // S7.10 BIS: both explicit apply and one-use Coach handoff verify the live project
  // and recommendation. Applying is only local form state: never writes or generates a prompt.
  async function verifyAdvice(next:State,params:AdviceParams,ownerKey?:string){
    const c=new AbortController();
    const timer=window.setTimeout(()=>c.abort(),20000);
    try{return await fetchAdvice({scope:next.scope,offer:next.offer,accountKey:ownerKey},params,session.current,c.signal);}
    finally{window.clearTimeout(timer);}
  }
  function applyVerifiedAdvice(fresh:PreparedAdvice,next:State) {
    if(!validSession()||fresh.scope!==next.scope)throw new Error("Projet ou session modifiés. Relis le conseil.");
    const ref=fresh.reference;
    const prior=ref && ref.kind!=="internal_accepted"?next.records.find(r=>r.id===ref.id&&r.tool===ref.tool&&r.goal===ref.goal):undefined;
    if(fresh.code==="suggest_external"&&fresh.tool&&fresh.goal&&next.catalog[fresh.tool]?.goals[fresh.goal]){
      if(ref?.kind==="external_review"&&(!prior||prior.status!=="user_reviewed"||prior.prompt_available===false||Boolean(prior.content_ready)!==ref.content_ready))throw new Error("Acquis modifié. Relis le conseil.");
      clearSelection();setTool(fresh.tool);setGoal(fresh.goal);setBrief(fresh.preparedBrief);setAutoBrief(fresh.preparedBrief);pending.current=null;
      // The reference is offered, never its raw content. Reuse remains a user choice.
      if(ref?.kind==="external_review"&&prior)setReuse(prior.id);
      setNotice("Formulaire prérempli par Alex. Relis ou modifie le brief, puis génère le prompt si tu le souhaites.");
    }else if(fresh.code==="recheck_source"&&ref?.kind==="external_work"&&prior){
      clearSelection();setTool("");setGoal("");setBrief("");setAutoBrief("");pending.current=null;setFilter(prior.tool);setQuery("");setNotice("Vérifie les fichiers et leurs approbations dans tes travaux avant toute réutilisation.");
    }else if(prior&&((fresh.code==="resume_draft"&&ref?.kind==="external_work"&&prior.prompt_available!==false)||(ref?.kind==="external_review"&&prior.status==="user_reviewed"&&prior.prompt_available!==false&&Boolean(prior.content_ready)===ref.content_ready))){
      clearSelection();setTool(prior.tool);setGoal(prior.goal);setBrief("");setAutoBrief("");pending.current=null;open(prior);
      setNotice("Travail retrouvé. Aucun nouveau prompt créé.");
    }else throw new Error("Travail indisponible. Relis le conseil.");
    setIncludeContent(false);setConfirmed(false);setApproved(false);
  }
  async function applyAdvice(advice:PreparedAdvice, params:AdviceParams) {
    if(!data||!validSession()||lock.current)throw new Error("Session ou projet indisponible.");
    const expected=data;
    let applied=false;
    await run(async()=>{
      const next=await load();
      if(!validSession()||next.scope!==expected.scope||next.offer!==expected.offer||advice.scope!==next.scope)throw new Error("Projet modifié. Relis le conseil.");
      const fresh=await verifyAdvice(next,params,advice.ownerKey);
      if(fresh.signature!==advice.signature)throw new Error("Le conseil a changé. Relis-le avant toute action.");
      applyVerifiedAdvice(fresh,next);applied=true;
    });
    if(!applied)throw new Error("Conseil non appliqué. Relis le travail et réessaie.");
  }
  function changeDeliverable(value:string,newTool=false){
    // Avoid sending a stale automatically supplied brief for a different deliverable.
    // If the user edited it, preserve their text for explicit review.
    if(autoBrief&&brief===autoBrief)setBrief("");
    setAutoBrief("");pending.current=null;setNotice("");
    if(newTool){setTool(value);setGoal("");}else setGoal(value);
  }
  const visible=(data?.records||[]).filter(r=>(!filter||r.tool===filter)&&[r.prompt,r.review_note||"",...r.assets.map(a=>a.filename)].join(" ").toLocaleLowerCase("fr").includes(query.toLocaleLowerCase("fr")));
  const assets=(data?.assets||[]).filter(a=>a.filename.toLocaleLowerCase("fr").includes(assetQuery.toLocaleLowerCase("fr"))).sort((a,b)=>rankAsset(b,current?.goal||"")-rankAsset(a,current?.goal||""));
  if(!enabled)return <main className="p-6 text-white">Module indisponible. <a className="text-yellow-300 underline" href="/dashboard/coach-ia/v2">Retour à Alex</a></main>;
  return <main className={"mx-auto max-w-6xl space-y-5 px-3 py-5 text-white sm:px-8 "+ui.root}>
    <header className={panel+" "+ui.intro}>
      <a className="text-sm text-yellow-300" href="/dashboard/coach-ia/v2">← Coach Alex</a>
      <h1 className="text-2xl sm:text-3xl font-bold text-yellow-300">Alex Inter-Outils</h1>
      {data&&<p className="text-white/80">Ton projet : <strong>{data.offer}</strong></p>}
      <p className="text-sm text-white/65">Des prompts personnalisés, sans consommation de tokens LGD. Les résultats restent à réaliser et relire dans ton outil.</p>
    </header>
    {error&&<p role="alert" className="rounded-xl border border-red-500/40 p-3 text-red-200">{error}</p>}
    {notice&&<p role="status" className="rounded-xl border border-green-500/40 p-3 text-green-200">{notice}</p>}
    {busy&&<p role="status" className="text-sm text-yellow-200">Opération en cours…</p>}
    {!data&&!busy&&<button className={btn} onClick={()=>void run(async()=>{await load();})}>Réessayer</button>}
    {data&&<>
      {strategyEnabled&&<StrategyAdvice key={["advice",data.scope,data.offer,data.records.length,data.assets.length].join(":")} scope={data.scope} offer={data.offer} location="intertools" disabled={busy} onApply={applyAdvice} onSessionInvalidated={invalidateSession}/>}
      <section className={panel}>
        <h2 className="text-xl font-semibold text-yellow-100">Préparer un travail</h2>
        <label className="block space-y-2">Quel outil souhaites-tu utiliser ?
          <select className={field} disabled={busy} value={tool} onChange={e=>changeDeliverable(e.target.value,true)}>
            <option value="">Choisir un outil</option>{Object.entries(data.catalog).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        {tool&&<label className="block space-y-2">Que souhaites-tu produire ?
          <select className={field} disabled={busy} value={goal} onChange={e=>changeDeliverable(e.target.value)}>
            <option value="">Choisir un livrable</option>{Object.entries(data.catalog[tool].goals).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select>
        </label>}
        <label className="block space-y-2">{autoBrief?"Brief préparé par Alex — modifiable":"Précisions facultatives"}
          <textarea className={field} disabled={busy} rows={3} maxLength={600} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Ton angle, le style, les éléments à reprendre…"/>
          {autoBrief&&<span className="block text-xs text-white/65">Préparé à partir des informations confirmées du projet, sans token LGD. Relis-le avant de générer.</span>}
        </label>
        {!!data.records.filter(r=>r.status==="user_reviewed").length&&<label className="block space-y-2">Réutiliser un travail relu (facultatif)
          <select className={field} disabled={busy} value={reuse} onChange={e=>{setReuse(e.target.value);setIncludeContent(false);}}>
            <option value="">Aucun</option>{data.records.filter(r=>r.status==="user_reviewed").map(r=><option key={r.id} value={r.id}>{data.catalog[r.tool]?.label} — {data.catalog[r.tool]?.goals[r.goal]} — {new Date(r.created_at).toLocaleDateString("fr-FR")}</option>)}
          </select>
        </label>}
        {data.content_enabled&&reuse&&data.records.find(r=>r.id===reuse)?.content_ready&&<label className={ui.checkRow}><input type="checkbox" checked={includeContent} disabled={busy} onChange={e=>setIncludeContent(e.target.checked)}/><span className={ui.checkText}>Inclure les extraits relus du résultat précédent dans le nouveau prompt. Je les relirai avant toute transmission externe.</span></label>}
        <p className="text-xs text-white/60">N'ajoute ni mot de passe, ni clé API, ni données personnelles de clients. Relis le prompt avant de le transmettre à un service externe.</p>
        <button className={"rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black disabled:opacity-40 "+ui.action+" "+ui.primary} disabled={busy||!tool||!goal} onClick={generate}>Générer et enregistrer</button>
      </section>
      {current&&<section className={panel}>
        <h2 className="text-xl font-semibold text-yellow-100">{data.catalog[current.tool]?.label} — {data.catalog[current.tool]?.goals[current.goal]}</h2>
        <p className="text-sm text-yellow-200">{names[current.status]||"À vérifier"}</p>
        {current.prompt_available===false&&<p role="alert" className="text-yellow-200">Les sources du prompt ont changé ou ne sont plus disponibles. Prépare un nouveau prompt.</p>}
        {current.prompt_available!==false&&<p className="text-sm text-white/65">Prompt à copier — fais défiler le texte pour le relire en entier.</p>}
        <pre data-testid="intertools-prompt" className={ui.promptText} tabIndex={0} aria-label="Prompt complet">{current.prompt}</pre>
        {current.prompt_available!==false && current.prompt_version!==2&&<p className="text-sm text-yellow-200">Ce prompt date d’avant la mise à jour des consignes marketing. Génère un nouveau prompt pour bénéficier des protections actualisées.</p>}
        <div className="flex flex-wrap gap-2">
          {current.tool==="canva"?<>
            <button className={btn+" "+ui.primary} disabled={busy||current.prompt_available===false} onClick={()=>copyPrompt(true)}>Copier le prompt et ouvrir Canva IA ↗</button>
            <button className={btn} disabled={busy||current.prompt_available===false} onClick={()=>copyPrompt()}>Copier seulement</button>
            {canvaFallback&&<a className={btn} href={urls.canva} target="_blank" rel="noopener noreferrer">Ouvrir Canva IA ↗</a>}
          </>:<>
            <button className={btn} disabled={busy||current.prompt_available===false} onClick={()=>copyPrompt()}>Copier le prompt</button>
            {urls[current.tool]&&<a className={btn} href={urls[current.tool]} target="_blank" rel="noopener noreferrer">Ouvrir {data.catalog[current.tool]?.label} ↗</a>}
          </>}
        </div>
        {current.tool==="canva"&&<p className="text-xs text-white/65">Le prompt est copié, pas envoyé : colle-le dans Canva IA puis lance la génération. Les éventuelles limites de Canva restent propres à ton compte.</p>}
        <div className={"space-y-3 "+ui.sectionDivider}>
          <h3 className="font-bold text-white">Rattacher le résultat réel</h3>
          <p className="text-sm text-white/65">Importe les fichiers obtenus dans ton patrimoine privé, puis reviens ici. Les fichiers sont proposés selon leur format; Alex ne les analyse pas visuellement.</p>
          <div className="flex flex-wrap gap-2"><a className={btn} href="/dashboard/business-assets" target="_blank" rel="noopener noreferrer">Importer des fichiers ↗</a><button className={btn} disabled={busy} onClick={()=>void run(async()=>{await load();})}>Actualiser les fichiers</button></div>
          <input className={field} placeholder="Rechercher un fichier du projet" aria-label="Rechercher un fichier" value={assetQuery} onChange={e=>setAssetQuery(e.target.value)}/>
          {current.missing_count>0&&<p className="text-yellow-200 text-sm">{current.missing_count} fichier(s) précédemment associé(s) indisponible(s).</p>}
          <div className={ui.selectionHeader}><h4 className="text-sm font-semibold text-white">Fichiers à associer</h4><span className={ui.counter} data-testid="intertools-file-count">{ids.length} / 10 sélectionnés</span></div>
          <div className={"space-y-2 "+ui.fileList} data-testid="intertools-file-list">
            {assets.map(a=><label key={a.id} className={ui.checkRow} data-testid="intertools-file-row"><input type="checkbox" disabled={busy||(!ids.includes(a.id)&&ids.length>=10)} checked={ids.includes(a.id)} onChange={e=>{setIds(old=>e.target.checked?[...old,a.id]:old.filter(x=>x!==a.id));setConfirmed(false);clearExtraction();}}/><span className={ui.checkText+" "+ui.fileName}>{a.filename}</span></label>)}
            {!assets.length&&<p className="text-sm text-white/60">{assetQuery ? "Aucun fichier ne correspond à la recherche." : "Aucun fichier disponible dans ce projet."}</p>}
          </div>
          {data.content_enabled&&<div className={"space-y-3 "+ui.extractPanel}>
            <h4 className="font-semibold text-yellow-100">Réutiliser le contenu réel (facultatif)</h4>
            <p className="text-sm text-white/70">Sélectionne jusqu'à trois fichiers textuels associés. Alex extrait un passage par fichier (PDF avec texte, DOCX, TXT, MD, CSV). Pour les visuels Canva, ajoute un export PDF textuel ou un fichier de transcription. Pas d'OCR.</p>
            {!!current.content_count&&<p className="text-sm text-yellow-200">{current.content_count} extrait(s) précédemment approuvé(s). Une nouvelle relecture sans extraits retire cette approbation.</p>}
            <div className={ui.selectionHeader}><p className="text-sm font-semibold text-white">Fichiers textuels à relire</p><span className={ui.counter} data-testid="intertools-extract-count">{extractIds.length} / 3 sélectionnés</span></div>
            {!data.assets.some(a=>ids.includes(a.id)&&textual(a))&&<p className="text-sm text-white/65">Associe d’abord un fichier textuel pour extraire son contenu.</p>}
            {data.assets.filter(a=>ids.includes(a.id)&&textual(a)).map(a=><label key={a.id} className={ui.checkRow} data-testid="intertools-extract-row"><input type="checkbox" checked={extractIds.includes(a.id)} disabled={busy||(!extractIds.includes(a.id)&&extractIds.length>=3)} onChange={e=>{setExtractIds(old=>e.target.checked?[...old,a.id]:old.filter(x=>x!==a.id));clearPreviews();}}/><span className={ui.checkText+" "+ui.fileName}>{a.filename}</span></label>)}
            <label className="block space-y-2 text-sm">Mots-clés à retrouver (facultatif)<input className={field} disabled={busy} maxLength={120} value={excerptQuery} onChange={e=>{setExcerptQuery(e.target.value);clearPreviews();}} placeholder="Ex. CTA, promesse, chapitres"/></label>
            <button className={btn} disabled={busy||!extractIds.length} onClick={extract}>Extraire et prévisualiser</button>
            {extractErrors.map((msg,i)=><p key={i} className="text-sm text-yellow-200">{msg}</p>)}
            {previews.map(p=><div key={p.ref.asset_id} className="space-y-2"><p className={"text-sm font-semibold "+ui.fileNameHeading}>{p.filename}{p.partial?" — extrait partiel":""}</p><pre className={ui.excerptText} tabIndex={0} aria-label={"Extrait de "+p.filename}>{p.excerpt}</pre></div>)}
            {!!previews.length&&<label className={ui.checkRow}><input type="checkbox" checked={approved} disabled={busy} onChange={e=>setApproved(e.target.checked)}/><span className={ui.checkText}>J'ai relu ces extraits, vérifié l'absence de secrets et de données personnelles, et j'autorise leur réutilisation explicite dans mes prompts.</span></label>}
          </div>}
          <label className="block space-y-2">Ce que tu as validé ou corrigé
            <textarea className={field} maxLength={400} rows={2} disabled={busy} value={note} onChange={e=>{setNote(e.target.value);setConfirmed(false);}}/>
          </label>
          <label className={ui.checkRow}><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/><span className={ui.checkText}>J'ai relu ces fichiers et je confirme qu'ils correspondent à ce travail.</span></label>
          <button className={btn+" "+ui.primary} disabled={busy||!ids.length||!confirmed||(previews.length>0&&!approved)||ids.some(id=>!data.assets.some(a=>a.id===id))} onClick={save}>Enregistrer mon résultat</button>
        </div>
      </section>}
      <section className={panel}>
        <h2 className="text-xl font-semibold text-yellow-100">Mes travaux Inter-Outils</h2>
        <div className="grid gap-3 sm:grid-cols-2"><input className={field} placeholder="Rechercher un prompt ou un fichier" aria-label="Rechercher un travail" value={query} onChange={e=>setQuery(e.target.value)}/><select className={field} aria-label="Filtrer par outil" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Tous les outils</option>{Object.entries(data.catalog).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></div>
        {!visible.length&&<p className="text-sm text-white/60">Aucun travail correspondant.</p>}
        {visible.map(r=><div key={r.id} className={"flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 "+ui.historyItem}>
          <div className={ui.historyText}><p className="font-semibold">{data.catalog[r.tool]?.label} — {data.catalog[r.tool]?.goals[r.goal]}</p><p className="text-xs text-white/60">{names[r.status]} · {r.assets.length} fichier(s) · {new Date(r.created_at).toLocaleDateString("fr-FR")}</p></div><button className={btn} disabled={busy} onClick={()=>open(r)}>Reprendre</button>
        </div>)}
      </section>
    </>}
  </main>;
}
