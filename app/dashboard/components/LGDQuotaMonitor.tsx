"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import {currentSession,sameCurrent,subscribeSession,clearSession} from "../../lib/preprod-bridge/session-client";
import {validQuota,refreshDeadline,canApply,statusAt} from "../../lib/preprod-bridge/session-core.mjs";

type Status = {
  user_id: number;
  monthly_limit:number;
  monthly_used:number;
  daily_limit:number;
  daily_used:number;
  generation_available:boolean;
  level: "active" | "vigilance" | "eco" | "standby";
  limiting_scope: "daily" | "monthly" | "subscription";
  available: number;
  monthly_remaining: number;
  daily_remaining: number;
  daily_key: string;
  daily_reset_at: string;
  monthly_reset_at: string | null;
  base_plan: string;
  effective_plan: string;
  next_plan: string | null;
  subscription_inactive: boolean;
  access_reason?: "active" | "trial_expired" | "trial_unverified" | "subscription_inactive";
  trial_ends_at?: string | null;
};

const businessLabels = {
  active: { label: "IA Business Active", color: "#4ade80" },
  vigilance: { label: "IA Business Vigilance", color: "#eab308" },
  eco: { label: "IA Business Éco", color: "#fb923c" },
  standby: { label: "IA Business en veille", color: "#9ca3af" },
  unknown: { label: "IA Business · statut indisponible", color: "#9ca3af" },
};
let shared:{marker:string;status:Status;deadline:number}|null=null;
const listeners=new Set<()=>void>();
function publish(marker:string,status:Status|null,deadline=0){
 shared=status?{marker,status,deadline}:null;listeners.forEach(fn=>fn());
}
function subscribe(fn:()=>void){listeners.add(fn);const stop=subscribeSession(fn);return ()=>{listeners.delete(fn);stop();};}
function snapshot(){return shared&&currentSession()?.marker===shared.marker&&Date.now()<shared.deadline?shared.status:null;}
export function useLGDQuotaSnapshot(){return useSyncExternalStore(subscribe,snapshot,()=>null);}
export function useLGDBusinessStatus(){return businessLabels[useLGDQuotaSnapshot()?.level||"unknown"];}
export function LGDBusinessStatus({ className = "" }: { className?: string }) {
  const status = useLGDBusinessStatus();
  return <span className={className} style={{ color: status.color }}>● {status.label}</span>;
}
function futureReset(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.getTime() > Date.now()
    ? date.toLocaleString("fr-FR") : null;
}

const labels = { essentiel: "Essentiel", pro: "Pro", ultime: "Ultime" };
const plansUrl = process.env.NEXT_PUBLIC_SYSTEMEIO_PLANS_URL ||
  "https://legenerateurdigital.systeme.io/lgd";

function key(s: Status) {
  return ["lgd-quota-alert-v1", s.user_id, s.base_plan, s.effective_plan,
    s.limiting_scope, s.limiting_scope === "daily" ? s.daily_key : s.monthly_reset_at || "cycle",
    s.level, ...(s.access_reason === "trial_expired" || s.access_reason === "trial_unverified"
      ? [s.access_reason, s.trial_ends_at || "unknown"] : [])].join(":");
}

