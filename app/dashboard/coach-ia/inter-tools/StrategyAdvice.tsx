"use client";
import {useEffect, useRef, useState, type MouseEvent} from "react";
import styles from "./strategy.module.css";
import { compatibleTools, makeSignature, prepareBrief, writeHandoff } from "./adviceHandoff";

export const strategyEnabled = process.env.NEXT_PUBLIC_LGD_ALEX_INTERTOOLS === "true" &&
  process.env.NEXT_PUBLIC_LGD_ALEX_INTERTOOLS_STRATEGY === "true";
const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
export const intents = ["auto","product","sales","promotion","email","planning","market"] as const;
export const preferences = ["auto","internal","canva","systemeio","stan"] as const;
type Intent = typeof intents[number];
type Preference = typeof preferences[number];
export type AdviceParams = {intent:Intent; preferred_tool:Preference};
const labels:Record<Intent,string> = {auto:"Ma prochaine priorité",product:"Préparer mon produit",sales:"Préparer la vente",promotion:"Créer un support promotionnel",email:"Préparer mes emails",planning:"Organiser mes publications",market:"Étudier mon marché"};
const tools:Record<Preference,string> = {auto:"Me laisser conseiller",internal:"Un module LGD",canva:"Canva",systemeio:"Systeme.io",stan:"Stan Store"};
const modules:Record<string,string> = {coach:"Coach Alex",lead_engine:"Tunnel et Lead Magnet IA",editor:"Éditeur Intelligent",emailing:"Emailing IA",planner:"Planner IA",strategist:"Stratège IA",intertools:"Alex Inter-Outils"};
const goals:Record<string,Record<string,string>> = {canva:{carousel:"Carrousel Instagram",ebook:"Mise en page ebook",visual:"Visuel promotionnel"},systemeio:{sales_page:"Page de vente",funnel:"Tunnel de vente",email_sequence:"Séquence email"},stan:{product_page:"Fiche produit",storefront:"Vitrine"}};
const codes = ["active_mission","clarify_offer","finish_product","confirm_readiness","check_audience","check_sales_setup","continue_existing","recheck_source","resume_draft","choose_sales_tool","suggest_internal","incompatible_tool","suggest_external"] as const;
type Code=typeof codes[number];
type ExternalRef={kind:"external_review"|"external_work";id:string;tool:string;goal:string;content_ready:boolean};
type InternalRef={kind:"internal_accepted";key:string};
export type Advice={version:1;scope:string;mode:"deterministic_advisory";tokens_consumed:0;mission_created:false;access_granted:false;external_reviewed_count:number;internal_accepted_count:number;external_attention_count:number;duration_minutes:number;notice:string;code:Code;title:string;reason:string;module:string|null;tool:string|null;goal:string|null;stage:string|null;reference:ExternalRef|InternalRef|null};
export type PreparedAdvice=Advice & {preparedBrief:string; ownerKey:string; signature:string};
type Identity={scope:string;offer:string;accountKey?:string};
const token=()=>typeof window==="undefined"?"":(localStorage.getItem("access_token")||localStorage.getItem("lgd_token")||localStorage.getItem("token")||localStorage.getItem("jwt")||"");
const isObject=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const has=(record:Record<string,unknown>,key:string)=>Object.prototype.hasOwnProperty.call(record,key);
const goalValid=(tool:unknown,goal:unknown)=>typeof tool==="string"&&typeof goal==="string"&&has(goals,tool)&&has(goals[tool],goal);
const integer=(v:unknown,low:number,high:number)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=low&&v<=high;
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const text=(v:unknown,max:number)=>typeof v==="string"&&v.trim().length>0&&v.length<=max;
export function defaultParams(search=""):AdviceParams {
  const q=new URLSearchParams(search);
  const a=q.get("intent"),b=q.get("preferred_tool");
  return {intent:q.get("advice")==="1"&&intents.includes(a as Intent)?a as Intent:"auto",preferred_tool:q.get("advice")==="1"&&preferences.includes(b as Preference)?b as Preference:"auto"};
}
export function parseAdvice(raw:unknown,scope:string):Advice {
  if(!isObject(raw)||raw.version!==1||raw.scope!==scope||raw.mode!=="deterministic_advisory"||
     raw.tokens_consumed!==0||raw.mission_created!==false||raw.access_granted!==false||
     !codes.includes(raw.code as Code)||!text(raw.title,200)||!text(raw.reason,800)||!text(raw.notice,800)||
     !integer(raw.external_reviewed_count,0,60)||!integer(raw.external_attention_count,0,60)||
     !integer(raw.internal_accepted_count,0,100000)||!integer(raw.duration_minutes,1,30)||
     !(raw.module===null||typeof raw.module==="string"&&has(modules,raw.module))||
     !(raw.tool===null&&raw.goal===null||goalValid(raw.tool,raw.goal))||
     !(raw.stage===null||typeof raw.stage==="string"&&intents.includes(raw.stage as Intent)&&raw.stage!=="auto"))
    throw new Error("Conseil non concordant. Actualise ton projet.");
  const ref=raw.reference;
  if(ref!==null){
    if(!isObject(ref))throw new Error("Référence non concordante.");
    if(ref.kind==="internal_accepted"){
      if(typeof ref.key!=="string"||!/^dynamic_[a-f0-9]{64}$/.test(ref.key))throw new Error("Référence non concordante.");
    } else if(!["external_review","external_work"].includes(String(ref.kind))||!uuid(ref.id)||!goalValid(ref.tool,ref.goal)||typeof ref.content_ready!=="boolean"||
      (ref.kind==="external_work"&&ref.content_ready!==false))throw new Error("Référence non concordante.");
  }
  if(raw.code==="suggest_external"&&(raw.module!=="intertools"||!goalValid(raw.tool,raw.goal)))throw new Error("Outil non concordant.");
  if(["resume_draft","recheck_source"].includes(String(raw.code))&&(!isObject(ref)||ref.kind!=="external_work"||ref.tool!==raw.tool||ref.goal!==raw.goal||raw.module!=="intertools"))throw new Error("Travail non concordant.");
  if(["continue_existing","check_sales_setup"].includes(String(raw.code))&&!ref)throw new Error("Travail non concordant.");
  return raw as unknown as Advice;
}
export function canApply(a:Advice) {
  return a.code==="suggest_external"||a.code==="resume_draft"||a.code==="recheck_source"||
    (["check_sales_setup","continue_existing"].includes(a.code)&&a.reference?.kind==="external_review");
}
function checkToken(captured:string,signal:AbortSignal){
  if(signal.aborted||!captured||token()!==captured)throw new Error("Session modifiée. Actualise la page.");
}
async function profileIdentity(expected:Identity,captured:string,signal:AbortSignal){
  checkToken(captured,signal);
  const r=await fetch(base+"/coach-profile",{method:"GET",cache:"no-store",headers:{Authorization:"Bearer "+captured},signal});
  checkToken(captured,signal);
  const x=await r.json().catch(()=>null);
  if(!r.ok||!x||!Number.isSafeInteger(Number(x.user_id))||Number(x.user_id)<=0||
    (expected.accountKey&&expected.accountKey!=="user:"+String(x.user_id))||
    x.profile?.coach_v2?.context?.startedAtISO!==expected.scope||
    x.profile?.coach_v2?.context?.offerDescription!==expected.offer||
    x.profile?.alex_business_project?.offerDescription!==expected.offer)
    throw new Error("Compte ou projet modifié. Actualise la page.");
  checkToken(captured,signal);
  return {ownerKey:"user:"+String(x.user_id), project:x.profile.alex_business_project as Record<string,unknown>};
}
export async function fetchAdvice(expected:Identity,params:AdviceParams,captured:string,signal:AbortSignal):Promise<PreparedAdvice>{
  if(!strategyEnabled||!base)throw new Error("Conseil indisponible.");
  const owner=await profileIdentity(expected,captured,signal);
  checkToken(captured,signal);
  const q=new URLSearchParams(params);
  const r=await fetch(base+"/coach-intertools/recommendation?"+q,{method:"GET",headers:{Authorization:"Bearer "+captured},cache:"no-store",signal});
  checkToken(captured,signal);
  if(r.status===404)throw new Error("Conseil gratuit indisponible pour le moment.");
  if(!r.ok)throw new Error("Conseil indisponible. Réessaie ou actualise ton projet.");
  const a=parseAdvice(await r.json(),expected.scope);
  const verified=await profileIdentity({...expected,accountKey:owner.ownerKey},captured,signal);
  const preparedBrief=a.code==="suggest_external"?prepareBrief(verified.project,a.tool,a.goal):"";
  if(preparedBrief!==(a.code==="suggest_external"?prepareBrief(owner.project,a.tool,a.goal):""))throw new Error("Le contexte du projet a changé. Relis le conseil.");
  const signature=await makeSignature(JSON.stringify([verified.ownerKey,expected.offer,adviceFingerprint(a),preparedBrief]));
  checkToken(captured,signal);
  return {...a,preparedBrief,ownerKey:verified.ownerKey,signature};
}
export function adviceFingerprint(a:Advice) {
  // Fixed shape, no unknown server properties or raw excerpts in the comparison.
  const ref=a.reference;
  return JSON.stringify([a.scope,a.code,a.title,a.reason,a.duration_minutes,a.external_reviewed_count,a.internal_accepted_count,a.external_attention_count,a.module,a.tool,a.goal,a.stage,
    ref?.kind,ref?.kind==="internal_accepted"?ref.key:ref?.id,ref?.kind==="internal_accepted"?null:ref?.tool,ref?.kind==="internal_accepted"?null:ref?.goal,ref?.kind==="internal_accepted"?null:ref?.content_ready]);
}
type Props=Identity & {location:"coach"|"intertools";disabled?:boolean;onApply?:(a:PreparedAdvice,p:AdviceParams)=>Promise<void>;onSessionInvalidated?:()=>void};
export default function StrategyAdvice({scope,offer,accountKey,location,disabled,onApply,onSessionInvalidated}:Props){
  const [params,setParams]=useState<AdviceParams>(defaultParams());
  const [advice,setAdvice]=useState<PreparedAdvice|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [locked,setLocked]=useState(false);
  const captured=useRef("");
  const controller=useRef<AbortController|null>(null);
  const alive=useRef(false);
  const inflight=useRef(false);
  function invalidateSession(){
    controller.current?.abort();
    onSessionInvalidated?.();
    setAdvice(null);setBusy(false);setLocked(true);setError("Session modifiée. Actualise la page.");
  }
  useEffect(()=>{
    alive.current=true;captured.current=token();
    if(location==="intertools")setParams(defaultParams(window.location.search));
    const check=()=>{
      if(!captured.current||token()!==captured.current){
        invalidateSession();
      }
    };
    check();
    window.addEventListener("storage",check);window.addEventListener("focus",check);
    const interval=window.setInterval(check,500);
    return()=>{alive.current=false;controller.current?.abort();window.removeEventListener("storage",check);window.removeEventListener("focus",check);window.clearInterval(interval);};
  },[location]);
  function change(p:AdviceParams){
    setParams(p);setAdvice(null);setError("");
  }
  async function act(apply=false, selectedParams=params){
    if(!strategyEnabled||disabled||locked||inflight.current)return;
    const previous=advice;
    if(apply&&(!previous||!canApply(previous)||!onApply))return;
    if(!captured.current||token()!==captured.current){invalidateSession();return;}
    inflight.current=true;const c=new AbortController();controller.current=c;
    setBusy(true);setError("");setAdvice(null);
    const timer=window.setTimeout(()=>c.abort(),20000);
    try{
      const latest=await fetchAdvice({scope,offer,accountKey},selectedParams,captured.current,c.signal);
      if(!alive.current||c.signal.aborted)return;
      if(apply&&previous&&onApply){
        if(latest.signature!==previous.signature){
          setAdvice(latest);setError("Le conseil a changé. Relis-le avant toute action.");return;
        }
        await onApply(latest,selectedParams);
        checkToken(captured.current,c.signal);
      }
      if(alive.current&&!c.signal.aborted)setAdvice(latest);
    }catch(e){
      if(alive.current&&(!captured.current||token()!==captured.current))invalidateSession();
      else if(alive.current){setAdvice(null);setError(c.signal.aborted?"Délai dépassé. Réessaie.":e instanceof Error?e.message:"Conseil indisponible.");}
    }finally{
      window.clearTimeout(timer);inflight.current=false;if(alive.current)setBusy(false);
    }
  }
  function guardLink(e:MouseEvent<HTMLAnchorElement>){
    if(!captured.current||token()!==captured.current){e.preventDefault();invalidateSession();}
  }
  function continueToWork(e:MouseEvent<HTMLAnchorElement>){
    guardLink(e);
    if(e.defaultPrevented||!advice||!canApply(advice)||!accountKey||advice.ownerKey!==accountKey)return;
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return; // Normal link fallback for new tabs.
    try{
      const nonce=writeHandoff(sessionStorage,{signature:advice.signature,ownerKey:advice.ownerKey,...params});
      e.preventDefault();
      window.location.assign(href+"&handoff="+encodeURIComponent(nonce));
    }catch{ /* Storage unavailable: normal navigation, explicit revalidation on the destination. */ }
  }
  if(!strategyEnabled)return null;
  const reference=advice?.reference;
  const external=reference&&reference.kind!=="internal_accepted"?reference:null;
  const disabledAll=Boolean(disabled||busy||locked);
  const href="/dashboard/coach-ia/inter-tools?"+new URLSearchParams({advice:"1",...params});
  return <section className={styles.card} data-testid="alex-strategy-advice" aria-label="Conseil stratégique sans token">
    <div className={styles.heading}><h3>Ma prochaine action</h3><span className={styles.free}>0 token LGD</span></div>
    <p className={styles.description}>Retrouve une priorité à partir de tes acquis et de tes règles Business. Ce conseil n'active aucune mission IA Live.</p>
    <div className={styles.fields}>
      <label>Que veux-tu préparer ?<select aria-label="Objectif du conseil" disabled={disabledAll} value={params.intent} onChange={e=>change({...params,intent:e.target.value as Intent})}>{intents.map(i=><option key={i} value={i}>{labels[i]}</option>)}</select></label>
      <label>Ton outil préféré<select aria-label="Outil préféré du conseil" disabled={disabledAll} value={params.preferred_tool} onChange={e=>change({...params,preferred_tool:e.target.value as Preference})}>{preferences.map(i=><option key={i} value={i}>{tools[i]}</option>)}</select></label>
    </div>
    <button className={styles.primary} type="button" disabled={disabledAll} onClick={()=>void act()}>{busy?"Vérification en cours…":"Obtenir un conseil sans token"}</button>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {advice&&<div className={styles.result} data-testid="strategy-result" aria-live="polite">
      <h4>{advice.title}</h4><p>{advice.reason}</p>
      <div className={styles.stats}><span>{advice.duration_minutes} min conseillées</span><span>{advice.external_reviewed_count} travail(aux) externe(s) relu(s)</span><span>{advice.internal_accepted_count} livrable(s) IA Live accepté(s)</span></div>
      {advice.external_attention_count>0&&<p>{advice.external_attention_count} travail(aux) à terminer ou vérifier.</p>}
      {advice.tool&&advice.goal&&<p><strong>Outil :</strong> {tools[advice.tool as Preference]} — {goals[advice.tool][advice.goal]}</p>}
      {external&&<p data-testid="strategy-reference"><strong>{external.kind==="external_review"?"Acquis disponible":"Travail existant"} :</strong> {tools[external.tool as Preference]} — {goals[external.tool][external.goal]}{external.content_ready?" · Extraits relus disponibles (réutilisation facultative).":""}</p>}
      {advice.reference?.kind==="internal_accepted"&&<p>Livrable interne accepté dans ta mémoire Business.</p>}
      {advice.module&&advice.module!=="intertools"&&<p><strong>Module conseillé :</strong> {modules[advice.module]}. L'accès dépend de tes droits ; les actions IA Live autorisées peuvent consommer des tokens.</p>}
      {advice.code==="incompatible_tool"&&compatibleTools(advice.stage).length>0&&<div className={styles.result}><p><strong>Outils compatibles :</strong></p><div className={styles.stats}>{compatibleTools(advice.stage).map(t=><button key={t} type="button" className={styles.secondary} disabled={disabledAll} onClick={()=>{const next={...params,preferred_tool:t as Preference};change(next);void act(false,next);}}>{tools[t as Preference]}</button>)}</div></div>}
      {advice.code==="active_mission"&&<a onClick={guardLink} className={styles.secondary} href={location==="coach"?"#alex-strategic-mission":"/dashboard/coach-ia/v2#alex-strategic-mission"}>Voir la mission active</a>}
      {location==="coach"&&canApply(advice)&&<a onClick={continueToWork} className={styles.secondary} href={href}>Continuer dans Inter-Outils →</a>}
      {location==="coach"&&advice.code==="choose_sales_tool"&&<a onClick={guardLink} className={styles.secondary} href={href}>Choisir dans Inter-Outils →</a>}
      {location==="intertools"&&canApply(advice)&&onApply&&<button type="button" className={styles.secondary} disabled={disabledAll} onClick={()=>void act(true)}>{advice.code==="suggest_external"?"Préremplir le formulaire":advice.code==="recheck_source"?"Retrouver les travaux à vérifier":"Reprendre le travail conseillé"}</button>}
      <p className={styles.description}>Conseil uniquement. Rien n'est créé, publié ou validé automatiquement.</p>
    </div>}
  </section>;
}
