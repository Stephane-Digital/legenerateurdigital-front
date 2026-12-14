"use client";

import B6Session from "./components/B6Session";
import { usePathname, useSearchParams } from "next/navigation";
import React,{useEffect,useState} from "react";
import {useTestSession,sameCurrent} from "../lib/preprod-bridge/session-client";
import {fetchMe} from "../lib/auth";

import LGDQuotaMonitor from "./components/LGDQuotaMonitor";
import LGDWorkspaceSidebar from "./components/LGDWorkspaceSidebar";
import LGDModuleFixedBanner from "./components/LGDModuleFixedBanner";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <React.Suspense fallback={null}><DashboardShell>{children}</DashboardShell></React.Suspense>;
}

function DashboardShell({children}:{children:React.ReactNode}){
  const query=useSearchParams();
  const pathname = usePathname();
  if(pathname==="/dashboard" && query.get("b6")==="1") return <B6Session>{children}</B6Session>;
  return <VerifiedShell>{children}</VerifiedShell>;
}

function VerifiedShell({children}:{children:React.ReactNode}){
  const session=useTestSession();
  const marker=session?session.marker+":"+session.user.id+":"+session.user.email:"";
  const [verified,setVerified]=useState("");
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let cancelled=false;setVerified("");setFailed(false);
    if(!session)return;
    void fetchMe().then(user=>{if(!cancelled&&sameCurrent(session)){if(user)setVerified(marker);else setFailed(true);}}).catch(()=>{if(!cancelled&&sameCurrent(session))setFailed(true);});
    return ()=>{cancelled=true;};
  },[marker,retry]);
  if(!session)return <main className="p-8 text-white"><a href="/auth/login">Se reconnecter à LGD TEST</a></main>;
  if(verified!==marker)return <main className="p-8 text-white" role="status">{failed?<button onClick={()=>setRetry(x=>x+1)}>Session non confirmée · Réessayer</button>:"Vérification de la session TEST…"}</main>;
  return <AccountShell key={marker}>{children}</AccountShell>;
}
function AccountShell({children}:{children:React.ReactNode}){
  const isDashboardHome=usePathname()==="/dashboard";

  return (
    <div className="min-h-screen w-full bg-[#050505] text-white">
      <LGDWorkspaceSidebar />
      <LGDQuotaMonitor />

      <main className="min-h-screen px-4 py-4 lg:pl-[320px] lg:pr-6">
        {!isDashboardHome ? <LGDModuleFixedBanner /> : null}
        {children}
      </main>
    </div>
  );
}