export default function LGDQuotaMonitor() {
  const pathname = usePathname();
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const seen = useRef(new Set<string>());
  const dialog = useRef<HTMLDialogElement>(null);
  const refresh = useRef<() => void>(() => {});
  const session = useRef("");
  const current = useRef<Status | null>(null);

  useEffect(() => {
    let disposed=false,sequence=0;
    let controller:AbortController|null=null;
    let deadlineTimer:number|undefined;
    let receivedDeadline=0;
    function reset(){
      current.current=null;setStatus(null);publish("",null);setOpen(false);
      if(deadlineTimer!==undefined)window.clearTimeout(deadlineTimer);
    }
    async function load(){
      const auth=currentSession();
      if(session.current!==(auth?.marker||"")){
        session.current=auth?.marker||"";
        sequence++;controller?.abort();controller=null;receivedDeadline=0;seen.current.clear();reset();
      }
      if(receivedDeadline&&Date.now()>=receivedDeadline){receivedDeadline=0;reset();}
      if(!auth||controller||disposed)return;
      const request=new AbortController();controller=request;
      const issued=++sequence;
      const isCurrent=()=>!disposed&&canApply(auth,currentSession(),issued,sequence);
      const timeout=window.setTimeout(()=>request.abort(),55000);
      try{
        const response=await fetch("/api/test-bridge/ai-quota/status",{headers:{Authorization:"Bearer "+auth.marker},credentials:"include",cache:"no-store",signal:request.signal});
        if(!isCurrent())return;
        if(!response.ok){reset();if(response.status===401||response.status===403||response.status===404)clearSession(auth);return;}
        const s:Status=await response.json();
        if(!isCurrent())return;
        if(!validQuota(s,auth.user.id)||!statusAt(s,Date.now())){reset();return;}
        const previous=current.current;
        current.current=s;setStatus(s);
        receivedDeadline=refreshDeadline(s,Date.now());
        if(deadlineTimer!==undefined)window.clearTimeout(deadlineTimer);
        publish(auth.marker,s,receivedDeadline);
        deadlineTimer=window.setTimeout(()=>{if(!disposed&&sameCurrent(auth)){reset();receivedDeadline=0;void load();}},Math.max(0,receivedDeadline-Date.now()));
        if(s.level==="active"){
          setOpen(false);
          const prefix="lgd-quota-alert-v1:"+s.user_id+":";
          for(const k of Array.from(seen.current))if(k.startsWith(prefix))seen.current.delete(k);
          try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(prefix))localStorage.removeItem(k);}}catch{}
          return;
        }
        const k=key(s);
        if(previous&&key(previous)===k)return;
        setOpen(false);
        let dismissed=seen.current.has(k);
        try{dismissed||=localStorage.getItem(k)==="1";}catch{}
        if(!dismissed)setOpen(true);
      }catch{if(isCurrent())reset();}
      finally{window.clearTimeout(timeout);if(controller===request)controller=null;}
    }
    const trigger=()=>{if(!document.hidden)void load();};
    const identityChanged=()=>{if(session.current!==(currentSession()?.marker||"")){sequence++;controller?.abort();controller=null;session.current="";receivedDeadline=0;reset();}trigger();};
    refresh.current=trigger;trigger();
    const timer=window.setInterval(trigger,30000);
    const stop=subscribeSession(identityChanged);
    window.addEventListener("lgd:quota-updated",trigger);
    return ()=>{disposed=true;sequence++;controller?.abort();window.clearInterval(timer);if(deadlineTimer!==undefined)window.clearTimeout(deadlineTimer);publish("",null);stop();window.removeEventListener("lgd:quota-updated",trigger);};
  }, []);

  useEffect(() => { refresh.current(); }, [pathname]);
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open, status]);

  function dismiss() {
    if (status && currentSession()?.user.id===status.user_id && currentSession()?.marker===session.current) {
      const k = key(status);
      seen.current.add(k);
      try { localStorage.setItem(k, "1"); } catch {}
    }
    setOpen(false);
  }

  if (typeof document === "undefined" || !status || snapshot()!==status || status.level === "active") return null;
  const daily = status.limiting_scope === "daily";
  const inactive = status.subscription_inactive;
  const trialExpired = status.access_reason === "trial_expired";
  const trialUnverified = status.access_reason === "trial_unverified";
  const trialBlocked = trialExpired || trialUnverified;
  const standby = status.level === "standby";
  const eco = status.level === "eco";
  const next = status.next_plan && labels[status.next_plan as keyof typeof labels];
  const title = trialExpired ? "Votre période d’essai est terminée" : trialUnverified ?
    "Votre accès d’essai doit être vérifié" : inactive ? "Votre abonnement IA est inactif" : standby ?
    "Vos experts IA sont en veille..." : eco ?
    "Vos ressources IA deviennent limitées" : "Préservez la puissance de vos experts IA";
  const reset = inactive || trialBlocked ? null : daily ? futureReset(status.daily_reset_at) : futureReset(status.monthly_reset_at);
  const trialEnd = status.trial_ends_at ? new Date(status.trial_ends_at) : null;
  const trialEndLabel = trialEnd && Number.isFinite(trialEnd.getTime()) ? trialEnd.toLocaleString("fr-FR") : null;

  return createPortal(<>
    <button type="button" onClick={() => setOpen(true)}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-[2147483645] rounded-full border border-yellow-600/40 bg-[#11100c] px-4 py-2 text-xs font-semibold text-yellow-200 shadow-xl">
      {businessLabels[status.level].label}
    </button>
    <dialog ref={dialog} onCancel={e => { e.preventDefault(); dismiss(); }}
      aria-labelledby="lgd-quota-title"
      className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-[28px] border border-yellow-600/40 bg-[#090909] p-6 text-white shadow-2xl backdrop:bg-black/75">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-yellow-600/30 bg-yellow-500/10 text-3xl">{trialBlocked ? "⌛" : standby ? "🌙" : eco ? "⚡" : "🔔"}</div>
        <p className="text-xs font-semibold tracking-widest text-yellow-400">LES EXPERTS IA LGD</p>
        <h2 id="lgd-quota-title" className="mt-3 text-2xl font-bold text-yellow-200">{title}</h2>
        <p className="mt-3 text-sm text-white/80">{trialExpired ? "Votre essai de sept jours a pris fin." : trialUnverified ? "Nous ne pouvons pas confirmer la validité de votre essai." : inactive ? "Vos ressources IA ne sont plus actives." : standby ? (daily ? "Votre quota journalier est épuisé." : "Votre quota global de tokens est épuisé.") : "Votre réserve de tokens devient limitée."}</p>
      </div>
      <div className="my-5 rounded-2xl border border-yellow-600/20 bg-yellow-500/5 p-4 text-sm">
        {trialBlocked ? <>
          {trialEndLabel && <p>Fin de l’essai : <strong className="text-yellow-200">{trialEndLabel}</strong></p>}
          <p className="mt-2">Nouvelles générations IA : <strong className="text-yellow-200">indisponibles</strong></p>
        </> : <>
        <p>Solde global : <strong className="text-yellow-200">{status.monthly_remaining.toLocaleString("fr-FR")} tokens</strong></p>
        <p className="mt-2">Solde journalier : <strong className="text-yellow-200">{status.daily_remaining.toLocaleString("fr-FR")} tokens</strong></p>
        {reset && <p className="mt-2 text-white/70">Renouvellement {daily ? "journalier" : "global"} : {reset}</p>}
        </>}
      </div>
      <p className="text-center text-sm leading-relaxed text-white/80">{trialBlocked ? "Votre projet, vos créations et vos acquis Business restent conservés. Vous pouvez continuer à les consulter." : standby ? "LGD ne dispose plus des ressources nécessaires pour solliciter OpenAI pour de nouvelles générations payantes. Vos créations et vos données ne sont pas supprimées." : "Anticipez vos prochains besoins en ressources IA pour poursuivre votre développement."}</p>
      {standby && daily && !inactive && !trialBlocked && status.monthly_remaining > 0 && <p className="mt-3 text-center text-sm text-white/80">Vos experts IA retrouveront automatiquement leurs capacités au renouvellement journalier, dans la limite de votre réserve globale, sans changement d’abonnement.</p>}
      {trialUnverified && <p className="mt-3 text-center text-sm text-white/80">Contactez le support LGD pour vérifier vos droits.</p>}
      {standby && <p className="mt-4 text-center font-semibold text-yellow-200">Vos experts IA sont en veille, mais votre Business continue.</p>}
      {next && !inactive && <p className="mt-4 text-center text-sm text-yellow-100">Plan supérieur disponible : <strong>{next}</strong></p>}
      {(!trialUnverified && (next || inactive || trialExpired)) && <a href={plansUrl} target="_blank" rel="noopener noreferrer" onClick={e=>{e.preventDefault();dismiss();}}
        className="mt-5 block rounded-xl bg-yellow-400 px-4 py-3 text-center font-bold text-black">{trialExpired ? "Choisir mon abonnement LGD" : standby ? "Réveiller mes experts IA" : "Découvrir le plan " + next}</a>}
      <button type="button" onClick={dismiss} className="mt-3 w-full rounded-xl border border-yellow-600/30 px-4 py-3 text-sm font-semibold text-yellow-100">
        {standby ? "Continuer dans mon espace Business" : "Continuer avec mon plan actuel"}
      </button>
    </dialog>
  </>, document.body);
}
