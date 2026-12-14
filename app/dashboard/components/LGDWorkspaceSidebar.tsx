"use client";

import { useRouter } from "next/navigation";
import { useState,useRef } from "react";
import {getAuthToken,logoutUser} from "../../lib/auth";
import {currentSession,sameCurrent} from "../../lib/preprod-bridge/session-client";
import { LGDBusinessStatus } from "./LGDQuotaMonitor";

const LOGIN_PATH = "/auth/login";

const SYSTEMEIO_PLANS_URL =
  process.env.NEXT_PUBLIC_SYSTEMEIO_PLANS_URL || "https://legenerateurdigital.systeme.io/lgd";
const SYSTEMEIO_AFFILIATION_URL =
  process.env.NEXT_PUBLIC_SYSTEMEIO_AFFILIATION_URL || "https://legenerateurdigital.systeme.io/affiliation-lgd";

function openExternal(url:string){void url;}
function isUserLoggedIn(){return !!getAuthToken();}

export default function LGDWorkspaceSidebar() {
  const router = useRouter();
  const owner=useRef(currentSession()).current;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function go(path: string) {
    setMobileMenuOpen(false);
    router.push(path);
  }

  function requireLogin(path: string) {
    setMobileMenuOpen(false);

    if (!isUserLoggedIn()) {
      router.push(LOGIN_PATH);
      return;
    }

    router.push(path);
  }

  function openPlans() {
    setMobileMenuOpen(false);
    openExternal(SYSTEMEIO_PLANS_URL);
  }

  function openAffiliationProgram() {
  setMobileMenuOpen(false);
  router.push("/dashboard/affiliation");
}

  async function handleLogout() {
    if(!sameCurrent(owner))return;
    await logoutUser();
    setMobileMenuOpen(false);
    router.push(LOGIN_PATH);
  }

  const navButton =
    "rounded-2xl px-5 py-3 text-left text-[15px] font-medium text-white/85 transition hover:bg-yellow-500/10 hover:text-yellow-100";

  const mobileButton =
    "rounded-2xl px-5 py-3 text-left text-[15px] font-medium text-white/85 transition hover:bg-yellow-500/10 hover:text-yellow-100";

  return (
    <>
      <style jsx global>{`
        .lgd-sidebar-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 184, 0, 0.28) transparent;
        }

        .lgd-sidebar-scroll::-webkit-scrollbar {
          width: 6px;
        }

        .lgd-sidebar-scroll::-webkit-scrollbar-track {
          background: transparent;
        }

        .lgd-sidebar-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 184, 0, 0.22);
          border-radius: 999px;
        }

        .lgd-sidebar-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 184, 0, 0.42);
        }
      `}</style>

      <aside className="fixed left-4 top-4 z-[2147483646] hidden h-[calc(100vh-32px)] w-[300px] flex-col overflow-y-auto overflow-x-hidden rounded-[30px] lgd-sidebar-scroll border border-yellow-600/20 bg-[#070707]/95 p-4 shadow-[0_0_55px_rgba(255,184,0,0.08)] backdrop-blur-xl lg:flex">
        <div className="mb-4 flex justify-center border-b border-yellow-600/15 pb-4">
          <img
            src="/images/ChatGPT Image 17 août 2026, 18_00_14.png"
            alt="Le Générateur Digital"
            className="h-auto w-[650px] select-none object-contain"
            draggable={false}
          />
        </div>

        <div className="mb-3 px-5" aria-live="polite">
          <LGDBusinessStatus className="text-xs font-semibold" />
        </div>
        <nav className="grid gap-2 text-[15px]">
          <button
            type="button"
            onClick={() => go("/dashboard")}
            className="rounded-2xl border border-yellow-600/15 bg-yellow-500/10 px-5 py-3 text-left text-[15px] font-semibold text-yellow-100 transition hover:bg-yellow-500/15"
          >
            🏠 Dashboard
          </button>

          <button type="button" onClick={() => go("/dashboard")} className={navButton}>
            🎯 Mission Cash IA
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/coach-ia")} className={navButton}>
            🧠 Coach Alex IA personnalisé
          </button>

          <div className="my-2 border-t border-yellow-600/15" />

          <button
            type="button"
            onClick={() => requireLogin("/dashboard/automatisations/reseaux_sociaux/editor-intelligent")}
            className={navButton}
          >
            ✍️ Éditeur Intelligent
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/email-campaigns")} className={navButton}>
            📧 Emailing IA
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/lead-engine")} className={navButton}>
            🧲 Tunnel et Lead Magnet IA
          </button>

          <button
            type="button"
            onClick={() => requireLogin("/dashboard/automatisations/reseaux_sociaux/planner")}
            className={navButton}
          >
            📅 Planner IA
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/business-assets")} className={navButton}>
            🔐 Mon patrimoine Business
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/business-memory")} className={navButton}>
            🧠 Mémoire &amp; historique Alex
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/library")} className={navButton}>
            📚 Bibliothèque
          </button>
        </nav>

        <div className="mt-4 grid gap-2 border-t border-yellow-600/15 pt-4 text-[15px]">
          <button type="button" onClick={openPlans} className={navButton}>
            👑 Voir les Plans
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/settings")} className={navButton}>
            ⚙️ Paramètres
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="rounded-2xl border border-red-500/20 bg-red-500/5 px-5 py-3 text-left text-[15px] font-semibold text-red-100 transition hover:bg-red-500/10"
          >
            🚪 Se déconnecter
          </button>
        </div>

        <div className="mt-4 grid gap-2 border-t border-yellow-600/15 pt-4 text-[15px]">
          <button
            type="button"
            onClick={() => go("/dashboard?workspace=activity")}
            className="rounded-2xl border border-yellow-600/15 bg-yellow-500/5 px-5 py-3 text-left text-[15px] font-semibold text-yellow-100 transition hover:bg-yellow-500/10"
          >
            📈 Activité Et Progression
          </button>

          <button
            type="button"
            onClick={openAffiliationProgram}
            className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 px-5 py-3 text-left text-[15px] font-semibold text-yellow-100 transition hover:bg-yellow-500/10"
          >
            💰 Accéder à mon programme ambassadeur LGD
          </button>
        </div>
      </aside>

      <div className="sticky top-0 z-[2147483646] border-b border-yellow-600/15 bg-[#050505]/92 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-lg font-black text-yellow-400">LGD 3.0</div>
            <LGDBusinessStatus className="mt-1 inline-flex text-[11px] font-semibold" />
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((value) => !value)}
            className="rounded-2xl border border-yellow-600/25 bg-[#0b0b0b] px-4 py-2 text-sm font-semibold text-yellow-100"
          >
            {mobileMenuOpen ? "Fermer" : "Modules"}
          </button>
        </div>

        {mobileMenuOpen ? (
          <div className="mt-4 grid gap-2 rounded-3xl border border-yellow-600/20 bg-[#080808] p-3 text-[15px] shadow-[0_0_45px_rgba(255,184,0,0.12)]">
            <button
              type="button"
              onClick={() => go("/dashboard")}
              className="rounded-2xl bg-yellow-500/10 px-5 py-3 text-left text-[15px] font-semibold text-yellow-100"
            >
              🏠 Dashboard
            </button>

            <button type="button" onClick={() => requireLogin("/dashboard/coach-ia")} className={mobileButton}>
              🧠 Coach Alex IA personnalisé
            </button>

            <button
              type="button"
              onClick={() => requireLogin("/dashboard/automatisations/reseaux_sociaux/editor-intelligent")}
              className={mobileButton}
            >
              ✍️ Éditeur Intelligent
            </button>

            <button type="button" onClick={() => requireLogin("/dashboard/email-campaigns")} className={mobileButton}>
              📧 Emailing IA
            </button>

            <button type="button" onClick={() => requireLogin("/dashboard/lead-engine")} className={mobileButton}>
              🧲 Lead Engine IA
            </button>

            <button
              type="button"
              onClick={() => requireLogin("/dashboard/automatisations/reseaux_sociaux/planner")}
              className={mobileButton}
            >
              📅 Planner IA
            </button>

            <button type="button" onClick={() => requireLogin("/dashboard/business-assets")} className={mobileButton}>
            🔐 Mon patrimoine Business
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/business-memory")} className={mobileButton}>
            🧠 Mémoire &amp; historique Alex
          </button>

          <button type="button" onClick={() => requireLogin("/dashboard/library")} className={mobileButton}>
              📚 Bibliothèque
            </button>

            <button
              type="button"
              onClick={() => go("/dashboard?workspace=activity")}
              className="rounded-2xl border border-yellow-600/15 bg-black/35 px-5 py-3 text-left text-[15px] font-medium text-white/85"
            >
              📈 Activité Progression
            </button>

            <button
              type="button"
              onClick={openAffiliationProgram}
              className="rounded-2xl border border-yellow-500/20 bg-yellow-500/10 px-5 py-3 text-left text-[15px] font-semibold text-yellow-100"
            >
              💰 Accéder à mon programme Ambassadeur LGD
            </button>

            <button type="button" onClick={openPlans} className="rounded-2xl px-5 py-3 text-left text-[15px] font-medium text-white/85 hover:bg-yellow-500/10">
              👑 Plans
            </button>

            <button
              type="button"
              onClick={() => requireLogin("/dashboard/settings")}
              className="rounded-2xl px-5 py-3 text-left text-[15px] font-medium text-white/85 hover:bg-yellow-500/10"
            >
              ⚙️ Paramètres
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-2xl border border-red-500/20 bg-red-500/5 px-5 py-3 text-left text-[15px] font-semibold text-red-100 hover:bg-red-500/10"
            >
              🚪 Se déconnecter
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}

