"use client";
import {createContext, useEffect, useState, type ReactNode} from "react";
import {b6} from "../../lib/b6";

type Snapshot={
  monthly_remaining:number; daily_remaining:number; monthly_limit:number; daily_limit:number;
  access_reason:string; effective_plan:string; available:number; generation_available:boolean;
  denied?:boolean; preserved?:boolean; rollback?:boolean;
};
export const B6Context=createContext<Snapshot|null>(null);

export default function B6Session({children}:{children:ReactNode}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    b6("dashboard").then(s=>{
      if(s.access_reason!=="active" || !s.generation_available) throw Error("Accès actif non confirmé.");
      if(live)setSnapshot(s);
    }).catch(e=>{if(live)setError(e.message)});
    const timeout=setTimeout(()=>{if(live)setError("Session locale terminée. Repars de Render.")},300000);
    return ()=>{live=false;clearTimeout(timeout)};
  },[]);
  async function expire(){
    if(busy)return;
    setBusy(true);
    try{
      const data=await b6("expire");
      if(data.access_reason!=="trial_expired" || data.generation_available!==false ||
          data.available!==0 || !data.denied || !data.preserved || !data.rollback)
        throw Error("Vérification incomplète.");
      setSnapshot(data);
    }catch(e){setError(e instanceof Error?e.message:"Contrôle interrompu.")}
    finally{setBusy(false)}
  }
  const done=snapshot?.rollback===true;
  return <div className="min-h-screen bg-[#101114] p-4 text-white">
    <section className="mx-auto max-w-3xl rounded-3xl border border-yellow-400/30 bg-[#191a1d] p-6">
      <strong className="text-sm tracking-widest text-[#f4cd76]">LGD · PRÉPRODUCTION · B.6</strong>
      {error && !done ? <p role="alert">{error}</p> : !snapshot ? <p role="status">Vérification de la connexion…</p> : <>
        <h1 className="my-3 text-2xl font-bold">{done?"Essai expiré · test terminé":"Essai actif · dashboard en lecture seule"}</h1>
        <p>Solde de l’essai <b>{snapshot.monthly_remaining.toLocaleString("fr-FR")}</b> · Disponible aujourd’hui <b>{snapshot.daily_remaining.toLocaleString("fr-FR")}</b></p>
        {done ? <p role="status" className="mt-4 text-emerald-300">Génération IA refusée. Patrimoine synthétique conservé à l’expiration. Transaction annulée et vérifiée.</p> :
          <button type="button" disabled={busy} onClick={expire} className="mt-4 rounded-xl bg-[#f4cd76] px-5 py-3 font-bold text-black">{busy?"Vérification…":"Simuler la fin des 7 jours et fermer le test"}</button>}
      </>}
    </section>
    {!error && snapshot && !done && <B6Context.Provider value={snapshot}>
      <div ref={node=>{if(node)node.inert=true}} className="pointer-events-none mt-4">{children}</div>
    </B6Context.Provider>}
  </div>;
}
