"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FaArrowLeft,
  FaCopy,
  FaDownload,
  FaImage,
  FaMagic,
  FaRedo,
  FaSave,
  FaTrash,
} from "react-icons/fa";

import type { LayerData } from "@/dashboard/automatisations/reseaux_sociaux/carrousel/editor/v5/types/layers";
import LeadEditorLayout from "@/dashboard/automatisations/reseaux_sociaux/carrousel/editor/v5/ui/LeadEditorLayout";
import { buildLeadHtmlExport } from "@/dashboard/lead-engine/utils/exportHtml";

const STORAGE_KEY = "lgd_lead_engine_builder_v4";
const STORAGE_CTA_KEY = "lgd_lead_engine_builder_v4_cta_url";
const STORAGE_CANVAS_HEIGHT_KEY =
  "lgd_lead_engine_builder_v4_canvas_height_manual";
const STORAGE_ARCHIVES_KEY = "lgd_lead_engine_builder_v4_archives";
const CMO_MODULE_AUTO_PAYLOAD_KEY = "lgd_cmo_module_auto_payload";
const LGD_REAL_ACTIONS_HISTORY_KEY = "lgd_real_actions_history_v1";
const LGD_MISSION_CASH_HISTORY_KEY = "lgd_mission_cash_action_history";
const LGD_ACTIVE_MISSION_CASH_ACTION_KEY = "lgd_active_mission_cash_action_v1";

const DEFAULT_CTA_URL = "https://legenerateurdigital.systeme.io/lgd";
const EXPORT_CANVAS_WIDTH = 1080;


type RealActionRecord = {
  id: string;
  date: string;
  createdAt: string;
  module: "lead_engine" | "editor" | "emailing" | "coach" | "planner" | "library";
  action: string;
  label: string;
  title: string;
  details?: string;
  source?: string;
  missionCashActionId?: string;
  missionCashTitle?: string;
};

function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}

function createRealActionId() {
  return `ra_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
}

function readJsonArrayFromStorage(key: string): any[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readMissionCashActionFromPayload() {
  if (typeof window === "undefined") return null;
  try {
    const activeRaw = window.localStorage.getItem(LGD_ACTIVE_MISSION_CASH_ACTION_KEY);
    if (activeRaw) return JSON.parse(activeRaw);

    const raw = window.localStorage.getItem(CMO_MODULE_AUTO_PAYLOAD_KEY);
    if (!raw) return null;
    const payload = JSON.parse(raw);
    return payload?.mission_cash_action && typeof payload.mission_cash_action === "object"
      ? payload.mission_cash_action
      : null;
  } catch {
    return null;
  }
}

function writeDashboardProgressPatch(patch: Partial<{ idea: boolean; content: boolean; email: boolean; offer: boolean }>) {
  if (typeof window === "undefined") return;
  try {
    const key = "lgd_dashboard_daily_progress";
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : {};
    window.localStorage.setItem(key, JSON.stringify({ ...parsed, ...patch }));
  } catch {
    // ignore
  }
}

function recordLeadEngineRealAction(action: string, title: string, details: string, source = "lead_engine") {
  if (typeof window === "undefined") return;

  const mission = readMissionCashActionFromPayload();
  const record: RealActionRecord = {
    id: createRealActionId(),
    date: todayISODate(),
    createdAt: new Date().toISOString(),
    module: "lead_engine",
    action,
    label: action === "lead_magnet_archived" ? "Lead magnet archivé" : "Lead magnet généré",
    title,
    details,
    source,
    missionCashActionId: String(mission?.id || ""),
    missionCashTitle: String(mission?.missionTitle || ""),
  };

  const history = readJsonArrayFromStorage(LGD_REAL_ACTIONS_HISTORY_KEY);
  window.localStorage.setItem(LGD_REAL_ACTIONS_HISTORY_KEY, JSON.stringify([record, ...history].slice(0, 30)));
  writeDashboardProgressPatch({ idea: true, offer: true });

  try {
    const missionHistory = readJsonArrayFromStorage(LGD_MISSION_CASH_HISTORY_KEY).map((item) => {
      if (mission?.id && item?.id === mission.id) {
        return { ...item, status: "completed", updatedAt: new Date().toISOString() };
      }
      return item;
    });
    window.localStorage.setItem(LGD_MISSION_CASH_HISTORY_KEY, JSON.stringify(missionHistory.slice(0, 20)));
    window.localStorage.removeItem(LGD_ACTIVE_MISSION_CASH_ACTION_KEY);
  } catch {
    // ignore
  }
}

type SavedArchive = {
  id: string;
  name: string;
  createdAt: string;
  layers: LayerData[];
  ctaUrl: string;
  canvasHeight: number;
};

type AIQuotaState = {
  plan: string;
  remaining: number;
  tokens_used: number;
  tokens_limit: number;
};

const DEFAULT_AI_QUOTA: AIQuotaState = {
  plan: "essentiel",
  remaining: 0,
  tokens_used: 0,
  tokens_limit: 0,
};

type PromptLibraryGoal =
  | "landing_complete"
  | "hooks"
  | "cta"
  | "benefits"
  | "variants";

type PromptLibraryItem = {
  id: string;
  category: string;
  title: string;
  description: string;
  goal: PromptLibraryGoal;
  prompt: string;
};

const PROMPT_LIBRARY: PromptLibraryItem[] = [
  {
    id: "lead-magnet-affiliation-lgd",
    category: "Affiliation",
    title: "Lead magnet affiliation LGD",
    description:
      "Promouvoir LGD via affiliation sans vente agressive, avec capture email premium.",
    goal: "landing_complete",
    prompt: `OFFRE : Promouvoir Le Générateur Digital via programme partenaire.
OBJECTIF : Récupérer des emails avec un lead magnet premium avant de vendre.
CIBLE : personnes bloquées dans le business en ligne, MRR, affiliation, IA, formations ou revenus complémentaires.
ANGLE : montrer un chemin clair, réaliste et progressif pour reprendre le contrôle avec le digital et l'IA.
TON : humain, empathique, premium, expert marketing digital, sans bullshit.
CONTRAINTE : ne pas promettre de revenus garantis, ne pas vendre agressivement, préparer naturellement la valeur de LGD.`,
  },
  {
    id: "mrr-bloque-apres-formations",
    category: "MRR / Formations",
    title: "Bloqué après formations",
    description:
      "Parler aux personnes qui ont acheté plusieurs formations sans résultat.",
    goal: "landing_complete",
    prompt: `CIBLE : personnes qui ont acheté des formations MRR, affiliation, crypto, IA, dropshipping ou business en ligne sans obtenir de résultat concret.
DOULEURS : honte, fatigue mentale, peur de s'être encore trompé, peur du regard des proches, impression de tourner en rond.
PROMESSE : clarifier un chemin simple pour arrêter d'accumuler les formations et passer à une action structurée.
OBJECTIF : capturer l'email avec un guide premium qui explique quoi faire maintenant, sans surpromesse.
TON : direct, empathique, crédible, anti-bullshit.`,
  },
  {
    id: "maman-revenu-maison",
    category: "Personas",
    title: "Maman au foyer",
    description:
      "Créer une page émotionnelle pour générer un revenu sans sacrifier ses enfants.",
    goal: "landing_complete",
    prompt: `PERSONA : maman au foyer ou parent très présent qui veut créer un revenu complémentaire depuis la maison.
DOULEURS : manque de temps, culpabilité, peur de ne pas être à la hauteur, besoin de rester disponible pour ses enfants.
PROMESSE : comprendre comment construire progressivement une activité digitale simple et structurée, sans devenir influenceuse et sans compétences techniques.
OBJECTIF : obtenir l'email avec un lead magnet rassurant, clair et actionnable.
TON : chaleureux, humain, premium, réaliste.`,
  },
  {
    id: "papa-salarie-fatigue",
    category: "Personas",
    title: "Papa salarié fatigué",
    description:
      "Créer une landing pour un salarié épuisé qui cherche une issue réaliste.",
    goal: "landing_complete",
    prompt: `PERSONA : salarié ou père de famille fatigué qui ne veut plus subir son travail, ses horaires et son stress financier.
DOULEURS : impression de survivre, manque d'énergie, peur de rester bloqué, frustration de ne pas profiter assez de sa famille.
PROMESSE : découvrir une méthode progressive pour construire une source de revenu complémentaire avec le digital et l'IA, sans tout quitter du jour au lendemain.
OBJECTIF : capturer l'email avec un guide crédible et rassurant.
TON : mature, empathique, concret, sans rêve irréaliste.`,
  },
  {
    id: "audience-froide",
    category: "Lead Magnet",
    title: "Audience froide",
    description:
      "Transformer une audience qui ne connaît pas encore la marque en prospects curieux.",
    goal: "landing_complete",
    prompt: `CONTEXTE : audience froide qui ne connaît pas encore la marque.
OBJECTIF : créer une landing de capture très claire qui attire l'attention sans forcer la vente.
STRUCTURE : problème concret, identification, mécanisme simple, valeur du guide, CTA email.
TON : pédagogique, humain, premium.
CONTRAINTE : éviter les promesses trop fortes et construire la confiance avant la conversion.`,
  },
  {
    id: "audience-chaude",
    category: "Lead Magnet",
    title: "Audience chaude",
    description: "Convertir une audience déjà intéressée en inscription email.",
    goal: "landing_complete",
    prompt: `CONTEXTE : audience déjà intéressée par le digital, l'IA, l'affiliation ou le business en ligne.
OBJECTIF : transformer l'intérêt en inscription email avec un lead magnet premium.
ANGLE : montrer que le guide aide à clarifier les prochaines étapes et éviter les erreurs classiques.
TON : expert, rassurant, orienté action.
CTA : recevoir gratuitement le guide et passer à une étape plus structurée.`,
  },
  {
    id: "anti-bullshit",
    category: "Objections",
    title: "Casser les objections",
    description:
      "Traiter les objections fortes sans agressivité ni promesse fake.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une landing qui casse ces objections : encore un système bullshit, je n'ai pas le temps, je ne suis pas technique, j'ai déjà trop dépensé, le marché est saturé, je vais abandonner.
MÉTHODE : répondre avec empathie, preuve de simplicité, progression réaliste et clarté.
TON : ferme, rassurant, premium, sans manipulation.
CTA : recevoir un guide gratuit avant d'investir encore dans une solution.`,
  },
  {
    id: "webinaire",
    category: "Tunnel",
    title: "Inscription webinaire",
    description:
      "Créer une landing pour inscrire à un atelier ou webinaire marketing digital.",
    goal: "landing_complete",
    prompt: `OFFRE GRATUITE : atelier ou webinaire sur le marketing digital, l'IA et l'automatisation.
OBJECTIF : donner envie de s'inscrire en expliquant le résultat concret de la session.
CIBLE : débutants ou personnes bloquées qui veulent comprendre quoi faire maintenant.
TON : expert accessible, premium, concret.
CONTRAINTE : pas de promesse de revenus, montrer une méthode claire et progressive.`,
  },
  {
    id: "checklist-digital",
    category: "Lead Magnet",
    title: "Checklist business digital",
    description:
      "Créer une page de capture pour une checklist simple et actionnable.",
    goal: "landing_complete",
    prompt: `LEAD MAGNET : checklist pour lancer ou débloquer une activité digitale avec l'IA.
OBJECTIF : montrer que la checklist permet de clarifier les étapes, éviter la dispersion et passer à l'action.
CIBLE : débutants, freelances, salariés frustrés, personnes qui tournent en rond.
TON : clair, premium, pratique, rassurant.
CTA : recevoir la checklist gratuitement.`,
  },
  {
    id: "guide-ia",
    category: "IA / Automatisation",
    title: "Mini-guide IA accessible",
    description:
      "Créer une capture email autour d'un guide IA pour non-techniciens.",
    goal: "landing_complete",
    prompt: `LEAD MAGNET : mini-guide pour utiliser l'IA et l'automatisation dans un business digital sans être technique.
DOULEURS : peur de la technique, surcharge d'outils, impression d'être en retard.
PROMESSE : comprendre les usages simples qui font gagner du temps et clarifient l'action.
TON : accessible, expert, premium, anti-jargon.
CTA : recevoir gratuitement le mini-guide.`,
  },
  {
    id: "offre-premium",
    category: "Offre",
    title: "Clarifier une offre premium",
    description:
      "Transformer une offre confuse en proposition claire et désirable.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une landing qui clarifie une offre premium et la rend immédiatement compréhensible.
À METTRE EN AVANT : cible, problème, transformation, mécanisme, bénéfices, objections, CTA.
TON : premium, limpide, expert marketing.
CONTRAINTE : éviter les phrases vagues, chaque bloc doit rendre l'offre plus claire.`,
  },
  {
    id: "freelance-prospection",
    category: "Freelance",
    title: "Freelance prospects",
    description:
      "Créer une landing pour attirer des leads qualifiés sans prospecter dans le vide.",
    goal: "landing_complete",
    prompt: `CIBLE : freelance ou indépendant qui veut attirer des prospects qualifiés sans prospecter dans le vide.
DOULEURS : irrégularité des demandes, peur du mois vide, difficulté à expliquer sa valeur.
PROMESSE : créer une page de capture claire qui transforme l'attention en opportunités commerciales.
TON : professionnel, humain, premium, orienté conversion.`,
  },
  {
    id: "coach-consultant",
    category: "Coach / Consultant",
    title: "Coach / consultant",
    description:
      "Créer une landing pour capter des prospects autour d'une expertise.",
    goal: "landing_complete",
    prompt: `CIBLE : coach, consultant ou expert qui veut obtenir des prospects qualifiés avec un contenu gratuit de valeur.
OBJECTIF : créer une landing de capture qui montre la valeur de l'expertise sans tout dévoiler.
STRUCTURE : problème précis, transformation, méthode, preuve de crédibilité, CTA.
TON : premium, pédagogique, rassurant.`,
  },
  {
    id: "capture-simple",
    category: "Email Capture",
    title: "Capture email directe",
    description: "Créer une page courte, claire et orientée inscription.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une landing courte pour récupérer un email rapidement.
STYLE : très clair, sans longueur inutile, bénéfice immédiat, CTA fort.
CONTENU : accroche, problème, valeur du lead magnet, rassurance, CTA final.
TON : humain, premium, direct, crédible.`,
  },
  {
    id: "hooks-reseaux",
    category: "Réseaux sociaux",
    title: "Hooks réseaux sociaux",
    description:
      "Générer des angles d'accroche pour promouvoir le lead magnet.",
    goal: "hooks",
    prompt: `OBJECTIF : générer des hooks puissants pour promouvoir un lead magnet marketing digital.
CIBLE : personnes bloquées, fatiguées des formations, attirées par l'IA et le business en ligne.
TON : émotionnel, crédible, non agressif.
CONTRAINTE : hooks courts, variés, sans promesse fake.`,
  },
  {
    id: "cta-premium",
    category: "CTA",
    title: "CTA capture premium",
    description:
      "Créer plusieurs CTA premium pour inciter à laisser son email.",
    goal: "cta",
    prompt: `OBJECTIF : générer des CTA premium pour une page de capture email.
CONTEXTE : lead magnet gratuit, audience prudente, peur de se tromper encore.
TON : rassurant, clair, orienté action.
CONTRAINTE : éviter les CTA agressifs ou trop commerciaux.`,
  },
  {
    id: "benefices-transformation",
    category: "Bénéfices",
    title: "Bénéfices transformation",
    description:
      "Transformer des caractéristiques en bénéfices émotionnels et concrets.",
    goal: "benefits",
    prompt: `OBJECTIF : générer des bénéfices clairs pour une landing de capture.
ANGLE : ne pas lister des fonctionnalités, mais montrer ce que la personne va comprendre, ressentir et pouvoir faire après le lead magnet.
TON : humain, concret, premium.
CONTRAINTE : bénéfices spécifiques, pas de banalités.`,
  },
  {
    id: "variants-hero",
    category: "Variantes",
    title: "Variantes A/B Hero",
    description:
      "Créer plusieurs angles de hero pour tester la meilleure accroche.",
    goal: "variants",
    prompt: `OBJECTIF : générer plusieurs variantes de hero pour une page de capture.
VARIER : émotion, clarté, douleur, promesse, curiosité, mécanisme.
CIBLE : débutants marketing digital ou personnes bloquées après formations.
TON : premium, humain, crédible.
CONTRAINTE : aucune promesse de richesse rapide.`,
  },
  {
    id: "anti-procrastination",
    category: "Psychologie",
    title: "Anti-procrastination business",
    description:
      "Créer une capture autour du blocage, de la dispersion et de l'action.",
    goal: "landing_complete",
    prompt: `CIBLE : personnes qui consomment beaucoup de contenu business mais n'agissent pas vraiment.
DOULEURS : dispersion, peur de mal faire, fatigue mentale, honte de repousser encore.
PROMESSE : obtenir un plan simple pour reprendre une action claire cette semaine.
TON : empathique, lucide, premium, sans jugement.
CTA : recevoir le plan gratuit.`,
  },
  {
    id: "business-local",
    category: "Business local",
    title: "Business local digitalisé",
    description: "Aider un indépendant local à capter des prospects en ligne.",
    goal: "landing_complete",
    prompt: `CIBLE : indépendant, artisan ou petit business local qui veut obtenir plus de demandes via le digital.
DOULEURS : manque de visibilité, bouche-à-oreille insuffisant, peur de la technique.
PROMESSE : comprendre comment créer un système simple de capture de prospects en ligne.
TON : accessible, concret, professionnel, premium.`,
  },
  {
    id: "createur-monetisation",
    category: "Créateur",
    title: "Créateur qui veut monétiser",
    description: "Convertir une audience en prospects avant de vendre.",
    goal: "landing_complete",
    prompt: `CIBLE : créateur de contenu qui a une audience mais ne sait pas comment la monétiser proprement.
OBJECTIF : créer une page de capture pour transformer l'attention en liste email.
ANGLE : ne pas dépendre uniquement des algorithmes, construire un actif durable.
TON : stratégique, premium, concret, humain.`,
  },
  {
    id: "chatgpt-vs-lgd",
    category: "Positionnement",
    title: "Pourquoi pas juste ChatGPT ?",
    description:
      "Expliquer la valeur d'une méthode guidée plutôt qu'un outil brut.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une landing qui explique pourquoi une personne bloquée a besoin d'un chemin guidé, pas seulement d'un outil IA brut.
ANGLE : ChatGPT peut répondre, mais LGD structure l'action, les modules, les étapes et la transformation marketing.
TON : respectueux, crédible, premium, sans dénigrer les autres outils.
CTA : recevoir le guide gratuit pour voir le chemin complet.`,
  },
  {
    id: "urgence-douce",
    category: "Conversion",
    title: "Urgence douce",
    description: "Créer une tension émotionnelle sans manipulation agressive.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une page qui montre le coût de l'inaction sans faire peur artificiellement.
DOULEURS : repousser encore, rester bloqué, continuer à consommer sans construire, perdre confiance.
PROMESSE : faire un premier pas simple et structuré grâce au lead magnet.
TON : lucide, humain, premium, sans pression excessive.`,
  },
  {
    id: "tunnel-affiliation",
    category: "Tunnel",
    title: "Tunnel affiliation complet",
    description: "Préparer naturellement une séquence email d'affiliation.",
    goal: "landing_complete",
    prompt: `OBJECTIF : créer une landing de capture qui prépare une vente par affiliation dans une séquence email.
CONTEXTE : ne pas vendre immédiatement, récupérer l'email avec un lead magnet puissant, puis nourrir la relation.
CONTENU : identification, problème, guide gratuit, bénéfices, rassurance, CTA.
TON : premium, humain, expert marketing, sans agressivité.`,
  },
];

const PROMPT_LIBRARY_CATEGORIES = Array.from(
  new Set(PROMPT_LIBRARY.map((item) => item.category)),
);

function readMarketingProfileContext(): string {
  if (typeof window === "undefined") return "";

  const storageKeys = [
    "lgd_user_marketing_profile",
    "lgd_marketing_profile",
    "user_marketing_profile",
    "lgd_persona_profile",
    "lgd_cmo_user_context",
  ];

  for (const key of storageKeys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") continue;

      const entries = Object.entries(parsed as Record<string, unknown>)
        .filter(
          ([, value]) =>
            value !== null && value !== undefined && String(value).trim(),
        )
        .slice(0, 18)
        .map(([field, value]) => `- ${field} : ${String(value).slice(0, 260)}`);

      if (entries.length) {
        return `\n\nPERSONA / PROFIL MARKETING UTILISATEUR DÉJÀ CONNU PAR LGD :\n${entries.join("\n")}\n\nCONSIGNE : adapte le prompt à ce persona sans lui demander de tout répéter.`;
      }
    } catch {
      // profil absent ou ancien format ignoré volontairement
    }
  }

  return "";
}

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};

  const token =
    window.localStorage.getItem("access_token") ||
    window.localStorage.getItem("lgd_token") ||
    window.localStorage.getItem("token") ||
    window.localStorage.getItem("jwt") ||
    "";

  return token ? { Authorization: `Bearer ${token}` } : {};
}

function normalizeLayersSnapshot(
  raw: LayerData[] | null | undefined,
): LayerData[] {
  if (!Array.isArray(raw)) return [];

  try {
    const cloned = JSON.parse(JSON.stringify(raw));
    return Array.isArray(cloned)
      ? cloned.filter((item) => !!item && typeof item === "object")
      : [];
  } catch {
    return [];
  }
}

function buildLeadPreset(): LayerData[] {
  return [
    {
      id: "lead-title",
      type: "text",
      x: 74,
      y: 86,
      width: 560,
      height: 220,
      visible: true,
      selected: false,
      zIndex: 2,
      text: "Comment générer tes premiers leads qualifiés en 7 jours",
      style: {
        fontSize: 60,
        fontFamily: "Inter",
        color: "#ffffff",
        fontWeight: 800,
        lineHeight: 1.04,
      },
    } as LayerData,
    {
      id: "lead-subtitle",
      type: "text",
      x: 78,
      y: 320,
      width: 530,
      height: 136,
      visible: true,
      selected: false,
      zIndex: 3,
      text: "Une landing premium pensée pour transformer ton audience en vrais prospects sans dépendre uniquement des algorithmes.",
      style: {
        fontSize: 24,
        fontFamily: "Inter",
        color: "#e4e4e7",
        fontWeight: 500,
        lineHeight: 1.45,
      },
    } as LayerData,
    {
      id: "lead-cta",
      type: "text",
      x: 78,
      y: 474,
      width: 330,
      height: 72,
      visible: true,
      selected: false,
      zIndex: 4,
      text: "Recevoir la méthode maintenant",
      style: {
        fontSize: 22,
        fontFamily: "Inter",
        color: "#111111",
        fontWeight: 800,
        lineHeight: 1.2,
        backgroundColor: "#ffb800",
      },
    } as LayerData,
    {
      id: "lead-benefits-title",
      type: "text",
      x: 74,
      y: 620,
      width: 240,
      height: 60,
      visible: true,
      selected: false,
      zIndex: 5,
      text: "Bénéfices",
      style: {
        fontSize: 34,
        fontFamily: "Inter",
        color: "#ffb800",
        fontWeight: 800,
        lineHeight: 1.1,
      },
    } as LayerData,
    {
      id: "lead-benefit-1",
      type: "text",
      x: 78,
      y: 688,
      width: 520,
      height: 64,
      visible: true,
      selected: false,
      zIndex: 6,
      text: "• Attire des prospects plus qualifiés sans complexifier ton marketing.",
      style: {
        fontSize: 20,
        fontFamily: "Inter",
        color: "#ffffff",
        fontWeight: 600,
        lineHeight: 1.32,
      },
    } as LayerData,
    {
      id: "lead-benefit-2",
      type: "text",
      x: 78,
      y: 754,
      width: 520,
      height: 64,
      visible: true,
      selected: false,
      zIndex: 7,
      text: "• Transforme tes contenus en machine à leads plus cohérente.",
      style: {
        fontSize: 20,
        fontFamily: "Inter",
        color: "#ffffff",
        fontWeight: 600,
        lineHeight: 1.32,
      },
    } as LayerData,
    {
      id: "lead-benefit-3",
      type: "text",
      x: 78,
      y: 820,
      width: 520,
      height: 64,
      visible: true,
      selected: false,
      zIndex: 8,
      text: "• Crée une structure premium qui donne envie de s’inscrire.",
      style: {
        fontSize: 20,
        fontFamily: "Inter",
        color: "#ffffff",
        fontWeight: 600,
        lineHeight: 1.32,
      },
    } as LayerData,
  ];
}

function pickCmoString(
  payload: Record<string, any>,
  keys: string[],
  fallback = "",
) {
  for (const key of keys) {
    const value = payload?.[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
  }
  return fallback;
}

function isLeadEngineCmoPayload(
  payload: Record<string, any> | null | undefined,
) {
  if (!payload || typeof payload !== "object") return false;
  const rawModule = String(
    payload.module || payload.targetModule || payload.destination || "",
  ).toLowerCase();
  const rawPath = String(
    payload.path || payload.href || payload.url || "",
  ).toLowerCase();
  return (
    rawModule.includes("lead") ||
    rawModule.includes("funnel") ||
    rawPath.includes("/dashboard/lead-engine")
  );
}

function buildCmoLeadBrief(payload: Record<string, any>) {
  const audience = pickCmoString(
    payload,
    ["audience", "target", "cible"],
    "une audience qualifiée",
  );
  const offer = pickCmoString(
    payload,
    ["offer", "offer_name", "product", "produit", "magnetName"],
    "une offre premium",
  );
  const objective = pickCmoString(
    payload,
    ["objective", "goal", "objectif"],
    "transformer l’attention en prospects qualifiés",
  );
  const promise = pickCmoString(
    payload,
    ["promise", "promesse", "mainPromise"],
    "obtenir un résultat clair rapidement",
  );
  const angle = pickCmoString(
    payload,
    ["angle", "hook", "headline"],
    "landing premium orientée conversion",
  );
  const cta = pickCmoString(
    payload,
    ["cta", "ctaText", "cta_label"],
    "Recevoir l’accès maintenant",
  );

  return [
    `Audience : ${audience}`,
    `Offre : ${offer}`,
    `Objectif : ${objective}`,
    `Promesse : ${promise}`,
    `Angle : ${angle}`,
    `CTA : ${cta}`,
  ].join("\n");
}

function buildLeadPresetFromCmo(payload: Record<string, any>): LayerData[] {
  const preset = buildLeadPreset();
  const audience = pickCmoString(
    payload,
    ["audience", "target", "cible"],
    "ton audience idéale",
  );
  const offer = pickCmoString(
    payload,
    ["offer", "offer_name", "product", "produit", "magnetName"],
    "ton offre premium",
  );
  const objective = pickCmoString(
    payload,
    ["objective", "goal", "objectif"],
    "convertir plus de prospects qualifiés",
  );
  const promise = pickCmoString(
    payload,
    ["promise", "promesse", "mainPromise"],
    "obtenir un résultat clair et rapide",
  );
  const headline = pickCmoString(
    payload,
    ["headline", "title", "name", "campaignName", "campaign_name"],
    `Transforme ${audience} en prospects qualifiés`,
  );
  const subtitle = pickCmoString(
    payload,
    ["subtitle", "description", "brief", "context"],
    `Une landing premium construite par le CMO IA pour présenter ${offer}, clarifier la promesse et guider ${audience} vers l’action.`,
  );
  const cta = pickCmoString(
    payload,
    ["cta", "ctaText", "cta_label"],
    "Recevoir l’accès maintenant",
  );

  return preset.map((layer: any) => {
    if (!layer || typeof layer !== "object") return layer;

    if (layer.id === "lead-title") {
      return { ...layer, text: headline } as LayerData;
    }

    if (layer.id === "lead-subtitle") {
      return { ...layer, text: subtitle } as LayerData;
    }

    if (layer.id === "lead-cta") {
      return { ...layer, text: cta } as LayerData;
    }

    if (layer.id === "lead-benefit-1") {
      return {
        ...layer,
        text: `• Clarifie l’offre ${offer} pour donner envie de s’inscrire.`,
      } as LayerData;
    }

    if (layer.id === "lead-benefit-2") {
      return {
        ...layer,
        text: `• Convertit ${audience} avec une promesse simple : ${promise}.`,
      } as LayerData;
    }

    if (layer.id === "lead-benefit-3") {
      return {
        ...layer,
        text: `• Oriente chaque section vers l’objectif : ${objective}.`,
      } as LayerData;
    }

    return layer as LayerData;
  });
}

function safeParseLayers(raw: string | null): LayerData[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const normalized = normalizeLayersSnapshot(
      Array.isArray(parsed) ? (parsed as LayerData[]) : null,
    );
    return normalized.length > 0 ? normalized : null;
  } catch {
    return null;
  }
}

function safeParseHeight(raw: string | null): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.max(1200, Math.min(5000, Math.round(n)));
}

function safeParseArchives(raw: string | null): SavedArchive[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item) => {
        if (!item || typeof item !== "object") return null;

        const layers = normalizeLayersSnapshot((item as SavedArchive).layers);
        if (layers.length === 0) return null;

        return {
          id: String(
            (item as SavedArchive).id ||
              `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
          ),
          name: String((item as SavedArchive).name || "Archive sans nom"),
          createdAt: String(
            (item as SavedArchive).createdAt || new Date().toISOString(),
          ),
          layers,
          ctaUrl: String((item as SavedArchive).ctaUrl || DEFAULT_CTA_URL),
          canvasHeight:
            safeParseHeight(
              String((item as SavedArchive).canvasHeight ?? ""),
            ) ?? 1800,
        } as SavedArchive;
      })
      .filter(Boolean) as SavedArchive[];
  } catch {
    return [];
  }
}

