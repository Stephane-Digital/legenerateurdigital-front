"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import {BookOpen,Brain,ChevronDown,LockKeyhole,RefreshCw,Search,ShieldCheck} from "lucide-react";
import {currentSession,sameCurrent,clearSession,subscribeSession,useTestSession,type TestSession} from "../../lib/preprod-bridge/session-client";
import {validMemoryResponse,appendPage,matchesMessage,mayApply} from "../../lib/preprod-bridge/alex-memory-core.mjs";

type Message={id:string;role:"user"|"assistant";content:string;created_at:string;seq?:string};
type Memory={user_id:number;profile_exists:boolean;revision:string|null;memory:Record<string,unknown>;recent_messages:Message[]};
type Archive={user_id:number;items:Message[];next_before:string|null};
type Data={memory:Memory;items:Message[];next:string|null;offset:number};
const ROOT="/api/test-bridge";
const MEMORY="/coach/memory-v4";
const ARCHIVE="/coach/conversation/archive";
const LIMIT=300;
const panel="min-w-0 rounded-2xl border border-[#70552a]/65 bg-[#101010] p-4 sm:p-6";
const button="min-h-11 rounded-xl border border-[#947337] px-4 py-2 text-sm font-semibold text-[#f0d08a] hover:bg-[#292013] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#eac777] disabled:opacity-40";
const sections=[["entrepreneur","Profil entrepreneur"],["customer","Connaissance client"],["resources","Ressources Business"],["deliverables","Livrables acquis"],["decisions","Décisions stratégiques"],["mission_results","Résultats des missions"],["commercial_results","Résultats commerciaux"],["open_questions","Questions ouvertes"]];
function dateLabel(value:string){
 const d=new Date(value);
 return Number.isFinite(d.getTime())?d.toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short"}):value;
}
function renderValue(value:unknown){
 return typeof value==="string"?value:JSON.stringify(value,null,2);
}
function MessageCard({item}:{item:Message}){
 return <details className="min-w-0 rounded-xl border border-white/10 bg-[#151515] p-3 sm:p-4">
  <summary className="cursor-pointer rounded focus-visible:outline focus-visible:outline-[#d4af37]">
   <span className="inline-flex max-w-full flex-wrap items-center gap-2">
    <strong className={item.role==="assistant"?"text-[#e7c879]":"text-white"}>{item.role==="assistant"?"Coach Alex":"Vous"}</strong>
    <span className="text-xs text-white/55">{dateLabel(item.created_at)}</span>
   </span>
   <span className="mt-2 block break-words text-sm text-white/75 [overflow-wrap:anywhere]">{item.content.slice(0,160)}{item.content.length>160?"…":""}</span>
  </summary>
  <div className="mt-4 whitespace-pre-wrap break-words border-t border-white/10 pt-4 text-sm leading-7 text-white/90 [overflow-wrap:anywhere]">{item.content}</div>
 </details>;
}
async function request(path:string,owner:TestSession,signal:AbortSignal){
 if(!sameCurrent(owner))throw Error("session");
 const res=await fetch(ROOT+path,{method:"GET",credentials:"same-origin",cache:"no-store",headers:{Authorization:"Bearer "+owner.marker,Accept:"application/json"},signal});
 if(!sameCurrent(owner)||signal.aborted)throw Error("session");
 if(res.status===401||res.status===403){clearSession(owner);throw Error("session");}
 if(!res.ok)throw Error(res.status===404?"inactive":res.status===409?"conflict":"unavailable");
 const body=await res.json();
 if(!sameCurrent(owner)||signal.aborted||!validMemoryResponse(path,body,owner.user.id))throw Error("integrity");
 return body;
}
export default function BusinessMemoryPage(){
 const session=useTestSession();
 if(!session)return <p role="status">Reconnectez-vous pour consulter votre mémoire Business.</p>;
 return <MemoryView key={session.marker+":"+session.user.id+":"+session.user.email} owner={session}/>;
}
function MemoryView({owner}:{owner:TestSession}){
 const [data,setData]=useState<Data|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [tab,setTab]=useState<"archive"|"memory"|"recent">("archive");
 const [query,setQuery]=useState("");
 const [role,setRole]=useState<"all"|"user"|"assistant">("all");
 const sequence=useRef(0), controller=useRef<AbortController|null>(null), active=useRef(false);
 const stop=useCallback(()=>{
  sequence.current++;controller.current?.abort();controller.current=null;
 },[]);
 const purge=useCallback(()=>{
  stop();setData(null);setBusy(false);setError("");setQuery("");setRole("all");
 },[stop]);
 const load=useCallback(async()=>{
  if(!active.current||document.hidden||!sameCurrent(owner))return;
  stop();const issued=sequence.current, task=new AbortController();controller.current=task;
  setData(null);setBusy(true);setError("");
  const timeout=window.setTimeout(()=>task.abort(),55000);
  const allowed=()=>mayApply(owner,currentSession(),issued,sequence.current,active.current&&!document.hidden);
  try{
   const [memory,archive]=await Promise.all([request(MEMORY,owner,task.signal),request(ARCHIVE,owner,task.signal)]) as [Memory,Archive];
   if(allowed()&&!task.signal.aborted)setData({memory,items:appendPage([],archive,owner.user.id,null),next:archive.next_before,offset:0});
  }catch(e){
   if(allowed()){
    setData(null);
    const reason=e instanceof Error?e.message:"";
    setError(reason==="inactive"?"La consultation mémoire n’est pas encore activée sur Render TEST.":reason==="conflict"?"Mémoire indisponible : aucune donnée n’a été modifiée.":"Impossible de confirmer la mémoire Business. Réessayez.");
   }
   task.abort();
  }finally{window.clearTimeout(timeout);if(controller.current===task){controller.current=null;if(allowed())setBusy(false);}}
 },[owner,stop]);
 useEffect(()=>{
  active.current=true;
  const changed=()=>{if(!sameCurrent(owner)||document.hidden)purge();};
  const visibility=()=>{if(document.hidden)purge();else if(sameCurrent(owner))void load();};
  const hide=()=>purge();
  const show=()=>{if(sameCurrent(owner)&&!document.hidden)void load();};
  const unsubscribe=subscribeSession(changed);
  document.addEventListener("visibilitychange",visibility);
  window.addEventListener("pagehide",hide);window.addEventListener("pageshow",show);
  void load();
  return ()=>{active.current=false;stop();unsubscribe();document.removeEventListener("visibilitychange",visibility);window.removeEventListener("pagehide",hide);window.removeEventListener("pageshow",show);};
 },[owner,load,purge,stop]);
 async function older(){
  if(!data?.next||controller.current||!active.current||document.hidden||!sameCurrent(owner))return;
  const base=data, before=data.next, issued=++sequence.current,task=new AbortController();controller.current=task;
  setBusy(true);setError("");
  const timeout=window.setTimeout(()=>task.abort(),55000);
  const allowed=()=>mayApply(owner,currentSession(),issued,sequence.current,active.current&&!document.hidden);
  try{
   const page=await request(ARCHIVE+"/before/"+before,owner,task.signal) as Archive;
   if(allowed()&&!task.signal.aborted){
    if(base.items.length>=LIMIT){
     // Limit in-memory window, not access to older history. No persistent cache.
     setData({...base,items:page.items,next:page.next_before,offset:base.offset+base.items.length});
    }else{
     setData({...base,items:appendPage(base.items,page,owner.user.id,before),next:page.next_before});
    }
   }
  }catch{if(allowed()){setData(null);setError("La suite de l’historique n’a pas pu être confirmée. Actualisez pour reprendre la consultation.");}}
  finally{window.clearTimeout(timeout);if(controller.current===task){controller.current=null;if(allowed())setBusy(false);}}
 }
 // Parent verifies the session and remounts on marker/owner change.
 if(!sameCurrent(owner))return null;
 const source=tab==="recent"?data?.memory.recent_messages.slice().reverse()||[]:data?.items||[];
 const visible=source.filter(x=>matchesMessage(x,query,role));
 const memory=data?.memory.memory||{};
 const other=Object.keys(memory).filter(k=>!sections.some(s=>s[0]===k)&&k!=="schema_version"&&k!=="revision");
 return <section className="mx-auto w-full max-w-6xl min-w-0 space-y-4 pb-12 pt-16 sm:space-y-6 lg:pt-0" aria-label="Mémoire Business Coach Alex">
  <header className="overflow-hidden rounded-3xl border border-[#9b7639]/60 bg-gradient-to-br from-[#21190c] via-[#111111] to-black p-5 sm:p-8">
   <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-widest text-[#e2be70]"><Brain size={20} aria-hidden="true"/> COACH ALEX · LGD TEST</div>
   <h1 className="mt-3 text-2xl font-semibold text-white sm:text-4xl">Votre mémoire Business</h1>
   <p className="mt-3 max-w-2xl text-sm leading-6 text-white/75 sm:text-base">Retrouvez les connaissances, les acquis et les échanges enregistrés avec Alex. Un espace de consultation, indépendant de vos quotas IA.</p>
   <div className="mt-5 flex flex-wrap items-center gap-3"><span className="inline-flex items-center gap-2 text-sm text-[#e2be70]"><ShieldCheck size={18} aria-hidden="true"/> Lecture seule · Aucun token IA</span><button type="button" className={button} disabled={busy} onClick={()=>void load()}><RefreshCw className="mr-2 inline" size={16} aria-hidden="true"/>Actualiser</button></div>
  </header>
  {busy&&<p role="status" className="flex items-center gap-2 text-sm text-[#e2be70]"><RefreshCw className="animate-spin" size={16} aria-hidden="true"/>Synchronisation sécurisée…</p>}
  {error&&<div role="alert" className={panel}><p className="text-sm text-amber-200">{error}</p><button className={button+" mt-3"} onClick={()=>void load()}>Réessayer</button></div>}
  {data&&<>
   <nav aria-label="Sections de la mémoire" className="grid gap-2 sm:grid-cols-3">
    {([["archive","Archive permanente"],["recent","Échanges récents"],["memory","Acquis Business"]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} className={button+(tab===id?" bg-[#342719] text-white":" bg-[#111111]")} onClick={()=>{setTab(id);setQuery("");setRole("all");}}>{label}</button>)}
   </nav>
   {tab==="memory"?<div className="space-y-3">
    <div className={panel}><h2 className="text-lg font-semibold text-[#e7c879]">Mémoire V4 enregistrée</h2><p className="mt-2 text-sm text-white/65">{data.memory.profile_exists?"Informations issues du profil Business existant, non modifiables depuis cet espace.":"Aucun profil Business enregistré pour ce compte."}</p></div>
    {sections.concat(other.map(k=>[k,k])).map(([key,label])=>{
      const value=Object.prototype.hasOwnProperty.call(memory,key)?memory[key]:undefined;
      const empty=value===undefined||value===null||(typeof value==="object"&&Object.keys(value).length===0);
      return <details key={key} className={panel}><summary className="cursor-pointer font-semibold text-[#e7c879]">{label}<span className="ml-2 text-xs font-normal text-white/55">{empty?"Non renseigné":"Enregistré"}</span></summary>{!empty&&<pre className="mt-4 whitespace-pre-wrap break-words text-sm leading-6 text-white/85 [overflow-wrap:anywhere]">{renderValue(value)}</pre>}</details>;
    })}
   </div>:<div className={panel}>
    <h2 className="flex items-center gap-2 text-xl font-semibold text-[#e7c879]"><BookOpen size={20} aria-hidden="true"/>{tab==="archive"?"Historique conversationnel":"Mémoire conversationnelle récente"}</h2>
    <p className="mt-2 text-sm text-white/65">{tab==="archive"?"L’archive contient uniquement les messages effectivement archivés. Les échanges récents peuvent ne pas encore y figurer.":"Fenêtre récente du profil Coach Alex, distincte de l’archive permanente."}</p>
    <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]">
     <label className="min-w-0 text-sm text-white/75">Rechercher dans les messages chargés
      <span className="mt-1 flex items-center gap-2 rounded-xl border border-white/20 bg-black px-3"><Search size={18} aria-hidden="true"/><input className="min-w-0 w-full bg-transparent py-3 text-white outline-none focus-visible:outline focus-visible:outline-[#d4af37]" value={query} maxLength={200} onChange={e=>setQuery(e.target.value)} placeholder="Mot ou expression…" /></span>
     </label>
     <label className="text-sm text-white/75">Auteur<select value={role} onChange={e=>setRole(e.target.value as typeof role)} className="mt-1 block min-h-11 w-full rounded-xl border border-white/20 bg-black px-3 text-white"><option value="all">Tous</option><option value="user">Vous</option><option value="assistant">Coach Alex</option></select></label>
    </div>
    <p className="my-4 text-sm text-white/60" aria-live="polite">{visible.length} résultat(s) sur {source.length} message(s) chargé(s){tab==="archive"&&data.next?" · D’autres pages sont disponibles.":""}</p>
    {tab==="archive"&&data.offset>0&&<p className="mb-4 text-xs text-white/60">Tranche d’archives plus ancienne · {data.offset} messages précédemment parcourus. Actualiser revient aux plus récents.</p>}
    {visible.length===0&&<p className="rounded-xl border border-white/10 p-4 text-sm text-white/70">{source.length?"Aucun résultat dans les messages chargés.":tab==="archive"?"Aucun message dans cette page d’archive. Consultez aussi les échanges récents.":"Aucun échange récent enregistré."}</p>}
    <div className="space-y-3">{visible.map(item=><MessageCard key={item.id} item={item}/>)}</div>
    {tab==="archive"&&data.next&&<button type="button" disabled={busy} className={button+" mt-5 w-full sm:w-auto"} onClick={()=>void older()}><ChevronDown className="mr-2 inline" size={18} aria-hidden="true"/>{data.items.length>=LIMIT?"Continuer vers les archives plus anciennes":"Charger 15 messages plus anciens"}</button>}
    {tab==="archive"&&data.next&&data.items.length>=LIMIT&&<p className="mt-4 text-sm text-white/65">300 messages en mémoire. La suite ouvre une nouvelle tranche sans conserver la précédente. La recherche porte uniquement sur la tranche affichée.</p>}
    {tab==="archive"&&!data.next&&<p className="mt-4 text-xs text-white/55">Fin des pages retournées par le serveur.</p>}
   </div>}
  </>}
  <footer className="flex items-start gap-2 text-xs leading-5 text-white/55"><LockKeyhole size={16} className="shrink-0" aria-hidden="true"/>Les données de consultation restent en mémoire vive du navigateur. Aucun historique, mot-clé ou acquis n’est enregistré dans le stockage local par cet écran.</footer>
 </section>;
}
