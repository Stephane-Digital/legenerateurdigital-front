"use client";

import B6Session from "./components/B6Session";
import { usePathname, useSearchParams } from "next/navigation";
import React from "react";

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
  const isDashboardHome = pathname === "/dashboard";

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