function normalizeExportUrl(url: string) {
  const value = String(url || "").trim();
  if (!value) return "";
  if (
    value.startsWith("http://") ||
    value.startsWith("https://") ||
    value.startsWith("/") ||
    value.startsWith("#")
  ) {
    return value;
  }
  return `https://${value}`;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function toNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function getLayerStyle(layer: any) {
  return ((layer?.style ?? {}) as Record<string, any>) || {};
}

function getTextColor(style: Record<string, any>) {
  return String(style.fill || style.color || style.textColor || "#ffffff");
}

type LeadSection = {
  title: string;
  body: string;
};

const LEAD_SECTION_ORDER = [
  "HOOK ANTI-SCROLL",
  "HERO",
  "DOULEUR / IDENTIFICATION",
  "AGITATION",
  "MICRO TRANSFORMATION",
  "CE QUE TU RECOIS",
  "BENEFICES",
  "MECANISME",
  "PREUVE / RASSURANCE",
  "OBJECTIONS",
  "CTA FINAL",
  "FAQ COURTE",
  "A UTILISER EN PRIORITE",
];

const LEAD_SECTION_ALIASES: Record<string, string> = {
  HOOK: "HOOK ANTI-SCROLL",
  "HOOK ANTI SCROLL": "HOOK ANTI-SCROLL",
  "HOOK ANTI-SCROLL": "HOOK ANTI-SCROLL",
  "ANTI SCROLL": "HOOK ANTI-SCROLL",
  HERO: "HERO",
  IDENTIFICATION: "DOULEUR / IDENTIFICATION",
  DOULEUR: "DOULEUR / IDENTIFICATION",
  "DOULEUR IDENTIFICATION": "DOULEUR / IDENTIFICATION",
  "DOULEUR / IDENTIFICATION": "DOULEUR / IDENTIFICATION",
  AGITATION: "AGITATION",
  "MICRO TRANSFORMATION": "MICRO TRANSFORMATION",
  MICRO_TRANSFORMATION: "MICRO TRANSFORMATION",
  "CE QUE TU RECOIS": "CE QUE TU RECOIS",
  "CE QUE TU REÇOIS": "CE QUE TU RECOIS",
  CE_QUE_TU_RECOIS: "CE QUE TU RECOIS",
  "CE QUE TU VAS RECEVOIR": "CE QUE TU RECOIS",
  "CE QUE VOUS ALLEZ RECEVOIR": "BENEFICES",
  BENEFICE: "BENEFICES",
  BENEFICES: "BENEFICES",
  BÉNÉFICES: "BENEFICES",
  PROMESSE: "BENEFICES",
  "PROMESSE DU LEAD MAGNET": "BENEFICES",
  "POURQUOI CA DEBLOQUE": "MECANISME",
  "POURQUOI ÇA DÉBLOQUE": "MECANISME",
  MECANISME: "MECANISME",
  MÉCANISME: "MECANISME",
  "COMMENT CA MARCHE": "MECANISME",
  "COMMENT ÇA MARCHE": "MECANISME",
  RASSURANCE: "PREUVE / RASSURANCE",
  PREUVE: "PREUVE / RASSURANCE",
  "PREUVE / RASSURANCE": "PREUVE / RASSURANCE",
  OBJECTION: "OBJECTIONS",
  OBJECTIONS: "OBJECTIONS",
  CTA: "CTA FINAL",
  "CTA FINAL": "CTA FINAL",
  "MICRO FAQ": "FAQ COURTE",
  FAQ: "FAQ COURTE",
  "FAQ COURTE": "FAQ COURTE",
  "A UTILISER EN PRIORITE": "A UTILISER EN PRIORITE",
  "À UTILISER EN PRIORITÉ": "A UTILISER EN PRIORITE",
  "BLOC PRIORITAIRE A INJECTER": "A UTILISER EN PRIORITE",
  "BLOC PRIORITAIRE À INJECTER": "A UTILISER EN PRIORITE",
  REASSURANCE: "PREUVE / RASSURANCE",
  TRANSFORMATION: "MECANISME",
  ACTIVATION: "CTA FINAL",
  AUTHORITY: "PREUVE / RASSURANCE",
  AUTORITE: "PREUVE / RASSURANCE",
};

function cleanLeadLine(value: string) {
  return String(value || "")
    .replace(/^\s*[{\[]\s*$/g, "")
    .replace(/^\s*[}\]]\s*,?\s*$/g, "")
    .replace(
      /^\s*"?(title|heading|name|type|body|text|content|copy|value|sections|blocks|landing)"?\s*:\s*/i,
      "",
    )
    .replace(/^\s*"/, "")
    .replace(/",?\s*$/, "")
    .replace(/^#{1,6}\s*/g, "")
    .replace(/\*\*/g, "")
    .replace(/^\[\s*LGD_BLOCK\s*:\s*([^\]]+)\]\s*/i, "$1")
    .replace(/\[\s*\/\s*LGD_BLOCK\s*\]/gi, "")
    .replace(/^[•\-–]\s*/g, "• ")
    .trim();
}

function extractLeadValue(content: string, labels: string[]) {
  const lines = String(content || "").split(/\r?\n/);
  for (const label of labels) {
    const re = new RegExp(`^${label}\\s*[:：-]\\s*(.+)$`, "i");
    for (const line of lines) {
      const match = cleanLeadLine(line).match(re);
      if (match?.[1]?.trim()) return match[1].trim();
    }
  }
  return "";
}

function stripAccents(value: string) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function normalizeLeadHeading(value: string) {
  const raw = cleanLeadLine(value)
    .replace(/^BLOC\s*\d+\s*(?:[—–-]|:)?\s*/i, "")
    .replace(/^BLOCK\s*\d+\s*(?:[—–-]|:)?\s*/i, "")
    .replace(/^SECTION\s*\d+\s*(?:[—–-]|:)?\s*/i, "")
    .replace(/^\d+[.)]\s*/i, "")
    .replace(/[:：]\s*$/g, "")
    .trim();

  const normalized = stripAccents(raw)
    .toUpperCase()
    .replace(/[’']/g, " ")
    .replace(/\s*[—–-]\s*/g, " ")
    .replace(/\s*\/\s*/g, " / ")
    .replace(/\s+/g, " ")
    .trim();

  if (LEAD_SECTION_ALIASES[raw.toUpperCase()])
    return LEAD_SECTION_ALIASES[raw.toUpperCase()];
  if (LEAD_SECTION_ALIASES[normalized]) return LEAD_SECTION_ALIASES[normalized];

  if (normalized.includes("HERO")) return "HERO";
  if (normalized.includes("IDENTIFICATION") || normalized.includes("DOULEUR"))
    return "DOULEUR / IDENTIFICATION";
  if (normalized.includes("AGITATION")) return "AGITATION";
  if (normalized.includes("MICRO TRANSFORMATION") || normalized.includes("MICRO_TRANSFORMATION"))
    return "MICRO TRANSFORMATION";
  if (
    normalized.includes("CE QUE TU RECOIS") ||
    normalized.includes("CE_QUE_TU_RECOIS") ||
    normalized.includes("CE QUE VOUS RECEVEZ") ||
    normalized.includes("CE QUE VOUS ALLEZ RECEVOIR")
  )
    return "CE QUE TU RECOIS";
  if (
    normalized.includes("RECEVOIR") ||
    normalized.includes("BENEFICE") ||
    normalized.includes("PROMESSE")
  )
    return "BENEFICES";
  if (
    normalized.includes("MECANISME") ||
    normalized.includes("DEBLOQUE") ||
    normalized.includes("COMMENT CA MARCHE")
  )
    return "MECANISME";
  if (normalized.includes("RASSURANCE") || normalized.includes("PREUVE"))
    return "PREUVE / RASSURANCE";
  if (normalized.includes("OBJECTION")) return "OBJECTIONS";
  if (normalized.includes("CTA FINAL") || normalized === "CTA")
    return "CTA FINAL";
  if (normalized.includes("FAQ")) return "FAQ COURTE";
  if (
    normalized.includes("PRIORITAIRE") ||
    normalized.includes("UTILISER EN PRIORITE")
  )
    return "A UTILISER EN PRIORITE";
  if (normalized.includes("HOOK")) return "HOOK ANTI-SCROLL";

  return "";
}

function splitInlineLeadHeading(
  line: string,
): { title: string; body: string } | null {
  const cleaned = cleanLeadLine(line);
  if (!cleaned) return null;

  const inlineMatch = cleaned.match(
    /^(.{2,80}?)(?:\s*[:：]\s+|\s+[—–-]\s+)(.+)$/,
  );
  if (!inlineMatch) return null;

  const title = normalizeLeadHeading(inlineMatch[1] || "");
  const body = String(inlineMatch[2] || "").trim();

  if (!title || !body) return null;
  return { title, body };
}

function stringifyLeadJsonValue(value: unknown): string {
  if (value === null || value === undefined) return "";

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value).trim();
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => stringifyLeadJsonValue(item))
      .filter(Boolean)
      .join("\n");
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const preferredKeys = [
      "body",
      "text",
      "content",
      "copy",
      "paragraph",
      "description",
      "value",
      "message",
      "titre",
      "title",
      "subtitle",
      "sous_titre",
      "cta",
    ];

    const directParts = preferredKeys
      .map((key) => stringifyLeadJsonValue(record[key]))
      .filter(Boolean);

    if (directParts.length > 0) return directParts.join("\n");

    return Object.entries(record)
      .map(([key, entry]) => {
        const normalizedKey = normalizeLeadHeading(key);
        const valueText = stringifyLeadJsonValue(entry);
        if (!valueText) return "";
        return normalizedKey ? `${normalizedKey}\n${valueText}` : valueText;
      })
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function normalizeLeadAiRawContent(content: string): string {
  const raw = String(content || "")
    .replace(/```(?:json|JSON|ts|typescript)?/g, "")
    .replace(/```/g, "")
    .trim();

  if (!raw) return "";

  const candidates = [raw];
  const firstBrace = raw.search(/[\[{]/);
  const lastBrace = Math.max(raw.lastIndexOf("}"), raw.lastIndexOf("]"));
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(raw.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);

      if (Array.isArray(parsed)) {
        return parsed
          .map((item, index) => stringifyLeadSectionCandidate(item, index))
          .filter(Boolean)
          .join("\n\n");
      }

      if (parsed && typeof parsed === "object") {
        const record = parsed as Record<string, unknown>;
        const sectionsValue =
          record.sections ||
          record.blocks ||
          record.landing_blocks ||
          record.landingBlocks ||
          record.landing ||
          record.content;

        if (Array.isArray(sectionsValue)) {
          return sectionsValue
            .map((item, index) => stringifyLeadSectionCandidate(item, index))
            .filter(Boolean)
            .join("\n\n");
        }

        const ordered = LEAD_SECTION_ORDER.map((title) => {
          const matchingKey = Object.keys(record).find(
            (key) => normalizeLeadHeading(key) === title,
          );
          if (!matchingKey) return "";
          const body = stringifyLeadJsonValue(record[matchingKey]);
          return body ? `${title}\n${body}` : "";
        })
          .filter(Boolean)
          .join("\n\n");

        if (ordered) return ordered;

        const objectEntries = Object.entries(record)
          .map(([key, entry], index) => {
            const normalizedKey = normalizeLeadHeading(key);
            const valueText = stringifyLeadJsonValue(entry);
            if (!valueText) return "";
            return normalizedKey
              ? `${normalizedKey}\n${valueText}`
              : stringifyLeadSectionCandidate(entry, index);
          })
          .filter(Boolean)
          .join("\n\n");

        if (objectEntries) return objectEntries;
      }
    } catch {
      // Not JSON. Continue with text cleanup below.
    }
  }

  return raw
    .replace(/^\s*[{\[]\s*$/gm, "")
    .replace(/^\s*[}\]]\s*,?\s*$/gm, "")
    .replace(
      /^\s*"?(title|heading|name|type|body|text|content|copy|value|sections|blocks|landing|landing_blocks)"?\s*:\s*/gim,
      "",
    )
    .replace(/^\s*"?([A-ZÀ-Ÿ_ /-]{3,80})"?\s*:\s*$/gm, "$1")
    .replace(/^\s*"?([A-ZÀ-Ÿ_ /-]{3,80})"?\s*:\s*/gm, "$1\n")
    .replace(/[",]+\s*$/gm, "")
    .trim();
}

function stringifyLeadSectionCandidate(value: unknown, index: number): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();

  if (typeof value !== "object") return String(value || "").trim();

  const record = value as Record<string, unknown>;
  const rawTitle = String(
    record.title ||
      record.heading ||
      record.name ||
      record.type ||
      record.kind ||
      record.key ||
      "",
  ).trim();
  const normalizedTitle = normalizeLeadHeading(rawTitle);
  const title =
    normalizedTitle ||
    (rawTitle ? cleanLeadLine(rawTitle) : `BLOC ${index + 1}`);

  const body = stringifyLeadJsonValue(
    record.body ||
      record.text ||
      record.content ||
      record.copy ||
      record.paragraph ||
      record.description ||
      record.value ||
      record.items ||
      record.lines,
  );

  const cleanedBody = cleanLeadBody(body);
  if (!cleanedBody) return title;
  return `${title}\n${cleanedBody}`.trim();
}

function orderLeadSections(sections: LeadSection[]): LeadSection[] {
  const cleanedSections = sections
    .map((section) => ({
      title:
        normalizeLeadHeading(section.title) ||
        cleanLeadLine(section.title) ||
        "CONTENU LANDING",
      body: cleanLeadBody(section.body),
    }))
    .filter((section) => section.body && section.body !== "1");

  const merged: LeadSection[] = [];
  for (const section of cleanedSections) {
    const last = merged[merged.length - 1];
    if (last && last.title === section.title) {
      last.body = `${last.body}\n${section.body}`.trim();
    } else {
      merged.push({ title: section.title, body: section.body });
    }
  }

  const ordered = LEAD_SECTION_ORDER.map((title) =>
    merged.find((section) => section.title === title),
  ).filter(Boolean) as LeadSection[];
  const others = merged.filter(
    (section) => !LEAD_SECTION_ORDER.includes(section.title),
  );

  return [...ordered, ...others];
}

function parseTaggedLeadBlocks(content: string): LeadSection[] {
  const raw = String(content || "");
  if (!/\[\s*LGD_BLOCK\s*:/i.test(raw)) return [];

  const sections: LeadSection[] = [];
  const tagRegex =
    /\[\s*LGD_BLOCK\s*:\s*([^\]]+)\]\s*([\s\S]*?)(?=\[\s*LGD_BLOCK\s*:|\[\s*\/\s*LGD_BLOCK\s*\]|$)/gi;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(raw)) !== null) {
    const title =
      normalizeLeadHeading(match[1] || "") || cleanLeadLine(match[1] || "");
    const body = cleanLeadBody(match[2] || "");
    if (title && body) sections.push({ title, body });
  }

  if (sections.length > 0) return orderLeadSections(sections);
  return [];
}

function extractLeadSectionsFromJsonValue(
  value: unknown,
  fallbackTitle = "CONTENU LANDING",
): LeadSection[] {
  if (value === null || value === undefined) return [];

  if (typeof value === "string") {
    return parseLeadSections(value);
  }

  if (Array.isArray(value)) {
    return value
      .flatMap((item, index) =>
        extractLeadSectionsFromJsonValue(item, `BLOC ${index + 1}`),
      )
      .filter((section) => section.body);
  }

  if (typeof value !== "object") {
    const body = cleanLeadBody(String(value || ""));
    return body ? [{ title: fallbackTitle, body }] : [];
  }

  const record = value as Record<string, unknown>;
  const rawTitle = String(
    record.title ||
      record.heading ||
      record.name ||
      record.type ||
      record.kind ||
      record.key ||
      fallbackTitle ||
      "CONTENU LANDING",
  ).trim();
  const title =
    normalizeLeadHeading(rawTitle) || cleanLeadLine(rawTitle) || fallbackTitle;

  const nestedSections =
    record.sections ||
    record.blocks ||
    record.landing_blocks ||
    record.landingBlocks ||
    record.landing;

  if (nestedSections && nestedSections !== value) {
    const extracted = extractLeadSectionsFromJsonValue(nestedSections, title);
    if (extracted.length > 0) return extracted;
  }

  const body = stringifyLeadJsonValue(
    record.body ||
      record.text ||
      record.content ||
      record.copy ||
      record.paragraph ||
      record.description ||
      record.value ||
      record.items ||
      record.lines ||
      "",
  );

  const cleanedBody = cleanLeadBody(body);
  if (cleanedBody) return [{ title, body: cleanedBody }];

  const byKnownKeys = Object.entries(record)
    .flatMap(([key, entry]) => {
      const normalizedKey = normalizeLeadHeading(key);
      if (!normalizedKey) return [];
      return extractLeadSectionsFromJsonValue(entry, normalizedKey);
    })
    .filter((section) => section.body);

  return byKnownKeys;
}

function parseLeadSections(content: string): LeadSection[] {
  const rawContent = String(content || "").trim();
  if (!rawContent) return [];

  const taggedFromRaw = parseTaggedLeadBlocks(rawContent);
  if (taggedFromRaw.length > 1) return taggedFromRaw;

  const normalizedContent = normalizeLeadAiRawContent(rawContent);
  const taggedFromNormalized = parseTaggedLeadBlocks(normalizedContent);
  if (taggedFromNormalized.length > 1) return taggedFromNormalized;

  const text = normalizedContent
    .replace(/\r\n/g, "\n")
    .replace(/\[\s*LGD_BLOCK\s*:\s*([^\]]+)\]\s*/gi, "\n$1\n")
    .replace(/\[\s*\/\s*LGD_BLOCK\s*\]\s*/gi, "\n")
    .replace(/^\s*[{\[]\s*$/gm, "")
    .replace(/^\s*[}\]]\s*,?\s*$/gm, "")
    .replace(/^\s*"?([A-ZÀ-Ÿ0-9_ /’'()-]{3,90})"?\s*:\s*$/gm, "\n$1\n")
    .replace(/^\s*"?([A-ZÀ-Ÿ0-9_ /’'()-]{3,90})"?\s*:\s*/gm, "\n$1\n")
    .trim();
  if (!text) return [];

  const sections: LeadSection[] = [];
  let currentTitle = "";
  let currentLines: string[] = [];

  const flush = () => {
    const body = cleanLeadBody(currentLines.join("\n"));
    if (currentTitle && body) sections.push({ title: currentTitle, body });
    currentLines = [];
  };

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      if (currentLines.length > 0) currentLines.push("");
      continue;
    }

    const inlineHeading = splitInlineLeadHeading(line);
    if (inlineHeading) {
      flush();
      currentTitle = inlineHeading.title;
      currentLines.push(inlineHeading.body);
      continue;
    }

    const detected = normalizeLeadHeading(line);
    if (detected) {
      flush();
      currentTitle = detected;
      continue;
    }

    const markdownBlockMatch = cleanLeadLine(line).match(
      /^BLOC\s*\d+\s*(?:[—–-]|:)?\s*(.+)$/i,
    );
    const markdownDetected = markdownBlockMatch
      ? normalizeLeadHeading(markdownBlockMatch[1] || "")
      : "";
    if (markdownDetected) {
      flush();
      currentTitle = markdownDetected;
      continue;
    }

    if (!currentTitle && line) currentTitle = "CONTENU LANDING";
    currentLines.push(rawLine);
  }

  flush();

  const orderedSections = orderLeadSections(sections);
  if (orderedSections.length > 0) return orderedSections;

  return [{ title: "CONTENU LANDING", body: cleanLeadBody(text) }].filter(
    (section) => !!section.body,
  );
}
function shortLines(content: string, maxLines: number) {
  return String(content || "")
    .split(/\r?\n/)
    .map(cleanLeadLine)
    .filter(Boolean)
    .slice(0, maxLines)
    .join("\n");
}

function cleanLeadBody(content: string) {
  return String(content || "")
    .replace(/\[\s*LGD_BLOCK\s*:\s*([^\]]+)\]\s*/gi, "")
    .replace(/\[\s*\/\s*LGD_BLOCK\s*\]\s*/gi, "")
    .split(/\r?\n/)
    .map((line) => cleanLeadLine(line))
    .filter((line) => {
      if (!line) return false;
      if (/^[{\[}\]],?$/.test(line)) return false;
      if (/^"?[,}]?$/.test(line)) return false;
      if (/^\d+$/.test(line)) return false;
      if (/^(sections|blocks|landing|content)$/i.test(line)) return false;
      return true;
    })
    .join("\n")
    .trim();
}

function formatLeadBenefitsForCanvas(content: string) {
  const lines = cleanLeadBody(content)
    .split(/\r?\n/)
    .map((line) =>
      cleanLeadLine(line)
        .replace(/^[-•*]+\s*/g, "")
        .replace(/^\d+[.)\-:]\s*/g, "")
        .trim(),
    )
    .filter(Boolean);

  if (lines.length === 0) return "";
  if (lines.length === 1) return lines[0];

  return lines
    .map((line) => {
      if (/^[A-ZÀ-Ÿ0-9 _'’/-]{3,42}:$/i.test(line)) return line;
      return `• ${line}`;
    })
    .join("\n\n");
}

function looksLikeRawLeadPayloadText(value: string) {
  const text = String(value || "").trim();
  if (!text) return false;

  const lowered = text.toLowerCase();
  const jsonLikeLines = text
    .split(/\r?\n/)
    .filter((line) => /^\s*"?[a-zA-Z0-9_ -]{2,60}"?\s*:/.test(line))
    .length;

  return (
    /\[\s*LGD_BLOCK\s*:/i.test(text) ||
    jsonLikeLines >= 3 ||
    lowered.includes('"sections"') ||
    lowered.includes('"blocks"') ||
    lowered.includes('"landing_blocks"') ||
    lowered.includes('"landingblocks"') ||
    lowered.includes('"content"') ||
    lowered.includes('"body"') ||
    lowered.includes('"text"')
  );
}

function sanitizeLeadPayloadForCanvasText(value: string) {
  const text = String(value || "").trim();
  if (!text) return "";

  if (!looksLikeRawLeadPayloadText(text)) return text;

  const sections = parseLeadSections(text);
  const fromSections = sections
    .map((section) => cleanLeadBody(section.body))
    .filter(Boolean)
    .join("\n\n")
    .trim();

  if (fromSections) return fromSections;

  const normalized = normalizeLeadAiRawContent(text);
  const cleaned = cleanLeadBody(normalized);
  return cleaned || text;
}

function sanitizeLeadEditorLayers(nextLayers: LayerData[]) {
  return normalizeLayersSnapshot(nextLayers).map((layer: any) => {
    if (layer?.type !== "text" || typeof layer?.text !== "string") return layer;

    const cleanedText = sanitizeLeadPayloadForCanvasText(layer.text);
    if (!cleanedText || cleanedText === layer.text) return layer;

    return {
      ...layer,
      text: cleanedText,
    };
  }) as LayerData[];
}

function estimateLeadTextHeight(
  text: string,
  width: number,
  fontSize: number,
  lineHeight = 1.3,
) {
  const safeText = String(text || "").trim();
  if (!safeText) return Math.round(fontSize * lineHeight * 2);

  const averageCharWidth = Math.max(7, fontSize * 0.54);
  const charsPerLine = Math.max(18, Math.floor(width / averageCharWidth));
  const visualLines = safeText.split(/\r?\n/).reduce((total, line) => {
    const length = Math.max(1, cleanLeadLine(line).length);
    return total + Math.max(1, Math.ceil(length / charsPerLine));
  }, 0);

  return Math.ceil(visualLines * fontSize * lineHeight + 22);
}

function buildStructuredLandingLayers(
  content: string,
  ctaUrl: string,
  sales = false,
): { layers: LayerData[]; canvasHeight: number } | null {
  const sections = parseLeadSections(content);
  if (sections.length === 0) return null;

  const byTitle = new Map(
    sections.map((section) => [section.title, cleanLeadBody(section.body)]),
  );

  const hook = byTitle.get("HOOK ANTI-SCROLL") || "";
  const hero = byTitle.get("HERO") || sections[0]?.body || "";
  const identification = byTitle.get("DOULEUR / IDENTIFICATION") || "";
  const agitation = byTitle.get("AGITATION") || "";
  const microTransformation = byTitle.get("MICRO TRANSFORMATION") || "";
  const received = byTitle.get("CE QUE TU RECOIS") || "";
  const benefits = byTitle.get("BENEFICES") || "";
  const mechanism = byTitle.get("MECANISME") || "";
  const proof = byTitle.get("PREUVE / RASSURANCE") || "";
  const objections = byTitle.get("OBJECTIONS") || "";
  const ctaFinal = byTitle.get("CTA FINAL") || "";
  const faq = byTitle.get("FAQ COURTE") || "";
  const priority = byTitle.get("A UTILISER EN PRIORITE") || "";

  const heroClean = cleanLeadBody(hero || hook);
  const heroLines = heroClean
    .split(/\r?\n/)
    .map(cleanLeadLine)
    .filter(Boolean);

  const title =
    extractLeadValue(heroClean, ["TITRE", "TITLE"]) ||
    heroLines[0] ||
    "Transformez vos idées en actions marketing concrètes";

  const subtitle =
    extractLeadValue(heroClean, ["SOUS-TITRE", "SOUS TITRE", "SUBTITLE"]) ||
    heroLines.slice(1, 4).join("\n") ||
    shortLines(identification, 2) ||
    "Un chemin clair pour passer des réponses IA à une vraie exécution marketing.";

  const cta =
    extractLeadValue(heroClean, ["CTA PRINCIPAL", "CTA"]) ||
    shortLines(ctaFinal, 1) ||
    shortLines(priority, 1) ||
    (sales ? "Découvrir l’offre" : "Recevoir le guide gratuit");

  const stamp = Date.now();
  const nextLayers: LayerData[] = [];
  let cursorY = 80;
  let zIndex = 10;

  const pushText = ({
    id,
    text,
    x = 84,
    width = 790,
    fontSize,
    fontWeight,
    color = "#ffffff",
    lineHeight = 1.28,
    backgroundColor,
    minHeight,
    gap = 0,
  }: {
    id: string;
    text: string;
    x?: number;
    width?: number;
    fontSize: number;
    fontWeight: number;
    color?: string;
    lineHeight?: number;
    backgroundColor?: string;
    minHeight?: number;
    gap?: number;
  }) => {
    const cleanText = cleanLeadBody(text);
    if (!cleanText) return;

    const estimatedHeight = Math.max(
      minHeight || 24,
      estimateLeadTextHeight(cleanText, width, fontSize, lineHeight),
    );

    nextLayers.push({
      id: `${id}-${stamp}-${zIndex}`,
      type: "text",
      x,
      y: cursorY,
      width,
      height: estimatedHeight,
      visible: true,
      selected: false,
      zIndex,
      text: cleanText,
      style: {
        fontSize,
        fontFamily: "Inter",
        color,
        fontWeight,
        lineHeight,
        ...(backgroundColor ? { backgroundColor } : {}),
      },
    } as LayerData);

    zIndex += 1;
    cursorY += estimatedHeight + gap;
  };

  const pushSection = (label: string, body: string, options?: { accent?: boolean }) => {
    const cleanBody = cleanLeadBody(body);
    if (!cleanBody) return;

    cursorY += 32;
    pushText({
      id: `lead-ai-section-label-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      text: label,
      fontSize: 24,
      fontWeight: 900,
      color: "#ffb800",
      lineHeight: 1.12,
      minHeight: 36,
      gap: 12,
    });

    pushText({
      id: `lead-ai-section-body-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      text: cleanBody,
      fontSize: options?.accent ? 22 : 20,
      fontWeight: options?.accent ? 700 : 500,
      color: options?.accent ? "#ffb800" : "#ffffff",
      lineHeight: options?.accent ? 1.22 : 1.34,
      minHeight: 80,
      gap: 18,
    });
  };

  pushText({
    id: "lead-ai-hero-title",
    x: 80,
    width: 790,
    text: title,
    fontSize: 42,
    fontWeight: 900,
    lineHeight: 1.06,
    minHeight: 120,
    gap: 28,
  });

  pushText({
    id: "lead-ai-hero-subtitle",
    x: 84,
    width: 760,
    text: subtitle,
    fontSize: 22,
    fontWeight: 500,
    color: "#e4e4e7",
    lineHeight: 1.35,
    minHeight: 90,
    gap: 34,
  });

  pushText({
    id: "lead-ai-hero-cta",
    x: 84,
    width: 500,
    text: cta,
    fontSize: 22,
    fontWeight: 900,
    color: "#111111",
    lineHeight: 1.18,
    backgroundColor: "#ffb800",
    minHeight: 72,
    gap: 52,
  });

  pushSection(
    "Pourquoi c’est important",
    identification || hook || "Vous avez des idées, mais il manque encore un chemin clair pour les transformer en action.",
  );

  pushSection(
    "Ce que ça coûte de rester bloqué",
    agitation,
  );

  pushSection(
    "La transformation promise",
    microTransformation || benefits,
  );

  pushSection(
    "Ce que vous recevez",
    received || benefits,
  );

  pushSection(
    "Comment ça marche",
    mechanism || "LGD aide à passer de l’idée à une page, puis à une action marketing claire.",
  );

  pushSection(
    "Pourquoi c’est crédible",
    proof,
  );

  pushSection(
    "Objections levées",
    objections,
  );

  pushSection(
    "Questions fréquentes",
    faq,
  );

  if (ctaFinal) {
    cursorY += 34;
    pushText({
      id: "lead-ai-final-cta",
      text: ctaFinal,
      fontSize: 24,
      fontWeight: 900,
      color: "#ffb800",
      lineHeight: 1.22,
      minHeight: 96,
      gap: 40,
    });
  }

  const safeCtaUrl = normalizeExportUrl(ctaUrl);
  if (safeCtaUrl && !nextLayers.some((layer: any) => String(layer.text || "").includes(safeCtaUrl))) {
    pushText({
      id: "lead-ai-final-url",
      text: safeCtaUrl,
      fontSize: 18,
      fontWeight: 800,
      color: "#ffb800",
      lineHeight: 1.2,
      minHeight: 36,
      gap: 20,
    });
  }

  const canvasHeight = Math.max(1800, Math.ceil(cursorY + 180));
  return { layers: nextLayers, canvasHeight };
}

function parseLinearGradient(input: string | undefined | null) {
  const raw = String(input || "").trim();
  const match = raw.match(
    /linear-gradient\(([-\d.]+)deg,\s*([^,]+),\s*([^\)]+)\)/i,
  );
  if (!match) return null;
  return {
    angle: Number(match[1] || 135),
    color1: String(match[2] || "#000000").trim(),
    color2: String(match[3] || "#000000").trim(),
  };
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function LeadEnginePage() {
  const [editorKey, setEditorKey] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [workspacePrefix, setWorkspacePrefix] = useState<string | null>(null);
  const workspaceKey = (key: string) => (workspacePrefix || "") + key;
  const [initialLayers, setInitialLayers] = useState<LayerData[]>(() =>
    buildLeadPreset(),
  );
  const [layers, setLayers] = useState<LayerData[]>(() => buildLeadPreset());
  const [ctaUrl, setCtaUrl] = useState(DEFAULT_CTA_URL);
  const [copied, setCopied] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState("");
  const [canvasHeight, setCanvasHeight] = useState(1800);
  const [archiveName, setArchiveName] = useState("");
  const [archives, setArchives] = useState<SavedArchive[]>([]);
  const [exporting, setExporting] = useState<"" | "png" | "jpeg">("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState("");
  const [generationContract, setGenerationContract] = useState<{mode: string; text: string} | null>(null);
  const [aiBrief, setAiBrief] = useState("");
  const [strategicBrief, setStrategicBrief] = useState("");
  const [strategicNotice, setStrategicNotice] = useState("");
  const [missionScope, setMissionScope] = useState<{id: string; scope: string; authorization: string} | null>(null);
  const [briefLoaded, setBriefLoaded] = useState(false);
  const [strategicStorageReady, setStrategicStorageReady] = useState(false);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferDraft, setTransferDraft] = useState<{text: string; previous: string | null; key: string} | null>(null);
  const transferLock = useRef(false);
  const [correctionSource, setCorrectionSource] = useState("");
  const [correctionConfirm, setCorrectionConfirm] = useState(false);
  const [correctionBackup, setCorrectionBackup] = useState<{layers: LayerData[]; height: number; cta: string} | null>(null);
  const [returnedCorrection, setReturnedCorrection] = useState<{text: string; key: string; raw: string} | null>(null);
  const briefRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = briefRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(180, el.scrollHeight + 2)}px`;
  }, [aiBrief]);
  const serverRevision = useRef<number | null>(null);
  const serverWorkspaceBusy = useRef(false);
  async function saveStrategicCanvas(canvas: {layers: LayerData[]; height: number; cta: string}, original?: {layers: LayerData[]; height: number; cta: string}, corrected?: string) {
    if (!missionScope || !workspaceReady || serverWorkspaceBusy.current) throw new Error("Sauvegarde stratégique indisponible.");
    const scope = missionScope;
    const headers = getAuthHeaders();
    if (headers.Authorization !== scope.authorization) throw new Error("Session modifiée.");
    const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
    if (!base) throw new Error("API indisponible.");
    serverWorkspaceBusy.current = true;
    try {
      const url = base + "/coach/strategic-mission/layer-workspace";
      if (serverRevision.current === null) {
        const response = await fetch(url + "?mission_id=" + encodeURIComponent(scope.id), {headers, credentials: "include", cache: "no-store"});
        const data = await response.json();
        if (!response.ok || !data.success || data.mission_id !== scope.id || data.project_scope !== scope.scope) throw new Error("Espace serveur non vérifiable.");
        if (data.workspace) {
          if (!original || JSON.stringify(data.workspace.canvas) !== JSON.stringify(original)) throw new Error("Une sauvegarde serveur existe déjà. Restauration nécessaire avant modification.");
          serverRevision.current = data.workspace.revision;
        } else serverRevision.current = 0;
      }
      if (getAuthHeaders().Authorization !== scope.authorization) throw new Error("Session modifiée.");
      const expected = serverRevision.current;
      const response = await fetch(url, {method: "PUT", credentials: "include", cache: "no-store", headers: {...headers, "Content-Type": "application/json"}, body: JSON.stringify({mission_id: scope.id, expected_revision: expected, canvas, original, corrected_deliverable: corrected})});
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || data.revision !== expected + 1) throw new Error(typeof data.detail === "string" ? data.detail : "Sauvegarde serveur non confirmée.");
      if (getAuthHeaders().Authorization !== scope.authorization) throw new Error("Session modifiée après sauvegarde.");
      serverRevision.current = data.revision;
    } finally { serverWorkspaceBusy.current = false; }
  }
  async function transferToAlex() {
    if (!missionScope || transferBusy || aiLoading || !hydrated) return;
    const text = [...layers].filter(l => l.type === "text" && l.visible !== false && String(l.text || "").trim()).sort((a,b) => Number(a.y || 0) - Number(b.y || 0)).map(l => String(l.text).trim()).join("\n\n");
    if (!text || text.length > 16000) { setStrategicNotice("Le document doit contenir entre 1 et 16 000 caractères de texte visible."); return; }
    try {
      const key = "lgd:strategic-review:v1:" + missionScope.scope + ":" + missionScope.id;
      setTransferDraft({text, key, previous: sessionStorage.getItem(key)});
    } catch { setStrategicNotice("Transfert impossible. Ton document est conservé."); }
  }
  async function confirmTransferToAlex() {
    if (!transferDraft || !missionScope || transferBusy || aiLoading || !hydrated || transferLock.current) return;
    const {text, key: expectedKey, previous: expectedPrevious} = transferDraft;
    transferLock.current = true;
    setTransferBusy(true);
    try {
      const headers = getAuthHeaders();
      if (!headers.Authorization || headers.Authorization !== missionScope.authorization) throw new Error("Compte modifié. Recharge la mission.");
      const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
      if (!base) throw new Error("API indisponible.");
      const response = await fetch(base + "/coach-profile", {headers, credentials: "include", cache: "no-store"});
      if (!response.ok) throw new Error("Mission non vérifiable.");
      const {profile} = await response.json();
      const m = profile?.alex_dynamic_mission_v1;
      const snapshot = profile?.coach_v2 || profile?.coachV2 || profile?.coachV2Snapshot;
      if (m?.status !== "active" || m.module !== "lead_engine" || m.id !== missionScope.id || m.project_scope !== missionScope.scope || m.project_scope !== snapshot?.context?.startedAtISO || getAuthHeaders().Authorization !== headers.Authorization) throw new Error("La mission ou le compte a changé.");
      const key = "lgd:strategic-review:v1:" + m.project_scope + ":" + m.id;
      const previous = sessionStorage.getItem(key);
      if (key !== expectedKey || previous !== expectedPrevious) throw new Error("Le brouillon a changé. Relance le transfert pour confirmer la nouvelle version.");
      const currentText = [...layers].filter(l => l.type === "text" && l.visible !== false && String(l.text || "").trim()).sort((a,b) => Number(a.y || 0)-Number(b.y || 0)).map(l => String(l.text).trim()).join("\n\n");
      if (currentText !== text) throw new Error("Le document a changé. Relance le transfert.");
      await saveStrategicCanvas({layers: normalizeLayersSnapshot(layers), height: canvasHeight, cta: ctaUrl});
      sessionStorage.setItem(key, text);
      window.location.assign("/dashboard/coach-ia/v2");
    } catch (e) { setStrategicNotice(e instanceof Error ? e.message : "Transfert impossible. Ton document est conservé."); }
    finally { transferLock.current = false; setTransferBusy(false); setTransferDraft(null); }
  }
  useEffect(() => {
    const explicitStrategic = new URLSearchParams(window.location.search).get("strategic") === "1";
    if (!explicitStrategic) { setWorkspacePrefix(""); return; }
    const controller = new AbortController();
    setStrategicNotice("Chargement de la mission Alex…");
    void (async () => {
      try {
        const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
        if (!base) throw new Error();
        const response = await fetch(base + "/coach-profile", { headers: getAuthHeaders(), credentials: "include", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const { profile } = await response.json();
        const snapshot = profile?.coach_v2 || profile?.coachV2 || profile?.coachV2Snapshot;
        const mission = profile?.alex_dynamic_mission_v1;
        if (mission?.status !== "active" || mission.module !== "lead_engine" || !mission.project_scope || mission.project_scope !== snapshot?.context?.startedAtISO) throw new Error();
        if (controller.signal.aborted) return;
        const authorization = getAuthHeaders().Authorization;
        if (!authorization || typeof mission.id !== "string") throw new Error();
        setMissionScope({id: mission.id, scope: mission.project_scope, authorization});
        const isSalesPage = /page de vente/i.test([mission.title, mission.objective].join(" "));
        let canonicalBrief = "";
        if (isSalesPage) {
          const project = profile?.alex_business_project;
          if (!project || typeof project !== "object") throw new Error();
          const fields: [string, unknown][] = [
            ["Offre", project.offerDescription || snapshot.context.offerDescription],
            ["Modèle économique", project.parcours === "mrr" ? "MRR — formation avec droits de revente déclarés" : project.businessModel],
            ["Prix en euros", project.businessResourcesV3?.priceEUR],
            ["Précisions sur l'offre et les droits", project.businessResourcesV3?.modelDetails],
            ["Public cible et avatar marketing", project.targetAudienceDescription || snapshot.context.targetAudienceDescription],
            ["Problème client", project.problemSolved],
            ["Transformation visée", project.transformationPromise],
            ["Positionnement", project.positioning],
            ["Angle commercial", project.salesAngle],
          ];
          const marketingBrief = fields
            .filter(([, value]) => (typeof value === "string" && value.trim()) || (typeof value === "number" && Number.isFinite(value)))
            .map(([label, value]) => label + " : " + String(value))
            .join("\n");
          canonicalBrief = "LGD_BRIEF_METIER_V1:VENTE\nObjectif : rédiger une page de vente destinée au prospect.\n" + marketingBrief;
        } else {
          canonicalBrief = [mission.title, mission.objective, mission.brief, ...(Array.isArray(mission.actions) ? mission.actions : []), "Résultat attendu : " + mission.expectedResult, "Critères : " + (mission.validationCriteria || []).join(" ; ")].join("\n");
        }
        setStrategicBrief(canonicalBrief);
        setStrategicNotice("Mission Alex disponible. Ton document actuel est conservé.");
        if (authorization && typeof mission.id === "string") {
          const key = "lgd:lead-strategic:v1:" + mission.project_scope + ":" + mission.id;
          try {
            const saved = JSON.parse(sessionStorage.getItem(key) || "null");
            if (saved?.authorization === authorization && saved.canonical === canonicalBrief && saved.loaded === true && typeof saved.brief === "string" && typeof saved.result === "string") {
              setAiBrief(saved.brief); setAiResult(saved.result); setBriefLoaded(true);
              if (typeof saved.correction === "string") setCorrectionSource(saved.correction);
              setStrategicNotice("Brief et résultat Alex restaurés. Tes calques sont conservés.");
            }
          } catch { /* Invalid or unavailable session storage: keep server brief available. */ }
          setStrategicStorageReady(true);
          setWorkspacePrefix("lgd:lead-workspace:" + mission.project_scope + ":" + mission.id + ":");
        }
        if (isSalesPage && authorization && new URLSearchParams(window.location.search).get("correction") === "1") {
          const key = "lgd:strategic-review:v1:" + mission.project_scope + ":" + mission.id + ":lead-return";
          const raw = sessionStorage.getItem(key);
          if (raw) {
            const item = JSON.parse(raw);
            if (item.authorization === authorization && item.scope === mission.project_scope && item.id === mission.id && typeof item.text === "string" && item.text.trim() && item.text.length <= 16000) {
              setReturnedCorrection({text: item.text, key, raw});
            }
          }
        }
      } catch {
        if (!controller.signal.aborted && explicitStrategic) setStrategicNotice("Mission Alex indisponible ou hors projet actif.");
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!strategicStorageReady || !missionScope || !briefLoaded || !strategicBrief || getAuthHeaders().Authorization !== missionScope.authorization) return;
    try {
      sessionStorage.setItem("lgd:lead-strategic:v1:" + missionScope.scope + ":" + missionScope.id, JSON.stringify({authorization: missionScope.authorization, canonical: strategicBrief, loaded: true, brief: aiBrief, result: aiResult, correction: correctionSource}));
    } catch { /* No generation or editor changes on storage failure. */ }
  }, [strategicStorageReady, missionScope, briefLoaded, strategicBrief, aiBrief, aiResult, correctionSource]);

  const [aiGoal, setAiGoal] = useState<
    "landing_complete" | "hooks" | "cta" | "benefits" | "variants"
  >("landing_complete");
  const [aiLastGoal, setAiLastGoal] = useState<
    "landing_complete" | "hooks" | "cta" | "benefits" | "variants"
  >("landing_complete");
  const [aiQuota, setAiQuota] = useState<AIQuotaState>(DEFAULT_AI_QUOTA);
  const [aiQuotaLoading, setAiQuotaLoading] = useState(false);
  const [aiQuotaUnavailable, setAiQuotaUnavailable] = useState(false);
  const [aiQuotaMessage, setAiQuotaMessage] = useState("");
  const [premiumOpen, setPremiumOpen] = useState(true);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState(false);
  const [promptLibraryCategory, setPromptLibraryCategory] = useState("Tous");
  const [cmoLoading, setCmoLoading] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const layersRef = useRef<LayerData[]>(layers);
  const canvasHeightRef = useRef<number>(canvasHeight);

  const aiResultSections = useMemo(() => {
    if (aiLastGoal !== "landing_complete") return [];
    const sections = parseLeadSections(aiResult);
    if (sections.length <= 1 && sections[0]?.title === "CONTENU LANDING")
      return [];

    return sections
      .filter((section) => section.body.trim().length > 0)
      .sort((a, b) => {
        const indexA = LEAD_SECTION_ORDER.indexOf(a.title);
        const indexB = LEAD_SECTION_ORDER.indexOf(b.title);
        const safeA = indexA === -1 ? 999 : indexA;
        const safeB = indexB === -1 ? 999 : indexB;
        return safeA - safeB;
      });
  }, [aiLastGoal, aiResult]);

  const aiQuotaKnown = !aiQuotaUnavailable && aiQuota.tokens_limit > 0;
  const canUseAI = !aiQuotaKnown || aiQuota.remaining > 0;
  const aiQuotaStatusLabel = aiQuotaLoading
    ? "Synchronisation quota IA..."
    : aiQuotaUnavailable
      ? "Quota IA : statut indisponible • génération autorisée"
      : aiQuotaKnown
        ? `Quota IA : ${aiQuota.remaining.toLocaleString()} / ${aiQuota.tokens_limit.toLocaleString()} • Plan ${aiQuota.plan}`
        : "Quota IA : synchronisation en cours • génération autorisée";

  const visiblePromptLibrary = useMemo(() => {
    if (promptLibraryCategory === "Tous") return PROMPT_LIBRARY;
    return PROMPT_LIBRARY.filter(
      (item) => item.category === promptLibraryCategory,
    );
  }, [promptLibraryCategory]);

  function syncQuotaFromPayload(raw: any) {
    if (!raw || typeof raw !== "object") return;
    setAiQuota({
      plan: String(raw.plan || aiQuota.plan || "essentiel"),
      remaining: Math.max(0, Number(raw.remaining ?? 0) || 0),
      tokens_used: Math.max(0, Number(raw.tokens_used ?? 0) || 0),
      tokens_limit: Math.max(0, Number(raw.tokens_limit ?? 0) || 0),
    });
  }

  async function refreshAIQuota() {
    const apiBaseUrl = String(process.env.NEXT_PUBLIC_API_URL || "").replace(
      /\/$/,
      "",
    );

    if (!apiBaseUrl) {
      setAiQuotaUnavailable(true);
      setAiQuotaLoading(false);
      return;
    }

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);

    try {
      setAiQuotaLoading(true);
      const response = await fetch(`${apiBaseUrl}/ai-quota/global`, {
        method: "GET",
        credentials: "include",
        headers: getAuthHeaders(),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setAiQuotaUnavailable(true);
        return;
      }

      setAiQuotaUnavailable(false);
      syncQuotaFromPayload(data);
    } catch (error) {
      console.error("[LeadEngine quota]", error);
      setAiQuotaUnavailable(true);
    } finally {
      window.clearTimeout(timeout);
      setAiQuotaLoading(false);
    }
  }

  function handleQuotaExceeded(data: any) {
    const detail = data?.detail;
    const quota = detail?.quota || data?.quota;
    if (quota) syncQuotaFromPayload(quota);
    const message =
      (typeof detail === "string" ? detail : detail?.message) || data?.message || "Génération refusée par le contrôle de quota. Vérifie les plafonds journalier et mensuel.";
    setAiQuotaMessage(String(message));
    window.alert(String(message));
  }

  function extractAIContent(data: any): string {
    const blocks = Array.isArray(data?.blocks)
      ? data.blocks
      : Array.isArray(data?.sections)
        ? data.sections
        : Array.isArray(data?.landing_blocks)
          ? data.landing_blocks
          : Array.isArray(data?.landingBlocks)
            ? data.landingBlocks
            : [];

    if (blocks.length) {
      return blocks
        .map((block: any, index: number) =>
          stringifyLeadSectionCandidate(block, index),
        )
        .filter(Boolean)
        .join("\n\n");
    }

    const directValue =
      data?.content ??
      data?.result ??
      data?.text ??
      data?.message ??
      data?.output ??
      data?.landing ??
      "";

    if (Array.isArray(directValue)) {
      return directValue
        .map((block: any, index: number) =>
          stringifyLeadSectionCandidate(block, index),
        )
        .filter(Boolean)
        .join("\n\n");
    }

    if (directValue && typeof directValue === "object") {
      return normalizeLeadAiRawContent(JSON.stringify(directValue));
    }

    return String(directValue || "").trim();
  }

  function handleCtaUrlChange(nextValue: string) {
    const normalized = normalizeExportUrl(nextValue);
    setCtaUrl(normalized);
    try {
      window.localStorage.setItem(workspaceKey(STORAGE_CTA_KEY), normalized);
    } catch {
      // noop
    }
  }

  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    canvasHeightRef.current = canvasHeight;
  }, [canvasHeight]);

  useEffect(() => {
    if (workspacePrefix === null) return;
    try {
      const savedLayers = safeParseLayers(
        window.localStorage.getItem(workspaceKey(STORAGE_KEY)),
      );
      const savedCta =
        window.localStorage.getItem(workspaceKey(STORAGE_CTA_KEY)) ?? (workspacePrefix ? "" : DEFAULT_CTA_URL);
      const savedCanvasHeight = safeParseHeight(
        window.localStorage.getItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY)),
      );
      const savedArchives = safeParseArchives(
        window.localStorage.getItem(workspaceKey(STORAGE_ARCHIVES_KEY)),
      );

      const cmoRawPayload = window.localStorage.getItem(
        CMO_MODULE_AUTO_PAYLOAD_KEY,
      );
      const cmoPayload = cmoRawPayload ? JSON.parse(cmoRawPayload) : null;

      if (!workspacePrefix && isLeadEngineCmoPayload(cmoPayload)) {
        const cmoLayers = buildLeadPresetFromCmo(cmoPayload);
        const cmoBrief = buildCmoLeadBrief(cmoPayload);
        const cmoCtaUrl = normalizeExportUrl(
          pickCmoString(
            cmoPayload,
            ["cta_url", "ctaUrl", "url", "link"],
            savedCta || DEFAULT_CTA_URL,
          ),
        );

        setCmoLoading(true);
        setInitialLayers(cmoLayers);
        setLayers(cmoLayers);
        setCtaUrl(cmoCtaUrl);
        setCanvasHeight(savedCanvasHeight ?? 1800);
        setArchives(savedArchives);
        setAiBrief(cmoBrief);
        setAiGoal("landing_complete");
        setAiLastGoal("landing_complete");
        setArchiveName("Landing CMO IA");
        setEditorKey((value) => value + 1);

        window.localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(cmoLayers));
        window.localStorage.setItem(workspaceKey(STORAGE_CTA_KEY), cmoCtaUrl);
        window.localStorage.removeItem(CMO_MODULE_AUTO_PAYLOAD_KEY);

        window.setTimeout(() => setCmoLoading(false), 900);
        return;
      }

      const nextLayers =
        savedLayers && savedLayers.length > 0 ? savedLayers : buildLeadPreset();

      setInitialLayers(nextLayers);
      setLayers(nextLayers);
      setCtaUrl(normalizeExportUrl(savedCta));
      setCanvasHeight(savedCanvasHeight ?? 1800);
      setArchives(savedArchives);
    } catch {
      const preset = buildLeadPreset();
      setInitialLayers(preset);
      setLayers(preset);
      setCtaUrl(DEFAULT_CTA_URL);
      setCanvasHeight(1800);
      setArchives([]);
    } finally {
      setHydrated(true);
    }
  }, [workspacePrefix]);

  useEffect(() => {
    if (!hydrated) return;
    void refreshAIQuota();
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(workspaceKey(STORAGE_CTA_KEY), normalizeExportUrl(ctaUrl));
      window.localStorage.setItem(
        workspaceKey(STORAGE_CANVAS_HEIGHT_KEY),
        String(canvasHeight),
      );
      window.localStorage.setItem(
        workspaceKey(STORAGE_ARCHIVES_KEY),
        JSON.stringify(archives),
      );
    } catch {
      // noop
    }
  }, [ctaUrl, canvasHeight, archives, hydrated]);

  async function autoSaveMemory(content: string) {
    const trimmed = String(content || "").trim();
    if (!trimmed) return;

    try {
      await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/lead-engine/ai/save-memory`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            memory_type: "lead_brief",
            content: trimmed,
            emotional_profile: "human premium",
            business_context: "lead-engine",
          }),
        },
      );
    } catch (error) {
      console.error("[LeadEngine memory]", error);
    }
  }

  useEffect(() => {
    if (!aiBrief.trim()) return;

    const timer = window.setTimeout(() => {
      void autoSaveMemory(aiBrief);
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [aiBrief]);

  function applyPromptLibraryItem(item: PromptLibraryItem) {
    const personaContext = readMarketingProfileContext();
    const nextBrief = `${item.prompt}${personaContext}`.trim();

    setAiGoal(item.goal);
    setAiLastGoal(item.goal);
    setAiBrief(nextBrief);
    setAiResult("");
    setPremiumOpen(true);
    setPromptLibraryOpen(false);

    window.setTimeout(() => {
      rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  function buildPremiumAIBrief(sourceBrief: string, goal: string) {
    const userBrief = String(sourceBrief || "").trim();
    const safeBrief =
      userBrief || "Créer une landing premium orientée conversion.";

    if (safeBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE")) {
      return `${safeBrief}\n\nRédige uniquement les blocs commerciaux destinés au lecteur : HERO, DOULEUR / IDENTIFICATION, AGITATION, MICRO TRANSFORMATION, CE_QUE_TU_RECOIS, MECANISME, PREUVE / RASSURANCE, OBJECTIONS, CTA_FINAL. Vouvoiement, bénéfices concrets étayés, sans inventer de contenu, de témoignages ou de gains. Ne mentionne pas LGD sauf si LGD est le produit vendu. Aucun lien inventé, aucune consigne interne dans le texte public. Le CTA doit viser la découverte ou l’achat de l’offre payante, jamais la réception d’un guide gratuit. Utilise le prix renseigné comme prix commercial. L’avatar est un outil interne, ne le nomme pas dans la page. Pour le MRR déclaré, ne redemande pas la licence ; ne suppose pas ses conditions particulières ni les modalités d’achat. Objectif technique : ${goal}`;
    }
    return `
${safeBrief}

CONSIGNE QUALITÉ LGD — À RESPECTER STRICTEMENT :
Tu écris pour une landing de capture email premium, pas pour une page de vente agressive.
Le but est de donner envie de laisser son email pour recevoir un lead magnet très utile, puis de préparer naturellement la conversion.

NIVEAU ATTENDU :
- émotion forte mais crédible ;
- expertise marketing digital réelle ;
- ton humain, empathique, premium, sans bullshit ;
- aucune promesse de richesse rapide ;
- aucune phrase générique de type IA ;
- aucun jargon technique inutile ;
- aucune formule corporate froide.

TU DOIS EXPLOITER LES ÉLÉMENTS DU BRIEF UTILISATEUR :
- l'offre ;
- la cible ;
- les personas ;
- les douleurs visibles ;
- les douleurs cachées ;
- les objections ;
- la promesse ;
- le résultat rêvé ;
- le CTA final.

SI LE BRIEF PARLE DE LGD, MRR, affiliation, business en ligne, formations, IA, automatisation ou revenus complémentaires :
- parle à une personne qui a déjà essayé plusieurs méthodes sans résultat ;
- montre que tu comprends la fatigue mentale, la honte, la peur de se tromper encore et la peur du regard des proches ;
- rassure sans infantiliser ;
- explique que le digital peut devenir un chemin progressif, structuré et réaliste ;
- prépare naturellement la valeur de LGD sans vendre LGD brutalement.

STRUCTURE OBLIGATOIRE :
Garde une sortie multi-blocs claire avec ces sections logiques quand elles sont pertinentes :
HERO, DOULEUR / IDENTIFICATION, MECANISME, PREUVE / RASSURANCE, OBJECTIONS, AGITATION, CE_QUE_TU_RECOIS, CTA_FINAL.
Chaque bloc doit contenir un vrai contenu utile, pas une phrase vide.

STYLE DES BLOCS :
- HERO : accroche directe, bénéfice clair, tension émotionnelle maîtrisée.
- DOULEUR / IDENTIFICATION : vécu réel de la cible, pas de banalités.
- MECANISME : explique le chemin concret sans surpromesse.
- PREUVE / RASSURANCE : crédibilité, progression, sécurité, simplicité.
- OBJECTIONS : casse les objections sans agressivité.
- AGITATION : intensifie le coût de l'inaction sans manipulation excessive.
- CE_QUE_TU_RECOIS : valeur concrète du lead magnet.
- CTA_FINAL : invitation premium à recevoir gratuitement le guide.

INTERDITS :
- ne génère pas un seul pavé ;
- ne mets pas d'accolades JSON visibles ;
- ne mets pas de markdown avec ** ;
- ne répète pas les mêmes idées ;
- ne tutoie/vouvoie pas au hasard : garde le vouvoiement ;
- ne promets jamais des revenus garantis.

OBJECTIF TECHNIQUE : ${goal}
`.trim();
  }

  async function generateWithAI(goal: string, forcedBrief?: string) {
    if (!hydrated || ((missionScope || new URLSearchParams(window.location.search).get("strategic") === "1") && (!missionScope || !briefLoaded || !aiBrief.trim()))) {
      setStrategicNotice("Charge d’abord le brief de ta mission Alex avant de générer. Aucun token consommé.");
      return;
    }
    try {
      setAiLoading(true);
      setAiLastGoal(goal as typeof aiLastGoal);
      setAiResult("");

      const sales = aiBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE") || (briefLoaded && strategicBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE"));
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/lead-engine/ai/generate`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            goal,
            ...(missionScope ? { strategic_mission_id: missionScope.id } : {}),
            brief: buildPremiumAIBrief(sales && forcedBrief ? `${aiBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE") ? aiBrief : strategicBrief}\n\nTexte à réécrire :\n${forcedBrief}` : forcedBrief || aiBrief, goal),
            emotional_style:
              goal === "rewrite_landing"
                ? "réécriture courte, claire, landing, sans pavé, premium, sans texte générique"
                : sales ? "humain, premium, crédible, orienté achat" : "humain, émotionnel, premium, expert marketing digital, empathique, crédible, orienté capture email",
            business_context: sales ? "vente premium" : `lead generation premium | cta_url=${normalizeExportUrl(ctaUrl)}`,
          }),
        },
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = (data as any)?.detail;
        const isQuotaError =
          response.status === 402 ||
          String(detail || "")
            .toLowerCase()
            .includes("quota");

        if (isQuotaError) {
          handleQuotaExceeded(data);
          return;
        }

        if (response.status === 429) {
          window.alert(typeof detail === "string" ? detail : detail?.message || "Limite temporaire de requêtes IA. Réessaie plus tard.");
          return;
        }
        if (response.status === 409 && missionScope) {
          setStrategicNotice(typeof detail === "string" ? detail : "Mission stratégique non concordante.");
          return;
        }
        throw new Error(typeof detail === "string" ? detail : "Erreur IA");
      }

      const content = extractAIContent(data);
      setAiQuotaMessage("");
      if ((data as any)?.quota) syncQuotaFromPayload((data as any).quota);
      setGenerationContract({mode: String(data.strategic_mode || ""), text: content.trim()});
      setAiResult(content);
      recordLeadEngineRealAction(
        "lead_magnet_generated",
        goal === "rewrite_landing" ? "Lead magnet optimisé" : "Lead magnet généré avec IA",
        "Copilote Lead Engine : génération IA réalisée.",
        "lead_engine_ai"
      );
    } catch (error) {
      console.error("[LeadEngine AI]", error);
      window.alert("Génération IA impossible pour le moment.");
    } finally {
      setAiLoading(false);
    }
  }

  function rewritePremiumResult() {
    const source = aiResult.trim() || aiBrief.trim();
    if (!source) return;
    void generateWithAI("rewrite_landing", source);
  }

  function clearPremiumResult() {
    setAiResult("");
  }

  type DurableCanvas = {layers: LayerData[]; height: number; cta: string};
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [workspaceConflict, setWorkspaceConflict] = useState<{canvas: DurableCanvas; original: DurableCanvas; revision: number} | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState(false);
  function installDurableCanvas(canvas: DurableCanvas) {
    const next = normalizeLayersSnapshot(canvas.layers);
    if (!next.length) throw new Error("Canvas serveur vide");
    setLayers(next); setInitialLayers(next); setCanvasHeight(canvas.height); setCtaUrl(canvas.cta); setEditorKey(v => v + 1);
    persistLayers(next);
  }
  useEffect(() => {
    if (!hydrated || !workspacePrefix || !missionScope) return;
    const controller = new AbortController();
    setWorkspaceReady(false);
    void (async () => {
      try {
        const base = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
        const response = await fetch(base + "/coach/strategic-mission/layer-workspace?mission_id=" + encodeURIComponent(missionScope.id), {headers: getAuthHeaders(), credentials: "include", cache: "no-store", signal: controller.signal});
        const data = await response.json();
        if (controller.signal.aborted || getAuthHeaders().Authorization !== missionScope.authorization) return;
        if (!response.ok || !data.success || data.mission_id !== missionScope.id || data.project_scope !== missionScope.scope) throw new Error("Espace serveur indisponible");
        const w = data.workspace;
        if (!w) { serverRevision.current = 0; setWorkspaceReady(true); return; }
        if (!Number.isInteger(w.revision) || !w.canvas?.layers?.length || !w.original?.layers?.length) throw new Error("Sauvegarde serveur invalide");
        const local = localStorage.getItem(workspaceKey(STORAGE_KEY));
        const same = local && JSON.stringify(normalizeLayersSnapshot(JSON.parse(local))) === JSON.stringify(normalizeLayersSnapshot(w.canvas.layers));
        if (local && !same) {
          setWorkspaceConflict(w);
          setStrategicNotice("Une version locale différente existe. Choisis la version serveur avant de poursuivre.");
          return;
        }
        installDurableCanvas(w.canvas);
        setCorrectionBackup(w.original);
        serverRevision.current = w.revision;
        setWorkspaceReady(true);
        setStrategicNotice("Calques restaurés depuis LGD. Aucun token consommé.");
      } catch {
        if (!controller.signal.aborted) setStrategicNotice("Restauration serveur indisponible. Le travail local reste conservé.");
      }
    })();
    return () => controller.abort();
  }, [hydrated, workspacePrefix, missionScope]);
  async function restoreDurableOriginal() {
    if (!correctionBackup || !workspaceReady || restoreBusy || serverWorkspaceBusy.current) return;
    setRestoreBusy(true);
    try {
      await saveStrategicCanvas(correctionBackup);
      installDurableCanvas(correctionBackup);
      setCorrectionSource(""); setAiResult(""); setReturnedCorrection(null);
      setRestoreConfirm(false);
      setStrategicNotice("Calques originaux restaurés et sauvegardés. L’évaluation Alex reste distincte.");
    } catch (e) { setStrategicNotice(e instanceof Error ? e.message : "Restauration non confirmée"); }
    finally { setRestoreBusy(false); }
  }
  const appliedCorrectionRef = useRef("");
  const [correctionSuccess, setCorrectionSuccess] = useState(false);
  useEffect(() => {
    if (!hydrated || !workspacePrefix || !missionScope || !workspaceReady || !returnedCorrection || aiLoading || transferBusy) return;
    const item = returnedCorrection;
    if (appliedCorrectionRef.current === item.raw) return;
    appliedCorrectionRef.current = item.raw;
    const backupKey = "lgd:strategic-review:v1:" + missionScope.scope + ":" + missionScope.id + ":layers-backup";
    void (async () => {
    try {
      if (getAuthHeaders().Authorization !== missionScope.authorization || sessionStorage.getItem(item.key) !== item.raw) throw new Error("Contexte modifié");
      const norm = (v: string) => v.replace(/\s+/g, " ").trim();
      const originals = layers.filter(l => l.type === "text" && l.visible !== false).sort((a,b) => Number(a.y || 0)-Number(b.y || 0));
      if (!originals.length) throw new Error("Aucun calque original disponible");
      const paragraphs = item.text.trim().split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
      if (!paragraphs.length) throw new Error("Correction vide");
      const other = layers.filter(l => l.type !== "text" || l.visible === false);
      let y = Math.max(0, Number(originals[0].y || 0), ...other.map(l => Number(l.y || 0) + Number(l.height || 0)));
      const next = paragraphs.map((text, i) => {
        const base = originals[Math.min(i, originals.length - 1)];
        const height = Math.max(Number(base.height || 24), estimateLeadTextHeight(text, Number(base.width || 790), Number(base.style?.fontSize || 20), Number(base.style?.lineHeight || 1.28)));
        const layer = {...base, id: i < originals.length ? base.id : "alex-corrected-" + Date.now() + "-" + i, text, y, height, selected: false};
        y += height + 24;
        return layer;
      });
      const snapshot = normalizeLayersSnapshot([...other, ...next]);
      const visible = snapshot.filter(l => l.type === "text" && l.visible !== false).sort((a,b) => Number(a.y || 0)-Number(b.y || 0)).map(l => String(l.text || "")).join("\n\n");
      if (!snapshot.length || norm(visible) !== norm(item.text)) throw new Error("Intégrité du texte");
      const backup = {layers: JSON.parse(JSON.stringify(layers)) as LayerData[], height: canvasHeight, cta: ctaUrl};
      const height = Math.max(canvasHeight, y + 80);
      const old = localStorage.getItem(workspaceKey(STORAGE_KEY));
      const oldHeight = localStorage.getItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY));
      sessionStorage.setItem(backupKey, JSON.stringify(backup));
      await saveStrategicCanvas({layers: snapshot, height, cta: ctaUrl}, backup, item.text);
      if (getAuthHeaders().Authorization !== missionScope.authorization || sessionStorage.getItem(item.key) !== item.raw) throw new Error("Contexte modifié après sauvegarde");
      try {
        localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(snapshot));
        localStorage.setItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY), String(height));
        sessionStorage.removeItem(item.key);
      } catch (error) {
        if (old === null) localStorage.removeItem(workspaceKey(STORAGE_KEY)); else localStorage.setItem(workspaceKey(STORAGE_KEY), old);
        if (oldHeight === null) localStorage.removeItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY)); else localStorage.setItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY), oldHeight);
        throw error;
      }
      setCorrectionBackup(backup);
      setLayers(snapshot); setInitialLayers(snapshot); setCanvasHeight(height); setEditorKey(v => v + 1);
      setAiResult(item.text); setCorrectionSource(item.text); setAiBrief(strategicBrief || aiBrief); setBriefLoaded(true);
      setReturnedCorrection(null); setCorrectionSuccess(true);
      setStrategicNotice("Correction Alex appliquée aux calques. Aucun appel IA.");
    } catch (e) {
      setStrategicNotice("Application automatique non confirmée : " + (e instanceof Error ? e.message : "erreur de sauvegarde") + ". La correction reste disponible.");
    }
    })();
  }, [hydrated, workspacePrefix, missionScope, workspaceReady, returnedCorrection, aiLoading, transferBusy]);
  
  function injectStructuredLanding(confirmedCorrection = false) {
    const source = aiResult.trim();
    if (!source) return;
    if (missionScope && generationContract?.text === source && generationContract.mode === "continuation") {
      const prefix = layers.filter(l => l.type === "text" && l.visible !== false)
        .sort((a,b) => Number(a.y || 0)-Number(b.y || 0))
        .map(l => String(l.text || "").trim()).filter(Boolean).join("\n\n");
      if (prefix === source) { setStrategicNotice("La suite est déjà présente dans les calques."); return; }
      if (!prefix || !source.startsWith(prefix + "\n\n") || !workspaceReady || workspaceConflict) {
        setStrategicNotice("Le document visible ne correspond pas exactement à la référence. Aucun calque remplacé.");
        return;
      }
      const suffix = source.slice(prefix.length + 2);
      const base = layers.filter(l => l.type === "text" && l.visible !== false).sort((a,b) => Number(b.y || 0)-Number(a.y || 0))[0];
      const y = Math.max(...layers.map(l => Number(l.y || 0) + Number(l.height || 0)), 0) + 32;
      const height = estimateLeadTextHeight(suffix, Number(base.width || 790), Number(base.style?.fontSize || 20), Number(base.style?.lineHeight || 1.28));
      const next = [...layers, {...base, id: "alex-continuation-" + Date.now(), text: suffix, y, height, selected: false, zIndex: Math.max(0, ...layers.map(l => Number(l.zIndex || 0))) + 1}];
      const nextHeight = Math.max(canvasHeight, y + height + 80);
      try {
        localStorage.setItem(workspaceKey(STORAGE_KEY) + ":continuation-backup:" + Date.now(), JSON.stringify({layers,height:canvasHeight,cta:ctaUrl}));
        localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(next));
        localStorage.setItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY), String(nextHeight));
      } catch { setStrategicNotice("Sauvegarde impossible. Aucun calque remplacé."); return; }
      setLayers(next); setInitialLayers(next); setCanvasHeight(nextHeight); setEditorKey(v => v + 1); persistLayers(next);
      setStrategicNotice("Suite ajoutée. Les calques précédents sont conservés.");
      return;
    }
    if (missionScope && (!generationContract || generationContract.text !== source || generationContract.mode !== "creation")) {
      setStrategicNotice("Structuration stratégique non confirmée. Aucun calque remplacé.");
      return;
    }

    const isCorrection = !!correctionSource && source === correctionSource.trim();
    if (isCorrection) { setStrategicNotice("Correction Alex : utilise le retour sécurisé depuis Alex, sans restructuration manuelle."); return; }
    const sales = aiBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE") || (briefLoaded && strategicBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE"));
    const structured = buildStructuredLandingLayers(
      source,
      sales && ctaUrl === DEFAULT_CTA_URL ? "" : normalizeExportUrl(ctaUrl),
      sales,
    );
    if (!structured) return;
    if (isCorrection) {
      const visible = [...structured.layers].filter(l => l.type === "text" && l.visible !== false).sort((a,b) => Number(a.y || 0) - Number(b.y || 0)).map(l => String(l.text || "").trim()).filter(Boolean).join("\n\n");
      const normalize = (value: string) => value.replace(/\s+/g, " ").trim();
      if (normalize(visible) !== normalize(source)) {
        setCorrectionConfirm(false);
        setStrategicNotice("La structuration modifierait le texte évalué par Alex. Aucun calque remplacé : la correction reste disponible dans le résultat IA.");
        return;
      }
      const backup = {layers: JSON.parse(JSON.stringify(layers)) as LayerData[], height: canvasHeight, cta: ctaUrl};
      try {
        if (!missionScope) throw new Error();
        sessionStorage.setItem("lgd:strategic-review:v1:" + missionScope.scope + ":" + missionScope.id + ":layers-backup", JSON.stringify(backup));
      } catch { setCorrectionConfirm(false); setStrategicNotice("Sauvegarde impossible. Aucun calque remplacé."); return; }
      setCorrectionBackup(backup);
      setCorrectionConfirm(false);
    }

    setLayers(structured.layers);
    setInitialLayers(structured.layers);
    setCanvasHeight(structured.canvasHeight);
    setEditorKey((value) => value + 1);
    setLastSavedAt(new Date().toLocaleTimeString());
    persistLayers(structured.layers);

    try {
      window.localStorage.setItem(
        workspaceKey(STORAGE_KEY),
        JSON.stringify(structured.layers),
      );
      window.localStorage.setItem(
        workspaceKey(STORAGE_CANVAS_HEIGHT_KEY),
        String(structured.canvasHeight),
      );
      window.localStorage.setItem(workspaceKey(STORAGE_CTA_KEY), normalizeExportUrl(ctaUrl));
    } catch {
      // noop
    }
  }

  function injectSingleAiSection(section: LeadSection, index: number) {
    if (missionScope && (generationContract?.mode !== "creation" || generationContract.text !== aiResult.trim())) { setStrategicNotice("Injection individuelle bloquée pour protéger les acquis stratégiques."); return; }
    const cleanTitle = section.title.trim() || `BLOC ${index + 1}`;
    const cleanBody = cleanLeadBody(section.body);
    if (!cleanBody) return;

    const normalizedSectionTitle =
      normalizeLeadHeading(cleanTitle) || cleanTitle.toUpperCase();
    const isHeroSection =
      normalizedSectionTitle === "HERO" && aiLastGoal === "landing_complete";
    const isCtaSection = normalizedSectionTitle === "CTA FINAL";
    const isBenefitsInjection =
      aiLastGoal === "benefits" || normalizedSectionTitle === "BENEFICES";

    const canvasBody = isBenefitsInjection
      ? formatLeadBenefitsForCanvas(cleanBody)
      : cleanBody;

    const bodyFontSize = isHeroSection
      ? 42
      : isBenefitsInjection
        ? 18
        : isCtaSection
          ? 24
          : 21;
    const bodyFontWeight = isHeroSection
      ? 900
      : isBenefitsInjection
        ? 600
        : isCtaSection
          ? 800
          : 500;
    const bodyLineHeight = isHeroSection
      ? 1.05
      : isBenefitsInjection
        ? 1.48
        : isCtaSection
          ? 1.22
          : 1.36;
    const titleHeight = isBenefitsInjection ? 42 : 0;
    const bodyWidth = isHeroSection ? 760 : isBenefitsInjection ? 780 : 820;
    const paragraphCount = Math.max(
      1,
      canvasBody.split(/\n\s*\n/).filter((part) => part.trim()).length,
    );
    const bodyHeight =
      estimateLeadTextHeight(canvasBody, bodyWidth, bodyFontSize, bodyLineHeight) +
      (isBenefitsInjection ? paragraphCount * 18 : 0);
    const gapAfterTitle = isBenefitsInjection ? 18 : 0;
    const gapAfterBlock = isHeroSection
      ? 110
      : isBenefitsInjection
        ? 96
        : isCtaSection
          ? 104
          : 88;
    const insertionHeight = Math.max(
      isHeroSection ? 380 : isBenefitsInjection ? 260 : 240,
      titleHeight + gapAfterTitle + bodyHeight + gapAfterBlock,
    );

    const normalizedSnapshot = normalizeLayersSnapshot(layersRef.current);
    const aiBlocks = normalizedSnapshot.filter((layer: any) =>
      String(layer?.id || "").startsWith("lead-ai-block-"),
    );
    const aiBottom = aiBlocks.reduce((max, layer: any) => {
      const y = typeof layer?.y === "number" ? layer.y : 0;
      const height = typeof layer?.height === "number" ? layer.height : 0;
      return Math.max(max, y + height);
    }, 0);

    const insertionY = aiBottom > 0 ? aiBottom + 96 : 80;
    const stamp = Date.now();
    const shiftedLayers = normalizedSnapshot.map((layer: any) => {
      const y = typeof layer?.y === "number" ? layer.y : 0;
      const isAiBlock = String(layer?.id || "").startsWith("lead-ai-block-");
      const mustShift = aiBottom > 0 ? !isAiBlock && y >= insertionY : true;
      return {
        ...layer,
        y:
          mustShift && typeof layer?.y === "number"
            ? layer.y + insertionHeight
            : layer?.y,
      };
    }) as LayerData[];

    const newSectionLayers: LayerData[] = [
      {
        id: `lead-ai-block-title-${stamp}-${index}`,
        type: "text",
        x: 84,
        y: insertionY,
        width: isBenefitsInjection ? 780 : 0,
        height: titleHeight,
        visible: isBenefitsInjection,
        selected: false,
        zIndex: 2000 + index * 2,
        text: isBenefitsInjection ? "Bénéfices clés" : "",
        style: {
          fontSize: isBenefitsInjection ? 24 : 0,
          fontFamily: "Inter",
          color: "#ffb800",
          fontWeight: 900,
          lineHeight: 1.16,
        },
      } as LayerData,
      {
        id: `lead-ai-block-body-${stamp}-${index}`,
        type: "text",
        x: 84,
        y: insertionY + titleHeight + gapAfterTitle,
        width: bodyWidth,
        height: bodyHeight,
        visible: true,
        selected: false,
        zIndex: 2001 + index * 2,
        text: canvasBody,
        style: {
          fontSize: bodyFontSize,
          fontFamily: "Inter",
          color: isCtaSection ? "#ffb800" : "#ffffff",
          fontWeight: bodyFontWeight,
          lineHeight: bodyLineHeight,
        },
      } as LayerData,
    ];

    const nextLayers = [...shiftedLayers, ...newSectionLayers].sort(
      (a: any, b: any) => {
        const zA = typeof a?.zIndex === "number" ? a.zIndex : 0;
        const zB = typeof b?.zIndex === "number" ? b.zIndex : 0;
        return zA - zB;
      },
    ) as LayerData[];

    const nextHeight = Math.max(
      canvasHeightRef.current + insertionHeight,
      insertionY + insertionHeight + 360,
    );

    layersRef.current = nextLayers;
    canvasHeightRef.current = nextHeight;
    setLayers(nextLayers);
    setInitialLayers(nextLayers);
    setCanvasHeight(nextHeight);
    setEditorKey((value) => value + 1);
    setLastSavedAt(new Date().toLocaleTimeString());
    persistLayers(nextLayers);

    try {
      window.localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(nextLayers));
      window.localStorage.setItem(
        workspaceKey(STORAGE_CANVAS_HEIGHT_KEY),
        String(nextHeight),
      );
    } catch {
      // noop
    }
  }

  const htmlExport = useMemo(() => {
    return buildLeadHtmlExport({
      layers,
      ctaUrl: normalizeExportUrl(ctaUrl),
    });
  }, [layers, ctaUrl]);

  async function copyHtml() {
    try {
      await navigator.clipboard.writeText(htmlExport);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // noop
    }
  }

  function persistLayers(nextLayers: LayerData[]) {
    const snapshot = normalizeLayersSnapshot(nextLayers);
    if (snapshot.length === 0) return;

    try {
      window.localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(snapshot));
    } catch {
      // noop
    }
  }

  function handleLayersChange(nextLayers: LayerData[]) {
    const snapshot = sanitizeLeadEditorLayers(nextLayers);
    if (snapshot.length === 0) return;

    setLayers(snapshot);
    setInitialLayers(snapshot);
    setLastSavedAt(new Date().toLocaleTimeString());
    persistLayers(snapshot);
  }

  function resetPreset() {
    const preset = buildLeadPreset();
    setInitialLayers(preset);
    setLayers(preset);
    setCanvasHeight(1800);
    setEditorKey((value) => value + 1);
    setLastSavedAt(new Date().toLocaleTimeString());

    try {
      window.localStorage.setItem(workspaceKey(STORAGE_KEY), JSON.stringify(preset));
      window.localStorage.setItem(workspaceKey(STORAGE_CANVAS_HEIGHT_KEY), "1800");
      window.localStorage.setItem(workspaceKey(STORAGE_CTA_KEY), DEFAULT_CTA_URL);
    } catch {
      // noop
    }

    setCtaUrl(DEFAULT_CTA_URL);
  }

  function handleCanvasHeightChange(nextHeight: number) {
    const safeHeight = Math.max(1200, Math.min(5000, Math.round(nextHeight)));
    setCanvasHeight(safeHeight);
    setLastSavedAt(new Date().toLocaleTimeString());

    try {
      window.localStorage.setItem(
        workspaceKey(STORAGE_CANVAS_HEIGHT_KEY),
        String(safeHeight),
      );
    } catch {
      // noop
    }
  }

  function saveArchive() {
    const snapshot = normalizeLayersSnapshot(layers);
    if (snapshot.length === 0) return;

    const name =
      archiveName.trim() ||
      `Archive ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`;

    const next: SavedArchive = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      name,
      createdAt: new Date().toISOString(),
      layers: snapshot,
      ctaUrl: normalizeExportUrl(ctaUrl),
      canvasHeight,
    };

    setArchives((prev) => [next, ...prev].slice(0, 30));
    recordLeadEngineRealAction(
      "lead_magnet_archived",
      next.name,
      "Lead magnet sauvegardé dans les archives locales Lead Engine.",
      "lead_engine_archive"
    );
    setArchiveName("");
  }

  function loadArchive(archiveId: string) {
    const found = archives.find((item) => item.id === archiveId);
    if (!found) return;

    const snapshot = normalizeLayersSnapshot(found.layers);
    if (snapshot.length === 0) return;

    setInitialLayers(snapshot);
    setLayers(snapshot);
    setCtaUrl(normalizeExportUrl(found.ctaUrl || DEFAULT_CTA_URL));
    setCanvasHeight(found.canvasHeight);
    setEditorKey((value) => value + 1);
    setLastSavedAt(new Date().toLocaleTimeString());

    persistLayers(snapshot);

    try {
      window.localStorage.setItem(
        workspaceKey(STORAGE_CANVAS_HEIGHT_KEY),
        String(found.canvasHeight),
      );
      window.localStorage.setItem(
        workspaceKey(STORAGE_CTA_KEY),
        normalizeExportUrl(found.ctaUrl || DEFAULT_CTA_URL),
      );
    } catch {
      // noop
    }
  }

  function deleteArchive(archiveId: string) {
    setArchives((prev) => prev.filter((item) => item.id !== archiveId));
  }

  async function exportRaster(type: "png" | "jpeg") {
    const visibleLayers = normalizeLayersSnapshot(layers).filter(
      (layer: any) =>
        layer &&
        layer.visible !== false &&
        String(layer.id) !== "lead-canvas-height-marker",
    );

    if (visibleLayers.length === 0) {
      window.alert("Export impossible : aucun layer visible.");
      return;
    }

    try {
      setExporting(type);

      const canvas = document.createElement("canvas");
      canvas.width = EXPORT_CANVAS_WIDTH;
      canvas.height = Math.max(1200, Math.round(canvasHeight || 1800));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D indisponible.");

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.decoding = "async";
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error("Chargement image impossible."));
          img.src = src;
        });

      const drawCover = (
        img: HTMLImageElement,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
      ) => {
        const scale = Math.max(dw / img.width, dh / img.height);
        const sw = dw / scale;
        const sh = dh / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      };

      const drawContain = (
        img: HTMLImageElement,
        dx: number,
        dy: number,
        dw: number,
        dh: number,
      ) => {
        const scale = Math.min(dw / img.width, dh / img.height);
        const rw = img.width * scale;
        const rh = img.height * scale;
        const ox = dx + (dw - rw) / 2;
        const oy = dy + (dh - rh) / 2;
        ctx.drawImage(img, ox, oy, rw, rh);
      };

      const drawRoundedRect = (
        x: number,
        y: number,
        width: number,
        height: number,
        radius: number,
        fill: string,
      ) => {
        const r = Math.min(radius, width / 2, height / 2);
        ctx.save();
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + width - r, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r);
        ctx.lineTo(x + width, y + height - r);
        ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
        ctx.lineTo(x + r, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      const drawTextLayer = (layer: any) => {
        const style = getLayerStyle(layer);
        const fontSize = Math.max(8, toNumber(style.fontSize, 32));
        const fontWeight = String(style.fontWeight ?? 400);
        const fontFamily = String(
          style.fontFamily || "Inter, Arial, sans-serif",
        );
        const lineHeight = Math.max(0.8, toNumber(style.lineHeight, 1.2));
        const textAlign = ["left", "center", "right", "justify"].includes(
          String(style.textAlign),
        )
          ? String(style.textAlign)
          : "left";
        const color = getTextColor(style);
        const backgroundColor = style.backgroundColor
          ? String(style.backgroundColor)
          : "";
        const x = Math.round(toNumber(layer.x, 0));
        const y = Math.round(toNumber(layer.y, 0));
        const width = Math.max(20, Math.round(toNumber(layer.width, 320)));
        const minHeight = Math.max(20, Math.round(toNumber(layer.height, 60)));
        const paddingX = backgroundColor ? 22 : 0;
        const paddingY = backgroundColor ? 16 : 0;
        const innerWidth = Math.max(20, width - paddingX * 2);
        const rawText = String(layer.text || "");

        ctx.save();
        ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
        ctx.textBaseline = "top";

        const lines: string[] = [];
        for (const paragraph of rawText.split("\n")) {
          const words = String(paragraph || "")
            .split(/\s+/)
            .filter(Boolean);
          if (!words.length) {
            lines.push("");
            continue;
          }

          let current = "";
          for (const word of words) {
            const test = current ? `${current} ${word}` : word;
            if (ctx.measureText(test).width <= innerWidth || !current) {
              current = test;
            } else {
              lines.push(current);
              current = word;
            }
          }

          if (current) lines.push(current);
        }

        const boxHeight = Math.max(
          minHeight,
          Math.ceil(lines.length * fontSize * lineHeight + paddingY * 2),
        );
        if (backgroundColor) {
          drawRoundedRect(x, y, width, boxHeight, 18, backgroundColor);
        }

        ctx.fillStyle = color;
        ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
        ctx.textAlign = textAlign as CanvasTextAlign;

        let textX = x + paddingX;
        if (textAlign === "center") textX = x + width / 2;
        if (textAlign === "right") textX = x + width - paddingX;

        let cursorY = y + paddingY;
        for (const line of lines) {
          ctx.fillText(line, textX, cursorY);
          cursorY += fontSize * lineHeight;
        }

        ctx.restore();
      };

      if (type === "jpeg") {
        ctx.fillStyle = "#0a0a0a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const backgroundLayer =
        visibleLayers.find(
          (layer: any) => String(layer.id) === "background-post",
        ) ?? null;
      const bgStyle = getLayerStyle(backgroundLayer);
      const bgColor = String(bgStyle.color || "#111111");
      const bgGradient = parseLinearGradient(bgColor);

      if (bgGradient) {
        const angle = ((bgGradient.angle - 90) * Math.PI) / 180;
        const x0 = canvas.width / 2 - (Math.cos(angle) * canvas.width) / 2;
        const y0 = canvas.height / 2 - (Math.sin(angle) * canvas.height) / 2;
        const x1 = canvas.width / 2 + (Math.cos(angle) * canvas.width) / 2;
        const y1 = canvas.height / 2 + (Math.sin(angle) * canvas.height) / 2;
        const grd = ctx.createLinearGradient(x0, y0, x1, y1);
        grd.addColorStop(0, bgGradient.color1);
        grd.addColorStop(1, bgGradient.color2);
        ctx.fillStyle = grd;
      } else {
        ctx.fillStyle = bgColor;
      }
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (
        backgroundLayer &&
        backgroundLayer.type === "image" &&
        typeof backgroundLayer.src === "string" &&
        backgroundLayer.src
      ) {
        const bgImg = await loadImage(backgroundLayer.src);
        drawCover(bgImg, 0, 0, canvas.width, canvas.height);
      }

      const overlay = (bgStyle as any).overlay;
      if (overlay) {
        ctx.save();
        ctx.globalAlpha = clamp(Number(overlay.opacity ?? 0.35), 0, 1);
        const overlayValue = String(
          overlay.value || overlay.color1 || "#000000",
        );
        const overlayGradient = parseLinearGradient(overlayValue);
        if (overlayGradient) {
          const angle = ((overlayGradient.angle - 90) * Math.PI) / 180;
          const x0 = canvas.width / 2 - (Math.cos(angle) * canvas.width) / 2;
          const y0 = canvas.height / 2 - (Math.sin(angle) * canvas.height) / 2;
          const x1 = canvas.width / 2 + (Math.cos(angle) * canvas.width) / 2;
          const y1 = canvas.height / 2 + (Math.sin(angle) * canvas.height) / 2;
          const grd = ctx.createLinearGradient(x0, y0, x1, y1);
          grd.addColorStop(0, overlayGradient.color1);
          grd.addColorStop(1, overlayGradient.color2);
          ctx.fillStyle = grd;
        } else {
          ctx.fillStyle = overlayValue;
        }
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }

      const contentLayers = [...visibleLayers]
        .filter((layer: any) => String(layer.id) !== "background-post")
        .sort(
          (a: any, b: any) => Number(a?.zIndex ?? 0) - Number(b?.zIndex ?? 0),
        );

      for (const layer of contentLayers as any[]) {
        if (
          layer.type === "image" &&
          typeof layer.src === "string" &&
          layer.src
        ) {
          const img = await loadImage(layer.src);
          drawContain(
            img,
            Math.round(toNumber(layer.x, 0)),
            Math.round(toNumber(layer.y, 0)),
            Math.max(20, Math.round(toNumber(layer.width, 300))),
            Math.max(20, Math.round(toNumber(layer.height, 300))),
          );
          continue;
        }

        if (layer.type === "text") {
          drawTextLayer(layer);
        }
      }

      const dataUrl = canvas.toDataURL(
        type === "png" ? "image/png" : "image/jpeg",
        0.95,
      );
      const filename = `lgd-lead-engine-${new Date()
        .toISOString()
        .slice(0, 19)
        .replace(/[:T]/g, "-")}.${type === "png" ? "png" : "jpg"}`;
      downloadDataUrl(dataUrl, filename);
    } catch (error) {
      console.error("[LeadEngine exportRaster]", error);
      window.alert(
        type === "png"
          ? "Export PNG impossible pour le moment."
          : "Export JPEG impossible pour le moment.",
      );
    } finally {
      setExporting("");
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <div className="mx-auto max-w-[1800px] px-0 pb-10 pt-[96px] min-[768px]:px-6 min-[768px]:pt-[110px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 px-3 min-[768px]:px-0">
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-yellow-600/25 bg-[#0b0b0b] px-4 py-2 text-sm font-semibold text-yellow-200"
              >
                <FaArrowLeft />
                Retour Dashboard
              </Link>
              {missionScope && <Link href="/dashboard/coach-ia/v2" className="inline-flex items-center gap-2 rounded-xl border border-yellow-600/25 px-4 py-2 text-sm font-semibold text-yellow-200"><FaArrowLeft /> Retour à Coach Alex</Link>}

              <div className="inline-flex items-center gap-2 rounded-full border border-yellow-600/25 bg-[#0b0b0b] px-4 py-1 text-[12px] text-white/75">
                <FaMagic className="text-yellow-300" />
                Lead Builder V4.7.3 — IA Premium First
              </div>
            </div>

            <h1 className="text-3xl font-extrabold text-[#ffb800] sm:text-4xl">
              Lead Engine branché sur la vraie structure éditeur
            </h1>
            <p className="mt-2 max-w-3xl text-white/65">
              Export HTML SIO, export PNG / JPEG, archives locales et copilote
              IA mémoire branché sur le backend.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={copyHtml}
              className="inline-flex items-center gap-2 rounded-2xl border border-yellow-600/25 bg-[#0b0b0b] px-5 py-3 font-semibold text-white/85"
            >
              <FaCopy className="text-yellow-300" />
              {copied ? "HTML copié" : "Exporter HTML SIO"}
            </button>

            <button
              type="button"
              onClick={() => exportRaster("png")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 rounded-2xl border border-yellow-600/25 bg-[#0b0b0b] px-5 py-3 font-semibold text-white/85 disabled:opacity-50"
            >
              <FaImage className="text-yellow-300" />
              {exporting === "png" ? "Export PNG..." : "Exporter PNG"}
            </button>

            <button
              type="button"
              onClick={() => exportRaster("jpeg")}
              disabled={!!exporting}
              className="inline-flex items-center gap-2 rounded-2xl border border-yellow-600/25 bg-[#0b0b0b] px-5 py-3 font-semibold text-white/85 disabled:opacity-50"
            >
              <FaDownload className="text-yellow-300" />
              {exporting === "jpeg" ? "Export JPEG..." : "Exporter JPEG"}
            </button>

            <button
              type="button"
              onClick={resetPreset}
              className="inline-flex items-center gap-2 rounded-2xl border border-yellow-600/25 bg-[#0b0b0b] px-5 py-3 font-semibold text-white/85"
            >
              <FaRedo className="text-yellow-300" />
              Réinitialiser le preset
            </button>
          </div>
        </div>

        {cmoLoading && (
          <div className="mb-6 rounded-[28px] border border-yellow-500/25 bg-gradient-to-r from-yellow-500/10 via-[#0b0b0b] to-yellow-500/10 p-5 text-center shadow-[0_0_35px_rgba(255,184,0,0.08)]">
            <div className="inline-flex items-center justify-center gap-3 rounded-full border border-yellow-500/25 bg-black/25 px-5 py-3 text-sm font-semibold text-yellow-200">
              <FaMagic className="animate-pulse text-yellow-300" />
              Le CMO IA construit ta landing et prépare ton funnel de
              conversion…
            </div>
          </div>
        )}

        <div className="mb-10 rounded-[28px] border border-yellow-500/30 bg-[#0b0b0b] p-5 shadow-[0_0_38px_rgba(255,184,0,0.08)]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-yellow-300">
                IA Lead Engine Premium
              </div>
              <div className="mt-1 text-sm text-white/55">
                Bloc prioritaire placé en haut de page : génère, vérifie, puis
                injecte la landing structurée en haut de l’éditeur.
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-yellow-600/20 bg-black/30 px-3 py-2 text-xs text-white/75">
                {aiQuotaStatusLabel}
              </div>

              <button
                type="button"
                onClick={() => setPremiumOpen((value) => !value)}
                className="rounded-2xl border border-yellow-600/20 bg-yellow-500/10 px-4 py-2 text-sm font-semibold text-yellow-200"
              >
                {premiumOpen ? "Réduire" : "Déplier"}
              </button>
            </div>
          </div>

          {premiumOpen && (
            <div className="mt-4 grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
              <div className="rounded-2xl border border-yellow-600/20 bg-[#111] p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={aiGoal}
                    onChange={(e) => setAiGoal(e.target.value as typeof aiGoal)}
                    className="rounded-xl border border-yellow-600/20 bg-black/30 px-3 py-2 text-sm text-white outline-none"
                  >
                    <option value="landing_complete">Landing complète</option>
                    <option value="hooks">Hooks</option>
                    <option value="cta">CTA</option>
                    <option value="benefits">Bénéfices</option>
                    <option value="variants">Variantes A/B</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setPromptLibraryOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-2 text-sm font-semibold text-yellow-200 hover:bg-yellow-500/15"
                  >
                    <FaMagic />
                    Bibliothèque de prompts marketing
                  </button>
                </div>

                {strategicNotice && <div role="status" className="mt-4 rounded-xl border border-yellow-500/30 p-3 text-sm text-yellow-100">
                  {strategicNotice}
                  {strategicBrief && !briefLoaded && <button type="button" className="ml-3 rounded-lg bg-yellow-400 px-3 py-2 font-bold text-black" onClick={() => {
                    if (aiBrief.trim() && !window.confirm("Remplacer uniquement le brief IA actuel ? Les calques sont conservés.")) return;
                    setAiBrief(strategicBrief);
                    setBriefLoaded(true);
                    if (strategicBrief.startsWith("LGD_BRIEF_METIER_V1:VENTE")) {
                      setCtaUrl("");
                      setAiResult("");
                    }
                    setStrategicNotice("Brief Alex chargé. Lance la génération lorsque tu es prêt.");
                    // Keep the canonical mission brief for scoped session restoration.
                  }}>Charger le brief Alex</button>}
                </div>}
                {returnedCorrection && <div className="mt-4 space-y-3 rounded-xl border border-yellow-400/40 p-3">
                  <p className="font-bold text-yellow-300">Version corrigée par Alex — aucun nouvel appel IA</p>
                  <div className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-white">{returnedCorrection.text}</div>
                  <button type="button" disabled={!hydrated || aiLoading || transferBusy} onClick={() => {
                    if (!missionScope || getAuthHeaders().Authorization !== missionScope.authorization) return;
                    try {
                      if (sessionStorage.getItem(returnedCorrection.key) !== returnedCorrection.raw) throw new Error("La correction a changé.");
                      setAiResult(returnedCorrection.text);
                      setCorrectionSource(returnedCorrection.text);
                      setAiBrief(strategicBrief || aiBrief);
                      setBriefLoaded(true);
                      setStrategicNotice("Correction chargée dans le résultat IA. Tes calques sont conservés. Vérifie le texte avant de restructurer.");
                      setReturnedCorrection(null);
                    } catch { setStrategicNotice("Import impossible. Ton document est conservé."); }
                  }} className="rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50">Charger la correction sans modifier les calques</button>
                </div>}
                <textarea
                  ref={briefRef}
                  value={aiBrief}
                  onChange={(e) => setAiBrief(e.target.value)}
                  placeholder="Décris précisément l'offre, la cible, la transformation promise, les douleurs, le niveau d'émotion souhaité, le ton et le résultat attendu..."
                  className="mt-4 min-h-[180px] w-full rounded-2xl border border-yellow-600/20 bg-black/30 p-4 text-white outline-none placeholder:text-white/30"
                />

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => generateWithAI(aiGoal)}
                    disabled={aiLoading}
                    className="rounded-2xl bg-[#ffb800] px-5 py-3 font-bold text-black disabled:opacity-60"
                  >
                    {aiLoading ? <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-black border-t-transparent" /> Génération...</span> : "Générer avec IA"}
                  </button>

                  <button
                    type="button"
                    onClick={rewritePremiumResult}
                    disabled={
                      aiLoading || (!aiResult.trim() && !aiBrief.trim())
                    }
                    className="rounded-2xl border border-yellow-600/20 bg-yellow-500/10 px-5 py-3 font-semibold text-yellow-200 disabled:opacity-50"
                  >
                    Réécrire court
                  </button>

                  <button
                    type="button"
                    onClick={clearPremiumResult}
                    disabled={aiLoading || !aiResult.trim()}
                    className="rounded-2xl border border-yellow-600/20 bg-black/30 px-5 py-3 font-semibold text-white/80 disabled:opacity-50"
                  >
                    Effacer le résultat
                  </button>

                  <button
                    type="button"
                    onClick={() => injectStructuredLanding()}
                    disabled={aiLoading || !aiResult.trim()}
                    className="rounded-2xl border border-yellow-500/40 bg-[#ffb800] px-5 py-3 font-bold text-black disabled:opacity-50"
                  >
                    Structurer en blocs
                  </button>

                  {missionScope && <button type="button" disabled={aiLoading || transferBusy || !hydrated || !layers.some(l => l.type === "text" && l.visible !== false && String(l.text || "").trim())} onClick={transferToAlex} className="rounded-2xl bg-yellow-400 px-5 py-3 font-bold text-black disabled:opacity-50">{transferBusy ? "Vérification de la mission…" : "Transférer mon travail à Alex →"}</button>}
                  <div className="text-xs text-white/45">
                    {!canUseAI
                      ? aiQuotaMessage ||
                        "Quota IA atteint côté backend • la génération sera refusée proprement"
                      : aiQuotaUnavailable
                        ? "Statut quota indisponible • l’IA reste autorisée, le backend vérifiera le quota"
                        : "Mémoire automatique active • Backend OpenAI branché • IA-quotas reliés"}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-yellow-600/20 bg-[#111] p-4">
                <div className="text-sm font-semibold text-yellow-300">
                  Résultat IA
                </div>
                <div className="mt-1 text-sm text-white/55">
                  Sortie humanisée, contextualisée et prête à être réinjectée
                  dans le Lead Engine.
                </div>

                {aiLoading ? (
                  <div className="mt-4 min-h-[260px] w-full rounded-2xl border border-yellow-600/20 bg-black/30 p-4 flex flex-col items-center justify-center text-white/70">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-yellow-500 border-t-transparent" />
                    <div className="mt-4 text-sm font-medium text-yellow-200">
                      Analyse en cours...
                    </div>
                    <div className="mt-2 text-xs text-white/40">
                      LGD prépare une réponse premium.
                    </div>
                  </div>
                ) : aiResultSections.length > 0 ? (
                  <div className="mt-4 max-h-[520px] space-y-3 overflow-y-auto pr-1">
                    {aiResultSections.map((section, index) => (
                      <div
                        key={`${section.title}-${index}`}
                        className="rounded-2xl border border-yellow-600/20 bg-black/30 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-bold uppercase tracking-[0.18em] text-yellow-300">
                              Bloc {index + 1}
                            </div>
                            <div className="mt-1 text-sm font-semibold text-white">
                              {section.title}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              injectSingleAiSection(section, index)
                            }
                            className="shrink-0 rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs font-semibold text-yellow-200 hover:bg-yellow-500/15"
                          >
                            Injecter ce bloc
                          </button>
                        </div>

                        <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-yellow-600/10 bg-[#050505] p-3 text-sm leading-relaxed text-white/85">
                          {section.body}
                        </pre>
                      </div>
                    ))}
                  </div>
                ) : (
                  <textarea
                    readOnly
                    value={aiResult}
                    placeholder="Les résultats IA apparaîtront ici. Ils seront nourris par le brief, le contexte métier et la mémoire utilisateur."
                    className="mt-4 min-h-[260px] w-full rounded-2xl border border-yellow-600/20 bg-black/30 p-4 text-white/90 outline-none placeholder:text-white/25"
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {promptLibraryOpen && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 px-4 py-6 backdrop-blur-sm">
            <div className="max-h-[88vh] w-full max-w-6xl overflow-hidden rounded-[30px] border border-yellow-500/30 bg-[#080808] shadow-[0_0_55px_rgba(255,184,0,0.16)]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-yellow-600/15 px-6 py-5">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.22em] text-yellow-300">
                    Bibliothèque LGD
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-white">
                    Prompts marketing digital optimisés
                  </div>
                  <div className="mt-2 max-w-3xl text-sm leading-relaxed text-white/55">
                    Choisis une situation : LGD préremplit le brief Premium et
                    ajoute automatiquement le persona marketing connu si un
                    profil existe déjà dans la mémoire locale.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPromptLibraryOpen(false)}
                  className="rounded-2xl border border-yellow-600/20 bg-black/40 px-4 py-2 text-sm font-semibold text-white/75 hover:text-white"
                >
                  Fermer
                </button>
              </div>

              <div className="border-b border-yellow-600/10 px-6 py-4">
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {["Tous", ...PROMPT_LIBRARY_CATEGORIES].map((category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setPromptLibraryCategory(category)}
                      className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${
                        promptLibraryCategory === category
                          ? "border-yellow-400 bg-yellow-400 text-black"
                          : "border-yellow-600/20 bg-black/30 text-white/70 hover:text-yellow-200"
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-[58vh] overflow-y-auto px-6 py-5">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visiblePromptLibrary.map((item) => (
                    <div
                      key={item.id}
                      className="flex min-h-[230px] flex-col justify-between rounded-2xl border border-yellow-600/15 bg-[#111] p-4"
                    >
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-yellow-300">
                          {item.category}
                        </div>
                        <div className="mt-2 text-lg font-extrabold text-white">
                          {item.title}
                        </div>
                        <div className="mt-2 text-sm leading-relaxed text-white/55">
                          {item.description}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => applyPromptLibraryItem(item)}
                        className="mt-4 rounded-2xl bg-[#ffb800] px-4 py-3 text-sm font-extrabold text-black hover:bg-yellow-300"
                      >
                        Utiliser ce prompt
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="mb-8 rounded-[28px] border border-yellow-600/20 bg-[#0b0b0b] p-5">
          <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
            <div>
              <div className="mb-2 text-sm font-semibold text-yellow-300">
                Archive de landing
              </div>
              <div className="text-sm text-white/55">
                Sauvegarde des versions prêtes à rouvrir, dupliquer ou exporter
                plus tard.
              </div>

              <div className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  placeholder="Nom de l’archive"
                  className="flex-1 rounded-2xl border border-yellow-600/20 bg-[#111] px-4 py-4 text-sm text-white/85 outline-none placeholder:text-white/30"
                />
                <button
                  type="button"
                  onClick={saveArchive}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#ffb800] px-5 py-3 font-semibold text-black"
                >
                  <FaSave />
                  Archiver
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-yellow-600/20 bg-[#111] p-4">
              <div className="text-sm font-semibold text-yellow-300">
                Archives récentes
              </div>

              <div className="mt-3 max-h-[180px] space-y-2 overflow-y-auto pr-1">
                {archives.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-yellow-600/20 bg-black/20 px-4 py-4 text-sm text-white/45">
                    Aucune archive pour le moment.
                  </div>
                ) : (
                  archives.map((archive) => (
                    <div
                      key={archive.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-yellow-600/15 bg-black/20 px-3 py-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white/85">
                          {archive.name}
                        </div>
                        <div className="text-[12px] text-white/45">
                          {new Date(archive.createdAt).toLocaleString()}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => loadArchive(archive.id)}
                          className="rounded-lg border border-yellow-600/20 bg-yellow-500/10 px-3 py-2 text-xs font-semibold text-yellow-200"
                        >
                          Charger
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteArchive(archive.id)}
                          className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300"
                        >
                          <FaTrash />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div
          ref={rootRef}
          className="bg-transparent p-0 min-[768px]:rounded-[28px] min-[768px]:border min-[768px]:border-yellow-600/20 min-[768px]:bg-[#0b0b0b] min-[768px]:p-5"
        >
          {hydrated ? (
            <LeadEditorLayout
              key={editorKey}
              initialLayers={initialLayers}
              initialLayersKey={`lead-engine-${editorKey}`}
              canvasHeight={canvasHeight}
              onCanvasHeightChange={handleCanvasHeightChange}
              ctaUrl={ctaUrl}
              onCtaUrlChange={handleCtaUrlChange}
              onChange={handleLayersChange}
              aiQuotaRemaining={aiQuota.remaining}
              aiQuotaLimit={aiQuota.tokens_limit}
              aiQuotaPlan={aiQuota.plan}
              aiQuotaLoading={aiQuotaLoading}
              onAiQuotaSync={syncQuotaFromPayload}
            />
          ) : (
            <div className="flex min-h-[680px] items-center justify-center rounded-[20px] border border-yellow-600/15 bg-[#090909] text-sm text-white/45">
              Chargement du lead builder...
            </div>
          )}
        </div>

        {correctionSuccess && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-label="Correction appliquée" className="w-full max-w-lg rounded-3xl border border-yellow-500/30 bg-[#080808] p-6"><h2 className="text-xl font-bold text-yellow-300">Correction appliquée avec succès</h2><p className="mt-3 text-white/80">Le texte corrigé par Alex a été intégré aux calques. La version précédente est sauvegardée. Aucun appel IA supplémentaire : 0 token.</p><button autoFocus type="button" onClick={() => setCorrectionSuccess(false)} className="mt-5 w-full rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">Découvrir ma page corrigée</button></section></div>}
        {workspaceConflict && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-3xl border border-yellow-500/30 bg-[#080808] p-6"><h2 className="text-xl font-bold text-yellow-300">Deux versions de ton travail</h2><p className="mt-3">La version locale diffère de la sauvegarde LGD. Elle sera conservée séparément avant restauration.</p><button type="button" className="mt-4 rounded-xl bg-yellow-400 p-3 font-bold text-black" onClick={() => {try {localStorage.setItem(workspaceKey(STORAGE_KEY)+":conflict:"+Date.now(), JSON.stringify({layers,height:canvasHeight,cta:ctaUrl})); installDurableCanvas(workspaceConflict.canvas); setCorrectionBackup(workspaceConflict.original); serverRevision.current=workspaceConflict.revision; setWorkspaceConflict(null); setWorkspaceReady(true);} catch {setStrategicNotice("Sauvegarde locale impossible. Aucun remplacement.");}}}>Restaurer la version LGD</button><button type="button" className="ml-3 p-3" onClick={()=>setWorkspaceConflict(null)}>Conserver localement</button></section></div>}
        {correctionBackup && workspaceReady && <button type="button" className="mt-3 rounded-xl border border-yellow-400/40 px-4 py-3 text-yellow-200" onClick={()=>setRestoreConfirm(true)}>Restaurer les calques originaux</button>}
        {restoreConfirm && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"><section role="dialog" aria-modal="true" className="w-full max-w-lg rounded-3xl border border-yellow-500/30 bg-[#080808] p-6"><h2 className="text-xl font-bold text-yellow-300">Restaurer les calques originaux ?</h2><p className="mt-3">La version graphique de travail sera remplacée par la sauvegarde originale. Aucun appel IA.</p><button disabled={restoreBusy} type="button" onClick={()=>void restoreDurableOriginal()} className="mt-4 rounded-xl bg-yellow-400 p-3 font-bold text-black">{restoreBusy?"Restauration…":"Confirmer"}</button><button disabled={restoreBusy} type="button" onClick={()=>setRestoreConfirm(false)} className="ml-3 p-3">Annuler</button></section></div>}
        {correctionConfirm && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-label="Structurer la correction" className="w-full max-w-lg rounded-3xl border border-yellow-500/30 bg-[#080808] p-5"><h2 className="text-xl font-bold text-yellow-300">Structurer la correction Alex</h2><p className="mt-3 text-white/80">Les calques précédents seront sauvegardés. Si le texte évalué change pendant la structuration, aucun remplacement ne sera effectué.</p><div className="mt-5 flex flex-wrap gap-3"><button type="button" autoFocus onClick={() => setCorrectionConfirm(false)} className="rounded-xl border border-yellow-400/30 px-4 py-3">Annuler</button><button type="button" onClick={() => injectStructuredLanding(true)} className="rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">Confirmer</button></div></section></div>}
        {transferDraft && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <section role="dialog" aria-modal="true" aria-labelledby="lgd-transfer-title" className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-yellow-500/30 bg-[#080808] p-5 shadow-xl sm:p-6">
              <h2 id="lgd-transfer-title" className="text-xl font-extrabold text-yellow-300">Transférer mon travail à Alex</h2>
              <p className="mt-3 text-sm text-white/80">Alex recevra le texte visible de ta page pour évaluer ta mission. Tes calques restent conservés.</p>
              {transferDraft.previous && transferDraft.previous !== transferDraft.text && <p className="mt-4 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-200">Un brouillon existe déjà chez Alex. Il sera remplacé après confirmation.</p>}
              <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button type="button" autoFocus disabled={transferBusy} onClick={() => setTransferDraft(null)} className="rounded-xl border border-yellow-600/30 px-4 py-3 text-white disabled:opacity-50">Annuler</button>
                <button type="button" disabled={transferBusy || aiLoading} onClick={confirmTransferToAlex} className="rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50">{transferBusy ? "Vérification…" : "Transférer à Alex →"}</button>
              </div>
            </section>
          </div>
        )}

        {!!lastSavedAt && (
          <div className="mt-4 text-right text-xs text-white/35">
            Dernière synchro : {lastSavedAt}
          </div>
        )}
      </div>
    </div>
  );
}
