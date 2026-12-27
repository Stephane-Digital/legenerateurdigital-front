"use client";

import { useRouter } from "next/navigation";
import { LGDBusinessStatus, useLGDBusinessStatus } from "../../../components/LGDQuotaMonitor";
import { useLGDConfirm } from "../../components/useLGDConfirm";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useEffect, useMemo, useRef, useState } from "react";

import ActionPanel from "./ActionPanel";
import CommitModal from "./CommitModal";
import ParcoursPanel from "./ParcoursPanel";
import StageRenderer from "./StageRenderer";
import Stepper from "./Stepper";
import AlexEmailDraftPanel from "./AlexEmailDraftPanel";
import AlexOnDemand from "./AlexOnDemand";
import StrategyAdvice, { strategyEnabled } from "../../inter-tools/StrategyAdvice";

import { coachQuota } from "../../lib/api";

import {
  addV2Log,
  getV2Context,
  getV2Logs,
  getV2Roadmap,
  getV2Stage,
  getV2Today,
  resetAlexV2All,
  setV2Context,
  setV2Roadmap,
  setV2Stage,
  setV2Today,
} from "../lib/storage";

import type {
  AlexAudienceSize,
  AlexBusinessGoal,
  AlexBusinessModel,
  AlexContext,
  AlexIntent,
  AlexLevel,
  AlexMainBlocker,
  AlexRoadmap,
  AlexStage,
  AlexToday,
  DailyLog,
  TimePerDay,
} from "../lib/types";

// =========================
// Server persistence (Coach Profile)
// coach_profile.profile.coach_v2 = snapshot (minimal source of truth)
// =========================
type CoachV2Snapshot = {
  version: number;
  stage: AlexStage;
  context: AlexContext;
  roadmap: AlexRoadmap;
  today: AlexToday;
  logs: DailyLog[];
  updatedAtISO: string;
};

type FormActionParcours =
  | "creation_produit_digital"
  | "mrr"
  | "affiliation"
  | "code_liberte"
  | "objectif_personnalise"
  | "non_defini";

type PilotResources = {
    maturity: string;
    modelDetails: string;
    priceEUR: number | null;
    emailAudience: { hasList: boolean; contactCount: number; sources: string[]; marketingPermission: string };
    assets: string[];
    blockers: string[];
    monthlyTargetEUR: number | null;
    dailyMinutes: number;
  };
type FormActionBusinessProject = {
  businessResourcesV3?: PilotResources;
  business_memory_v4?: { revision?: number };
  customObjective?: string;
  offerDescription?: string;
  problemSolved?: string;
  transformationPromise?: string;
  targetAudienceDescription?: string;
  personaName?: string;
  positioning?: string;
  businessModel?: AlexBusinessModel;
  parcours?: FormActionParcours;
  recommendedPlatform?: string;
  platformReason?: string;
  estimatedTimeBeforeSale?: string;
  firstRevenueGoal?: string;
  nextMission?: string;
  missionFollowing?: string;
  contentAngle?: string;
  salesAngle?: string;
  offerReadinessScore?: number;
  updatedAtISO?: string;
};


function isPersonalizedObjective(ctx?: AlexContext | null): boolean {
  return Boolean(ctx?.businessModel === "pas_encore" && ctx.customObjective?.trim());
}

function hasCompletedAlexDiagnostic(
  ctx?: AlexContext | null,
  project?: FormActionBusinessProject | null,
) {
  const offer = String(project?.offerDescription || ctx?.offerDescription || "").trim();
  const audience = String(
    project?.targetAudienceDescription || ctx?.targetAudienceDescription || "",
  ).trim();
  const model = project?.businessModel || ctx?.businessModel;
  const goal = ctx?.businessGoal || project?.firstRevenueGoal;
  const blocker = ctx?.mainBlocker;

  return Boolean(
    offer &&
      audience &&
      model &&
      (model !== "pas_encore" || Boolean(String(project?.customObjective || ctx?.customObjective || "").trim())) &&
      goal &&
      blocker,
  );
}

function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
}

function getAuthHeaders() {
  if (typeof window === "undefined") return {};
  const token =
    window.localStorage.getItem("access_token") ||
    window.localStorage.getItem("lgd_token") ||
    window.localStorage.getItem("token") ||
    window.localStorage.getItem("jwt") ||
    "";
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readCoachProfile(): Promise<any | null> {
  const base = apiBase();
  if (!base) return null;

  const res = await fetch(`${base}/coach-profile`, {
    method: "GET",
    headers: {
      ...getAuthHeaders(),
    },
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) return null;
  return await res.json().catch(() => null);
}

async function readBusinessProject(): Promise<FormActionBusinessProject | null> {
  const base = apiBase();
  if (!base) return null;

  const res = await fetch(`${base}/coach-profile/business-project`, {
    method: "GET",
    headers: {
      ...getAuthHeaders(),
    },
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return (data?.alex_business_project ||
    data?.business_project ||
    data?.businessProject ||
    data?.project ||
    data ||
    null) as FormActionBusinessProject | null;
}

async function patchBusinessProject(project: FormActionBusinessProject): Promise<void> {
  const base = apiBase();
  if (!base) throw new Error("API indisponible");
  const res = await fetch(`${base}/coach-profile/business-project`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...getAuthHeaders() },
    credentials: "include",
    body: JSON.stringify({ extra: project }),
  });
  if (!res.ok) throw new Error("Sauvegarde refusée : " + res.status);
}

function extractServerSnapshot(profileOut: any): CoachV2Snapshot | null {
  const p = profileOut?.profile || {};
  const s = p?.coach_v2 || p?.coachV2 || p?.coachV2Snapshot || null;
  if (!s) return null;

  // minimal validation
  if (!s?.today || !s?.context || !s?.roadmap || !s?.updatedAtISO) return null;
  return s as CoachV2Snapshot;
}

async function pushCoachV2SnapshotToServer(
  snapshot: CoachV2Snapshot,
): Promise<void> {
  const base = apiBase();
  if (!base) return;

  await fetch(`${base}/coach-profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    credentials: "include",
    body: JSON.stringify({
      profile: {
        coach_v2: snapshot,
      },
    }),
  }).catch(() => {});
}

async function clearCoachV2SnapshotOnServer(): Promise<void> {
  const base = apiBase();
  if (!base) return;

  await fetch(`${base}/coach-profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    credentials: "include",
    body: JSON.stringify({
      profile: {
        coach_v2: null,
      },
    }),
  }).catch(() => {});
}

async function readCurrentAccountKey(): Promise<string> {
  const profile = await readCoachProfile();
  if (!profile || !Number.isSafeInteger(Number(profile.user_id)) || Number(profile.user_id) <= 0) throw new Error("Compte non vérifié");
  return "user:" + String(profile.user_id);
}

function resetAlexLocalStateForAccount(accountKey: string) {
  try {
    resetAlexV2All({ includeLegacy: true });
  } catch {
    try {
      resetAlexV2All();
    } catch {}
  }

  try {
    window.localStorage.setItem("lgd_alex_v2_owner", accountKey);
  } catch {}
}

import { writeEditorBrief } from "../lib/bridgeEditor";
import {
  buildTodayFromRoadmap,
  createInitialContext,
  createInitialRoadmap,
  evolveContextAfterLog,
} from "../lib/engine";
import type { AlexLiveStrategistResult } from "../lib/live-strategist";
import {
  buildAlexLiveFallback,
  generateAlexLiveStrategy,
} from "../lib/live-strategist";

function planLabelFrom(plan?: string, limit?: number) {
  // ✅ Priorité absolue au plan réel renvoyé par IA-Quotas.
  // Ne jamais déduire Essentiel depuis tokens_limit si le plan réel est AZUR/trial/starter.
  if (plan) {
    const p = String(plan).toLowerCase();

    if (
      p.includes("azur") ||
      p.includes("trial") ||
      p.includes("starter") ||
      p.includes("decouverte") ||
      p.includes("découverte")
    ) {
      return "AZUR";
    }

    if (p.includes("ult")) return "Ultime";
    if (p.includes("pro")) return "Pro";
    if (p.includes("ess")) return "Essentiel";
  }

  // Fallback seulement si aucun plan fiable n'est fourni.
  const n = Number(limit || 0);
  if (n === 150_000) return "AZUR";
  if (n === 15_000_000) return "Ultime";
  if (n === 6_000_000) return "Pro";
  if (n === 2_000_000) return "Essentiel";

  return "";
}

function linearDayIndex(weekIndex: number, dayIndex: number) {
  return (weekIndex - 1) * 7 + dayIndex;
}

/**
 * OPTION C — Ensure progression depends ONLY on real daily logs, and cannot "jump ahead".
 */
function clampLogsToToday(
  logs: DailyLog[],
  today: AlexToday | null,
): DailyLog[] {
  if (!logs?.length) return [];
  if (!today) return logs;

  const maxAllowedDoneIndex = Math.max(
    0,
    linearDayIndex(today.weekIndex, today.dayIndex) - 1,
  );

  const doneSet = new Set<number>();
  for (const l of logs) {
    if (!l?.done) continue;
    const idx = linearDayIndex(l.weekIndex, l.dayIndex);
    if (idx <= maxAllowedDoneIndex) doneSet.add(idx);
  }

  let k = 1;
  while (doneSet.has(k)) k++;
  const maxConsecutiveDone = k - 1;

  const todayIdx = linearDayIndex(today.weekIndex, today.dayIndex);

  return logs.filter((l) => {
    const idx = linearDayIndex(l.weekIndex, l.dayIndex);
    if (idx === todayIdx) return true;
    if (l.done && idx >= 1 && idx <= maxConsecutiveDone) return true;
    return false;
  });
}

function buildSnapshotFromState(args: {
  stage: AlexStage;
  context: AlexContext | null;
  roadmap: AlexRoadmap | null;
  today: AlexToday | null;
  logs: DailyLog[];
}): CoachV2Snapshot | null {
  const { stage, context, roadmap, today, logs } = args;
  if (!context || !roadmap || !today) return null;

  const updatedAtISO =
    (context as any)?.lastUpdatedAtISO ||
    today.completedAtISO ||
    today.startedAtISO ||
    today.committedAtISO ||
    (roadmap as any)?.createdAtISO ||
    new Date().toISOString();

  return {
    version: 1,
    updatedAtISO,
    stage,
    context,
    roadmap,
    today,
    logs: logs || [],
  };
}

export default function AlexV2Shell() {
  const businessStatus = useLGDBusinessStatus();
  const { confirm: confirmActivation, modal: activationModal } = useLGDConfirm();
  const router = useRouter();

  // ✅ Anti-flash hard lock
  const [booted, setBooted] = useState(false);
  const [bootError, setBootError] = useState(false);
  const [serverSynced, setServerSynced] = useState(false);
  const [accountKey, setAccountKey] = useState<string>("");

  const lastPushedSigRef = useRef<string>("");
  const quotaRefreshInFlightRef = useRef(false);
  const liveStrategistSigRef = useRef<string>("");
  const liveRequestInFlightRef = useRef(false);

  // ===== data
  const [stage, setStageState] = useState<AlexStage>("WELCOME");
  const [context, setContextState] = useState<AlexContext | null>(null);
  const [roadmap, setRoadmapState] = useState<AlexRoadmap | null>(null);
  const [today, setTodayState] = useState<AlexToday | null>(null);
  const [strategicPreview, setStrategicPreview] = useState<any>(null);
  const [strategicBusy, setStrategicBusy] = useState(false);
  const [strategicError, setStrategicError] = useState("");
  const [strategicAnswer, setStrategicAnswer] = useState("");
  const [activeStrategic, setActiveStrategic] = useState<any>(null);
  const [completedStrategic, setCompletedStrategic] = useState(false);
  const [strategicLoaded, setStrategicLoaded] = useState(false);
  // S6.C.6.3 TER: one shared gate for rendering and execution.
  const canShowLiveStrategist = strategicLoaded && (!activeStrategic || activeStrategic.module === "strategist");
  useEffect(() => {
    let cancelled = false;
    setStrategicLoaded(false);
    setCompletedStrategic(false);
    setActiveStrategic(null);
    setStrategicPreview(null);
    if (!context?.startedAtISO) return;
    const scope = context.startedAtISO;
    void readCoachProfile().then(profile => {
      if (cancelled) return;
      if (!profile?.profile) throw new Error("Impossible de vérifier la mission active");
      const mission = profile.profile.alex_dynamic_mission_v1;
      setActiveStrategic(mission?.project_scope === scope && mission?.status === "active" ? mission : null);
      setCompletedStrategic(mission?.project_scope === scope && mission?.status === "completed");
      setStrategicLoaded(true);
    }).catch(() => { if (!cancelled) setStrategicError("Impossible de vérifier la mission active. Recharge la page."); });
    return () => { cancelled = true; };
  }, [context?.startedAtISO]);

  async function requestStrategic(body?: Record<string, string>) {
    if (strategicBusy) return;
    setStrategicBusy(true);
    setStrategicError("");
    try {
      const base = apiBase();
      if (!base) throw new Error("API indisponible");
      const res = await fetch(`${base}/coach/strategic-decision`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: {...getAuthHeaders(), "Content-Type": "application/json"},
        ...(body ? {body: JSON.stringify(body)} : {})
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(typeof data.detail === "string" ? data.detail : "Analyse indisponible");
      if (body?.activation_token) {
        if (data.mission?.status !== "active" || data.mission?.project_scope !== context?.startedAtISO) throw new Error("Mission active non concordante");
        setCompletedStrategic(false);
        setActiveStrategic(data.mission);
        setStrategicPreview(null);
      } else {
        setStrategicPreview(data);
      }
      setStrategicAnswer("");
    } catch (e) {
      setStrategicError(e instanceof Error ? e.message : "Erreur de connexion");
    } finally { setStrategicBusy(false); }
  }

  const [logs, setLogsState] = useState<DailyLog[]>([]);
  const [businessProject, setBusinessProject] =
    useState<FormActionBusinessProject | null>(null);

  const effectiveLogs = useMemo(
    () => clampLogsToToday(logs, today),
    [logs, today],
  );

  // ===== UI
  const [commitOpen, setCommitOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  useEffect(() => {
    if (!booted || (new URLSearchParams(window.location.search).get("workspace") !== "1" && window.location.hash !== "#alex-guided-workspace")) return;
    setWorkspaceOpen(true);
  }, [booted]);
  useEffect(() => {
    if (!booted || !workspaceOpen || (new URLSearchParams(window.location.search).get("workspace") !== "1" && window.location.hash !== "#alex-guided-workspace")) return;
    const frame = window.requestAnimationFrame(() => document.getElementById("alex-guided-workspace")?.scrollIntoView({ block: "start" }));
    return () => window.cancelAnimationFrame(frame);
  }, [booted, workspaceOpen]);
  const [onDemandOpen, setOnDemandOpen] = useState(false);
  const [parcoursOpen, setParcoursOpen] = useState(false);

  // ✅ CMO AUTO — lecture douce du payload sans toucher au moteur Alex V2
  const [cmoCoachBrief, setCmoCoachBrief] = useState<string>("");
  const [cmoCoachPayload, setCmoCoachPayload] = useState<Record<
    string,
    any
  > | null>(null);

  // ✅ Alex Stratège IA Live Premium — couche d'enrichissement, sans remplacer engine.ts
  const [liveStrategy, setLiveStrategy] =
    useState<AlexLiveStrategistResult | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string>("");
  const [liveLastRefreshAtISO, setLiveLastRefreshAtISO] = useState<string>("");
  const [liveStrategyOpen, setLiveStrategyOpen] = useState(false);

  // ===== quota
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [used, setUsed] = useState(0);
  const [limit, setLimit] = useState(0);
  const [planLabel, setPlanLabel] = useState<string>("");
  const remaining = useMemo(
    () => Math.max((limit || 0) - (used || 0), 0),
    [limit, used],
  );

  const systemePlansUrl =
    process.env.NEXT_PUBLIC_SYSTEME_PLANS_URL ||
    "https://legenerateurdigital.systeme.io/plans";

  const planMonthlyLimit = useMemo(() => {
    const p = (planLabel || "").toLowerCase();
    if (p.includes("azur")) return 150_000;
    if (p.includes("ult")) return 15_000_000;
    if (p.includes("pro")) return 6_000_000;
    if (p.includes("ess")) return 2_000_000;

    const n = Number(limit || 0);
    if (n > 0) return n;
    return 2_000_000;
  }, [planLabel, limit]);

  const planDailySoft = useMemo(() => {
    const p = (planLabel || "").toLowerCase();
    if (p.includes("azur")) return 20_000;
    if (p.includes("ult") || planMonthlyLimit === 15_000_000) return 500_000;
    if (p.includes("pro") || planMonthlyLimit === 6_000_000) return 250_000;
    return 80_000;
  }, [planLabel, planMonthlyLimit]);

  const remainingValue = useMemo(() => {
    const r = Number.isFinite(remaining) ? remaining : 0;
    return r < 0 ? 0 : r;
  }, [remaining]);

  // ===== init from localStorage (BOOT)

  useEffect(() => {
    try {
      const key = "lgd_dashboard_daily_progress";
      const raw = window.localStorage.getItem(key);
      const current = raw ? JSON.parse(raw) : {};
      const updated = {
        idea: true,
        content: current.content || false,
        email: current.email || false,
        offer: current.offer || false,
      };
      window.localStorage.setItem(key, JSON.stringify(updated));
    } catch {}
  }, []);

  // ============================================================
  // 🚀 CMO AUTO PAYLOAD — Coach IA
  // ------------------------------------------------------------
  // Patch volontairement minimal :
  // - ne modifie pas le moteur Alex V2,
  // - n'écrit pas directement dans les messages,
  // - affiche une synthèse exploitable par le coach,
  // - nettoie le payload après lecture.
  // ============================================================
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("lgd_cmo_module_auto_payload");
      if (!raw) return;

      const payload = JSON.parse(raw);
      const moduleTarget = String(
        payload?.module || payload?.targetModule || payload?.destination || "",
      ).toLowerCase();

      if (
        moduleTarget &&
        moduleTarget !== "coach" &&
        moduleTarget !== "coach-ia" &&
        moduleTarget !== "coach_ia"
      ) {
        return;
      }

      const offer = String(
        payload?.offer ||
          payload?.offer_name ||
          payload?.product ||
          payload?.title ||
          "ton offre",
      );
      const audience = String(
        payload?.audience ||
          payload?.target ||
          payload?.cible ||
          "ton audience",
      );
      const objective = String(
        payload?.objective ||
          payload?.goal ||
          payload?.objectif ||
          "structurer une stratégie de conversion",
      );
      const channel = String(
        payload?.channel || payload?.canal || payload?.sourceModule || "CMO IA",
      );
      const cta = String(
        payload?.cta || payload?.callToAction || "passer à l'action",
      );

      setCmoCoachPayload({
        offer,
        audience,
        objective,
        channel,
        cta,
      });

      setCmoCoachBrief(
        `CMO IA a préparé un brief stratégique : offre = ${offer}, cible = ${audience}, objectif = ${objective}, canal = ${channel}, CTA = ${cta}.`,
      );

      window.localStorage.removeItem("lgd_cmo_module_auto_payload");
    } catch (error) {
      console.error("CMO Coach payload error", error);
    }
  }, []);
  useEffect(() => {
    let cancelled = false;

    (async () => {
      const profile = await readCoachProfile().catch(() => null);
      if (cancelled) return;
      if (!profile || !Number.isSafeInteger(Number(profile.user_id)) || Number(profile.user_id) <= 0) {
        setBootError(true);
        return;
      }
      const currentAccountKey = "user:" + String(profile.user_id);
      setAccountKey(currentAccountKey);
      // Never hydrate from an unverified legacy browser snapshot.
      resetAlexLocalStateForAccount(currentAccountKey);
      const rawProject = profile.profile?.alex_business_project;
      const serverBusinessProject = (rawProject && typeof rawProject === "object" && !Array.isArray(rawProject) && Object.keys(rawProject).length > 0 ? rawProject : null) as FormActionBusinessProject | null;
      setBusinessProject(serverBusinessProject);
      const snapshot = extractServerSnapshot(profile);
      if (snapshot) {
        setV2Context(snapshot.context);
        setV2Roadmap(snapshot.roadmap);
        setV2Today(snapshot.today);
        setV2Stage(snapshot.stage);
        window.localStorage.setItem("lgd_alex_v2_logs", JSON.stringify(snapshot.logs || []));
      }
      setServerSynced(true);

      const ctx = getV2Context();
      const rm = getV2Roadmap();
      const td = getV2Today();
      const st = getV2Stage();
      const lg = getV2Logs();

      setContextState(ctx);
      setRoadmapState(rm);
      setTodayState(td);
      setLogsState(lg);

      if (!ctx || !rm || !td) {
        setStageState("ONBOARDING");
        setV2Stage("ONBOARDING");
        setBooted(true);
        return;
      }

      // Diagnostic business obligatoire : un ancien contexte/plan ne doit pas
      // permettre de sauter l'onboarding si la mémoire projet est incomplète.
      if (!serverBusinessProject || !hasCompletedAlexDiagnostic(ctx, serverBusinessProject)) {
        setStageState("ONBOARDING");
        setV2Stage("ONBOARDING");
        setBooted(true);
        return;
      }

      // Répare les missions « Autre » lancées avant le correctif : elles étaient
      // enregistrées en FEEDBACK sans jamais ouvrir un espace d'exécution Alex.
      if (
        isPersonalizedObjective(ctx) &&
        td?.startedAtISO &&
        !td?.completedAtISO &&
        (st === "FEEDBACK" || st === "EXECUTION" || !st)
      ) {
        setStageState("EXECUTION");
        setV2Stage("EXECUTION");
        setBooted(true);
        return;
      }

      if (st) {
        setStageState(st);
        setBooted(true);
        return;
      }

      if (td?.committedAtISO && td?.startedAtISO && !td?.completedAtISO) {
        setStageState("FEEDBACK");
        setV2Stage("FEEDBACK");
        setBooted(true);
        return;
      }

      setStageState("WELCOME");
      setV2Stage("WELCOME");
      setBooted(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Push updates to server (debounced)
  useEffect(() => {
    if (!booted) return;
    if (!serverSynced) return;
    if (!accountKey) return;

    const snapshot = buildSnapshotFromState({
      stage,
      context,
      roadmap,
      today,
      logs,
    });
    if (!snapshot) return;

    const sig = JSON.stringify({
      stage: snapshot.stage,
      updatedAtISO: snapshot.updatedAtISO,
      w: snapshot.today.weekIndex,
      d: snapshot.today.dayIndex,
      c: (snapshot.context as any)?.lastUpdatedAtISO,
      l: snapshot.logs.length,
    });

    if (sig === lastPushedSigRef.current) return;

    const t = setTimeout(() => {
      void (async () => {
        const headers = getAuthHeaders();
        const owner = await readCurrentAccountKey().catch(() => "");
        if (owner !== accountKey || JSON.stringify(headers) !== JSON.stringify(getAuthHeaders())) return;
        await pushCoachV2SnapshotToServer(snapshot);
        lastPushedSigRef.current = sig;
      })();
    }, 800);

    return () => clearTimeout(t);
  }, [booted, serverSynced, accountKey, stage, context, roadmap, today, logs]);

  // ===== quota fetch
  useEffect(() => {
    void refreshQuota();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(
        "lgd_alex_live_strategy_open",
      );
      setLiveStrategyOpen(saved === "true");
    } catch {}
  }, []);

  function toggleLiveStrategyOpen() {
    if (!canShowLiveStrategist) return;
    setLiveStrategyOpen((current) => {
      const next = !current;
      try {
        window.sessionStorage.setItem(
          "lgd_alex_live_strategy_open",
          String(next),
        );
      } catch {}
      return next;
    });
  }

  async function refreshQuota() {
    if (quotaRefreshInFlightRef.current) return;

    quotaRefreshInFlightRef.current = true;
    setQuotaLoading(true);

    try {
      const q = await coachQuota();
      setUsed(Number(q.tokens_used || 0));
      setLimit(Number(q.tokens_limit || 0));
      setPlanLabel(
        planLabelFrom(
          String(q.display_plan || q.plan_key || q.plan || ""),
          Number(q.tokens_limit || 0),
        ),
      );
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      if (msg.includes("UNAUTH") || msg.includes("401")) {
        router.replace("/auth/login");
        return;
      }
    } finally {
      quotaRefreshInFlightRef.current = false;
      setQuotaLoading(false);
    }
  }

  async function refreshLiveStrategist(args?: {
    force?: boolean;
    signal?: AbortSignal;
  }) {
    if (liveRequestInFlightRef.current || !booted || !serverSynced) return;
    if (!context || !today?.mission) {
      setLiveStrategy(null);
      setLiveError("");
      setLiveLastRefreshAtISO("");
      return;
    }

    if (!canShowLiveStrategist) return;
    const scoped = activeStrategic?.module === "strategist" ? activeStrategic : null;
    const currentMission = scoped ? { ...today.mission, title: scoped.title, objective: [scoped.objective, scoped.brief, ...(scoped.actions || []), "Résultat attendu : " + scoped.expectedResult, "Critères : " + (scoped.validationCriteria || []).join(" ; ")].join("\n"), durationMin: scoped.durationMinutes, editorPayload: undefined } : today.mission;
    const currentToday = scoped ? { ...today, mission: currentMission } : today;
    const sig = JSON.stringify({
      strategic: scoped,
      contextUpdatedAtISO: (context as any)?.lastUpdatedAtISO || "",
      weekIndex: today.weekIndex,
      dayIndex: today.dayIndex,
      missionTitle: today.mission.title || "",
      missionObjective: today.mission.objective || "",
    });

    if (!args?.force && liveStrategy && liveStrategistSigRef.current === sig) return;
    liveStrategistSigRef.current = sig;
    liveRequestInFlightRef.current = true;

    setLiveLoading(true);
    setLiveError("");

    // Force UX visible: when the user clicks “Régénérer”, we clear the previous card
    // so the skeleton + button state confirm the action immediately, even if the
    // backend returns a very similar analysis.
    if (args?.force) {
      setLiveStrategy(null);
      setLiveLastRefreshAtISO("");
    }

    try {
      const regenerationId = args?.force
        ? `regen_${Date.now()}_${Math.random().toString(36).slice(2)}`
        : undefined;

      const previousStrategy = liveStrategy;
      const regenerationInstruction = args?.force
        ? "Régénération manuelle demandée par l'utilisateur : produire une nouvelle lecture stratégique, avec un angle différent, des formulations différentes et des actions renouvelées, sans changer l'objectif business."
        : undefined;

      let result = await generateAlexLiveStrategy({
        context,
        today: currentToday,
        currentMission,
        strict: Boolean(scoped),
        signal: args?.signal,
        regenerationId,
        regenerationInstruction: scoped ? "Analyse uniquement la mission stratégique active transmise. Ne propose pas une autre mission ni une publication sociale par défaut. " + (regenerationInstruction || "") : regenerationInstruction,
      });

      // Sécurité UX : si le backend renvoie exactement la même analyse, on force
      // une variation locale premium pour que le clic Régénérer produise toujours
      // un changement visible à l'écran.
      if (!scoped && args?.force && previousStrategy) {
        const previousSignature = JSON.stringify({
          title: previousStrategy.title,
          diagnostic: previousStrategy.diagnostic,
          realBlocker: previousStrategy.realBlocker,
          premiumMission: previousStrategy.premiumMission,
          mistakeToAvoid: previousStrategy.mistakeToAvoid,
          expectedResult: previousStrategy.expectedResult,
          actionSteps: previousStrategy.actionSteps,
        });

        const nextSignature = JSON.stringify({
          title: result.title,
          diagnostic: result.diagnostic,
          realBlocker: result.realBlocker,
          premiumMission: result.premiumMission,
          mistakeToAvoid: result.mistakeToAvoid,
          expectedResult: result.expectedResult,
          actionSteps: result.actionSteps,
        });

        if (previousSignature === nextSignature) {
          result = buildAlexLiveFallback({
            context,
            today,
            currentMission: today.mission,
            regenerationId,
            regenerationInstruction,
          });
        }
      }

      if (liveStrategistSigRef.current === sig) {
        setLiveStrategy(result);
        setLiveLastRefreshAtISO(new Date().toISOString());
      }

      void refreshQuota();
    } catch (error: any) {
      if (String(error?.name || "") === "AbortError") return;
      setLiveError(
        "Alex Stratège IA Live est indisponible pour le moment. Le socle Alex 98% reste actif.",
      );
    } finally {
      liveRequestInFlightRef.current = false;
      setLiveLoading(false);
    }
  }

  // S3.C.4.2: navigation and profile changes never generate an IA analysis.
  useEffect(() => {
    liveStrategistSigRef.current = "";
    setLiveStrategy(null);
    setLiveError("");
    setLiveLastRefreshAtISO("");
  }, [accountKey, context, today?.weekIndex, today?.dayIndex, today?.mission, activeStrategic]);

  function goStage(next: AlexStage) {
    setStageState(next);
    setV2Stage(next);
  }

  const completedKeys = useMemo(() => {
    const set = new Set<string>();
    const diagnosticComplete = hasCompletedAlexDiagnostic(context, businessProject);
    if (diagnosticComplete) set.add("onboarding");
    if (diagnosticComplete && roadmap) set.add("plan");
    if (today?.committedAtISO) set.add("action");
    // Pendant l'accompagnement personnalisé, l'exécution est encore en cours.
    if (today?.startedAtISO && stage !== "EXECUTION") set.add("execution");
    if (today?.completedAtISO) set.add("feedback");
    const hasTodayLog =
      !!today &&
      effectiveLogs.some(
        (l) => l.weekIndex === today.weekIndex && l.dayIndex === today.dayIndex,
      );
    if (today?.completedAtISO && hasTodayLog) set.add("optim");
    return set;
  }, [context, businessProject, roadmap, today, effectiveLogs]);

  // S4.9.F: derive the cycle from persisted mission evidence, not navigation alone.
  const cycleLabels = ["Comprendre", "Planifier", "Réaliser", "Vérifier", "Valider", "Progresser"];
  const cycleLog = today ? effectiveLogs.filter(
    (log) => log.weekIndex === today.weekIndex && log.dayIndex === today.dayIndex,
  ).slice(-1)[0] : undefined;
  const cycleDiagnostic = hasCompletedAlexDiagnostic(context, businessProject);
  const cyclePlanned = cycleDiagnostic && Boolean(roadmap && today);
  const cycleReviewed = cyclePlanned && Boolean(today?.completedAtISO && cycleLog);
  const cycleValidated = cycleReviewed && cycleLog?.done === true;
  const cycleActive = !cycleDiagnostic ? 0 : !cyclePlanned ? 1 :
    cycleReviewed ? 5 : today?.startedAtISO && stage === "FEEDBACK" ? 3 : 2;
  const cycleStates = cycleLabels.map((_, i) => {
    if (i === cycleActive) return "active";
    if ((i === 0 && cycleDiagnostic) || (i === 1 && cyclePlanned) ||
        (i === 2 && (cycleValidated || (cycleActive === 3 && today?.startedAtISO))) ||
        (i === 3 && cycleReviewed) || (i === 4 && cycleValidated)) return "done";
    return "pending";
  });

  // ===== handlers
  function onStartOnboarding() {
    goStage("ONBOARDING");
  }

  async function onSubmitOnboarding(data: {
    intent: AlexIntent;
    level: AlexLevel;
    timePerDay: TimePerDay;
    businessGoal?: AlexBusinessGoal;
    businessModel?: AlexBusinessModel;
    audienceSize?: AlexAudienceSize;
    mainBlocker?: AlexMainBlocker;
    offerDescription?: string;
    targetAudienceDescription?: string;
    primaryChannel?: string;
    channelNotes?: string;
    formActionProject?: FormActionBusinessProject;
    customObjective?: string;
  }) {
    const submittedProject = data.formActionProject || null;
    const submittedOffer = String(
      submittedProject?.offerDescription || data.offerDescription || "",
    ).trim();
    const submittedAudience = String(
      submittedProject?.targetAudienceDescription ||
        data.targetAudienceDescription ||
        "",
    ).trim();

    // Filet de sécurité : impossible de valider le diagnostic sans les
    // informations minimales nécessaires à une stratégie personnalisée.
    if (
      !submittedOffer ||
      !submittedAudience ||
      !data.businessModel ||
      (data.businessModel === "pas_encore" && !String(data.customObjective || submittedProject?.customObjective || "").trim()) ||
      !data.businessGoal ||
      !data.mainBlocker
    ) {
      goStage("ONBOARDING");
      return;
    }

    const ctx = createInitialContext({
      intent: data.intent,
      level: data.level,
      timePerDay: data.timePerDay,
      businessGoal: data.businessGoal,
      businessModel: data.businessModel,
      customObjective: data.customObjective || submittedProject?.customObjective,
      audienceSize: data.audienceSize,
      mainBlocker: data.mainBlocker,
      offerDescription: data.offerDescription,
      targetAudienceDescription: data.targetAudienceDescription,
      primaryChannel: data.primaryChannel,
      channelNotes: data.channelNotes,
    });
    const rm = createInitialRoadmap(ctx);
    const td = buildTodayFromRoadmap({
      ctx,
      roadmap: rm,
      weekIndex: 1,
      dayIndex: 1,
    });

    if (data.formActionProject) {
      try {
        await patchBusinessProject(data.formActionProject);
      } catch {
        window.alert("Le projet n’a pas été sauvegardé. Tes réponses sont conservées à l’écran. Réessaie.");
        return;
      }
    }

    setContextState(ctx);
    setRoadmapState(rm);
    setTodayState(td);
    setLogsState([]);

    setV2Context(ctx);
    setV2Roadmap(rm);
    setV2Today(td);

    if (data.formActionProject) {
      setBusinessProject(data.formActionProject);
    }

    goStage("PLAN_OVERVIEW");
  }

  function onOpenPlan() {
    goStage("PLAN_OVERVIEW");
  }

  function onSmartResume() {
    // Ne jamais contourner le diagnostic avec un brief CMO ou une ancienne mission.
    if (!hasCompletedAlexDiagnostic(context, businessProject)) {
      goStage("ONBOARDING");
      return;
    }

    if (cmoCoachBrief) {
      const ctx =
        context ||
        createInitialContext({
          intent: "argent_vite",
          level: "sans_resultat",
          timePerDay: 60,
        });
      const rm = roadmap || createInitialRoadmap(ctx);
      const baseToday =
        today ||
        buildTodayFromRoadmap({ ctx, roadmap: rm, weekIndex: 1, dayIndex: 1 });

      const offer = String(cmoCoachPayload?.offer || "ton offre");
      const audience = String(cmoCoachPayload?.audience || "ton audience");
      const objective = String(
        cmoCoachPayload?.objective ||
          "transformer l’action CMO en stratégie claire",
      );
      const cta = String(cmoCoachPayload?.cta || "passer à l’action");

      const nextToday: AlexToday = {
        ...baseToday,
        committedAtISO: undefined,
        startedAtISO: undefined,
        completedAtISO: undefined,
        mission: {
          ...baseToday.mission,
          title: `Stratégie CMO IA — ${offer}`,
          objective: `Transformer le brief CMO en plan d’action concret pour ${audience}. Objectif : ${objective}.`,
          checklist: [
            `Clarifier l’offre prioritaire : ${offer}`,
            `Adapter le message à la cible : ${audience}`,
            `Structurer l’action autour du CTA : ${cta}`,
          ],
          kpiLabel: "Plan stratégique validé",
          durationMin: 45,
          editorPayload: {
            ...(baseToday.mission.editorPayload || {}),
            source: "cmo-ia",
            offer,
            audience,
            objective,
            cta,
          },
        },
      };

      setContextState(ctx);
      setRoadmapState(rm);
      setTodayState(nextToday);
      setLogsState([]);

      setV2Context(ctx);
      setV2Roadmap(rm);
      setV2Today(nextToday);

      goStage("MISSION_TODAY");
      return;
    }

    if (!context || !roadmap || !today) {
      goStage("ONBOARDING");
      return;
    }
    if (today.startedAtISO && !today.completedAtISO) {
      goStage(isPersonalizedObjective(context) ? "EXECUTION" : "FEEDBACK");
      return;
    }
    if (today.committedAtISO && !today.startedAtISO) {
      goStage("COMMIT_REQUIRED");
      return;
    }
    goStage("MISSION_TODAY");
  }

  function onGoMission() {
    if (
      !context ||
      !roadmap ||
      !today ||
      !hasCompletedAlexDiagnostic(context, businessProject)
    ) {
      goStage("ONBOARDING");
      return;
    }
    goStage("MISSION_TODAY");
  }

  function onAskCommit() {
    setCommitOpen(true);
  }

  function onCommit() {
    if (!today) return;

    const ts = new Date().toISOString();
    const next: AlexToday = {
      ...today,
      committedAtISO: ts,
      startedAtISO: ts,
    };

    setTodayState(next);
    setV2Today(next);

    // Parcours « Autre » : ouvrir Coach Alex pour exécuter la mission.
    // On ne passe au feedback qu'après la réalisation de l'action.
    if (isPersonalizedObjective(context)) {
      goStage("EXECUTION");
      return;
    }

    // Les missions de prospection et de vente ne sont pas des briefs de publication.
    const missionTitle = next.mission.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const isNonPublication = /^(bio\b|bilan\b|audit\b|analyse\b)/.test(missionTitle);
    const recommended = next.mission.editorPayload?.recommendedModule?.key;
    if (recommended ? recommended !== "editor" : next.mission.type !== "content" || isNonPublication) {
      goStage("FEEDBACK");
      router.push("/dashboard/coach-ia/conversation?mission=1");
      return;
    }

    // Seules les missions de contenu ouvrent l'éditeur.
    // S4.9.A : identité stable pour une mission du parcours courant.
    const missionId = [
      "alex-v2",
      context?.startedAtISO || roadmap?.createdAtISO || "",
      next.weekIndex,
      next.dayIndex,
    ].join(":");
    writeEditorBrief({
      ...next.mission,
      meta: {
        missionId,
        weekIndex: next.weekIndex,
        dayIndex: next.dayIndex,
      },
    });
    goStage("FEEDBACK");
    router.push("/dashboard/automatisations/reseaux_sociaux/editor-intelligent");
  }

  function onFinishCustomExecution() {
    if (!isPersonalizedObjective(context) || !today?.startedAtISO) return;
    goStage("FEEDBACK");
  }

  function onFeedbackDone() {}

  function onFeedbackNotYet() {
    goStage(isPersonalizedObjective(context) ? "EXECUTION" : "MISSION_TODAY");
  }

  async function onSubmitFeedback(data: {
    done: boolean;
    kpiValue: number;
    blocker: DailyLog["blocker"];
  }) {
    if (!today) return;

    const ts = new Date().toISOString();
    // S6.B.2: record the declaration, never infer product completion.
    const base = apiBase();
    const resultKey = "mission_" + ts.replace(/[^0-9]/g, "");
    try {
      if (!base) throw new Error("API indisponible");
      const response = await fetch(`${base}/coach-profile/business-project`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({ extra: { business_memory_v4: { mission_results: {
          [resultKey]: {
            title: today.mission.title,
            objective: today.mission.objective,
            expectedDeliverable: today.mission.kpiLabel,
            module: today.mission.editorPayload?.recommendedModule?.key || null,
            status: data.done ? "declared_completed" : "in_progress",
            kpiValue: Number(data.kpiValue || 0),
            blocker: data.blocker,
            recordedAt: ts,
            source: "user_feedback",
            weekIndex: today.weekIndex,
            dayIndex: today.dayIndex,
          },
        } } } }),
      });
      if (!response.ok) throw new Error("Sauvegarde refusée");
    } catch {
      window.alert("Le résultat de ta mission n’a pas été sauvegardé. Réessaie avant de continuer.");
      return;
    }

    const log: DailyLog = {
      version: 2,
      weekIndex: today.weekIndex,
      dayIndex: today.dayIndex,
      done: data.done,
      kpiValue: Number(data.kpiValue || 0),
      blocker: data.blocker,
      createdAtISO: ts,
    };

    addV2Log(log);
    const normalized = getV2Logs();
    setLogsState(normalized);

    const updatedToday: AlexToday = {
      ...today,
      completedAtISO: ts,
    };
    setTodayState(updatedToday);
    setV2Today(updatedToday);

    if (context) {
      const evolved = evolveContextAfterLog(context, {
        done: data.done,
        kpiValue: Number(data.kpiValue || 0),
        blocker: data.blocker,
      });
      setContextState(evolved);
      setV2Context(evolved);
    }

    goStage("OPTIMIZE");
  }

  function onGenerateNext() {
    if (!context || !roadmap || !today) {
      goStage("ONBOARDING");
      return;
    }

    const nextDayIndex = today.dayIndex < 7 ? today.dayIndex + 1 : 1;
    const nextWeekIndex =
      today.dayIndex < 7 ? today.weekIndex : Math.min(9, today.weekIndex + 1);

    const td = buildTodayFromRoadmap({
      ctx: context,
      roadmap,
      weekIndex: nextWeekIndex,
      dayIndex: nextDayIndex,
    });

    // Adapter uniquement la prochaine mission, sans modifier les acquis ni le parcours.
    const previous = getV2Logs().filter(
      (log) => log.weekIndex === today.weekIndex && log.dayIndex === today.dayIndex,
    ).slice(-1)[0];
    const guidance: Partial<Record<DailyLog["blocker"], string>> = {
      idees: "Pars d'une question concrète de ta cible pour choisir ton idée.",
      oser: "Commence par une version simple, sans rechercher la perfection.",
      pas_de_reponses: "Teste une question ouverte et précise, sans relancer les personnes qui ne souhaitent pas répondre.",
      temps: "Commence par une version courte de l'action, puis complète-la si tu as du temps.",
      message: "Utilise une phrase simple : un besoin précis, une réponse utile et une invitation à échanger.",
    };
    const tip = previous && (guidance[previous.blocker] ||
      (previous.done && previous.kpiValue === 0
        ? "Teste une petite variation de ton approche et observe les réponses, sans considérer l'absence de résultat comme un échec."
        : undefined));
    const durationMin = Math.min(td.mission.durationMin, context.timePerDay,
      previous?.blocker === "temps" ? 20 : Infinity);
    const checklist = tip ? [tip, ...td.mission.checklist] : td.mission.checklist;
    const adapted: AlexToday = {
      ...td,
      mission: {
        ...td.mission,
        durationMin,
        checklist,
        editorPayload: { ...td.mission.editorPayload, checklist, durationMin },
      },
    };

    setTodayState(adapted);
    setV2Today(adapted);

    goStage("MISSION_TODAY");
  }

  async function onResetAlex() {
    const currentAccountKey = accountKey || (await readCurrentAccountKey());

    resetAlexLocalStateForAccount(currentAccountKey);
    await clearCoachV2SnapshotOnServer();

    liveStrategistSigRef.current = "";
    setLiveStrategy(null);
    setLiveError("");
    setLiveLastRefreshAtISO("");

    setServerSynced(false);
    setStageState("ONBOARDING");
    setContextState(null);
    setRoadmapState(null);
    setTodayState(null);
    setLogsState([]);
    setV2Stage("ONBOARDING");

    window.location.assign("/dashboard/coach-ia/v2");
  }

  function onOpenParcours() {
    setParcoursOpen(true);
  }

  // ✅ Anti-flash: render a neutral skeleton until booted.
  if (bootError) return <div className="p-6 text-yellow-200">Impossible de vérifier ton compte. <button onClick={() => window.location.reload()} className="underline">Réessayer</button></div>;
  if (!booted) {
    return (
      <div className="mx-auto mt-4 w-full max-w-6xl px-4 max-sm:max-w-none max-sm:px-0">
        <div className="mb-6 w-full max-w-none rounded-3xl border border-[#2a2416] bg-gradient-to-r from-[#0b0f16] to-[#0b1220] px-6 py-4 max-sm:rounded-none max-sm:border-x-0 max-sm:px-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <div className="text-4xl font-semibold text-yellow-400">
                Alex IA 🤖 Digital Coach
              </div>
              <div className="text-sm text-white/55">
                Workflow guidé · Instagram → Facebook → Pinterest · Objectif :
                ventes MMR/MLR.
              </div>
            </div>

            <div className="w-[320px] max-sm:w-full">
              <div className="rounded-2xl border border-[#2a2416] bg-black/15 p-3">
                <div className="text-xs text-white/50 mb-2">IA-Quotas</div>
                <div className="text-sm text-white/70">Chargement…</div>

                <div className="mt-3">
                  <a
                    href={systemePlansUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-yellow-500/25 bg-black/30 px-4 py-2 text-xs font-semibold text-yellow-200 hover:bg-black/45"
                  >
                    Voir les plans
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid w-full max-w-none grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="w-full max-w-none lg:col-span-4">
            <div className="w-full max-w-none rounded-3xl border border-[#2a2416] bg-[#0b0f16]/70 p-5 max-sm:rounded-none max-sm:border-x-0">
              <div className="h-6 w-40 rounded bg-white/5" />
              <div className="mt-4 space-y-3">
                <div className="h-16 rounded-2xl bg-white/5" />
                <div className="h-16 rounded-2xl bg-white/5" />
                <div className="h-16 rounded-2xl bg-white/5" />
                <div className="h-16 rounded-2xl bg-white/5" />
              </div>
            </div>
          </div>

          <div className="w-full max-w-none lg:col-span-5">
            <div className="w-full max-w-none rounded-3xl border border-[#2a2416] bg-[#0b0f16]/70 p-5 max-sm:rounded-none max-sm:border-x-0">
              <div className="h-8 w-56 rounded bg-white/5" />
              <div className="mt-3 h-4 w-72 rounded bg-white/5" />
              <div className="mt-6 grid grid-cols-2 gap-4">
                <div className="h-40 rounded-2xl bg-white/5" />
                <div className="h-40 rounded-2xl bg-white/5" />
              </div>
            </div>
          </div>

          <div className="w-full max-w-none lg:col-span-3">
            <div className="w-full max-w-none rounded-3xl border border-[#2a2416] bg-[#0b0f16]/70 p-5 max-sm:rounded-none max-sm:border-x-0">
              <div className="h-6 w-36 rounded bg-white/5" />
              <div className="mt-4 space-y-3">
                <div className="h-20 rounded-2xl bg-white/5" />
                <div className="h-20 rounded-2xl bg-white/5" />
                <div className="h-10 rounded-2xl bg-white/5" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-0 w-full max-w-6xl px-4 max-sm:max-w-none max-sm:px-0">
      <div className={stage === "ONBOARDING" ? "hidden" : undefined}>
      <section className="mb-6 rounded-3xl border border-yellow-400/25 bg-gradient-to-br from-[#252c38] via-[#151922] to-[#0b0f16] p-3 sm:p-7">
        <div className="rounded-2xl border border-yellow-400/25 bg-gradient-to-br from-[#202733] via-[#131820] to-[#17150e] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-widest text-yellow-300">Coach Alex IA — Ton copilote Business</p>
            <LGDBusinessStatus className="text-xs font-medium" />
          </div>
          <div className="mt-3 grid items-center gap-4 md:grid-cols-[1fr_180px]">
            <div>
              <h1 className="text-2xl font-extrabold leading-tight text-white sm:text-3xl">Ton ambition. <span className="text-yellow-400">Notre point de départ.</span></h1>
              <p className="mt-2 text-sm font-bold text-white">Je suis Alex, ton coach Business IA connecté à <span className="inline-flex items-center gap-1 align-middle"><svg aria-hidden="true" viewBox="0 0 24 24" width={18} height={18} fill="currentColor" className="inline-block shrink-0"><path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" /></svg><span>OpenAI</span> <span className="text-yellow-300">— GPT-6 Luna</span></span>.</p>
              <p className="mt-1 text-sm leading-relaxed text-white/80">Je ne suis pas un chatbot. Je suis ton copilote personnel pour construire, développer et concrétiser ton projet Business. Que tu partes de zéro ou que tu aies déjà une activité, je m’adapte à toi, à tes objectifs et à ton rythme.</p>
              
            </div>
            <div className="mx-auto w-28 md:w-full" aria-hidden="true">
              <svg viewBox="0 0 180 150" className="w-full" fill="none">
                <rect x="1" y="1" width="178" height="148" rx="20" fill="#0b202b"/>
                <path d="M90 31V16" stroke="#eab308" strokeWidth="3"/><circle cx="90" cy="13" r="6" fill="#ffd45c"/>
                <rect x="33" y="40" width="114" height="76" rx="32" fill="#263544" stroke="#d4a638" strokeWidth="3"/>
                <rect x="43" y="51" width="94" height="54" rx="23" fill="#09121b"/>
                <rect x="24" y="60" width="12" height="32" rx="6" fill="#d4a638"/><rect x="144" y="60" width="12" height="32" rx="6" fill="#d4a638"/>
                <circle cx="67" cy="74" r="9" fill="#ffcf39"/><circle cx="113" cy="74" r="9" fill="#ffcf39"/>
                <path d="M80 89Q90 99 100 89" stroke="#ffcf39" strokeWidth="3" strokeLinecap="round"/>
                <path d="M64 120H116L126 145H54Z" fill="#263544" stroke="#d4a638" strokeWidth="2"/><circle cx="90" cy="132" r="7" fill="#ffcf39"/>
              </svg>
            </div>
          </div>
          <div className="mt-4 border-t border-yellow-400/20 pt-4">
            <h2 className="mb-3 text-sm font-bold text-white">Les six engagements de Coach Alex</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { title: "Je te donne une direction", description: "Tu sais toujours quoi faire et pourquoi.", icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z M16 8l-2 6-6 2 2-6 6-2Z" },
              { title: "Je te fixe des objectifs réalisables", description: "Chaque action est adaptée à ton niveau et au temps dont tu disposes.", icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" },
              { title: "Je travaille avec toi", description: "Nous construisons ensemble les éléments de ton Business.", icon: "M2 8l4-4 5 3 3-2 8 6-4 7-5 2-7-5-4-7Z M8 10l4 4 3-2 4 4" },
              { title: "Je me souviens de ton travail", description: "Retrouve tes décisions et tes travaux enregistrés.", icon: "M12 4c-4-5-10 1-7 5-5 4-2 10 3 9 1 4 4 3 4 0V4Zm0 0c4-5 10 1 7 5 5 4 2 10-3 9-1 4-4 3-4 0" },
              { title: "Je vérifie ton avancement", description: "Notre objectif : valider des réalisations, pas de simples intentions.", icon: "M12 2l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6l9-4Z M8 12l3 3 5-6" },
              { title: "Je te pousse à avancer", description: "Je t’aide à dépasser tes blocages et à transformer tes intentions en réalisations.", icon: "M12 15l-3-3 M9 12c2-6 6-9 12-9 0 6-3 10-9 12l-3-3Z M9 12H5l-3 4h6 M12 15v4l-4 3v-6 M16 8h.01" },
            ].map(item => (
              <div key={item.title} className="rounded-xl border border-yellow-400/30 bg-gradient-to-br from-yellow-400/10 to-black/20 p-2.5 sm:p-3">
                <svg aria-hidden="true" viewBox="0 0 24 24" width={25} height={25} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="mb-2 text-yellow-400"><path d={item.icon}/></svg>
                <h3 className="text-sm font-bold text-yellow-300">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-white/80">{item.description}</p>
              </div>
            ))}
            </div>
          </div>
          <p className="mt-3 text-center text-sm font-medium text-white/85">Pas besoin d’être expert pour commencer. <span className="text-yellow-300">Ensemble, nous allons apprendre en faisant.</span></p>
        </div>
        <div className="mt-5 rounded-2xl border border-yellow-400/30 bg-black/20 p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-yellow-300">Mon projet Business</p>
          <h2 className="mt-2 break-words text-xl font-bold text-white">{businessProject?.customObjective || businessProject?.offerDescription || "Définis ton projet avec Alex"}</h2>
          {!businessProject && <p role="status" className="mt-2 text-sm text-yellow-200">Aucun projet Business officiel enregistré pour ce compte. Ton ancien parcours ne constitue pas un projet vérifié.</p>}
          {context?.timePerDay && <p className="mt-2 text-sm text-white/65">{businessProject?.businessResourcesV3?.dailyMinutes ?? context.timePerDay} minutes disponibles par jour</p>}
          {context && businessProject && <BusinessPilot key={"pilot:" + context.startedAtISO + ":" + accountKey} project={businessProject} scope={context.startedAtISO} minutes={Number(context.timePerDay)} disabled={!strategicLoaded || strategicBusy || Boolean(activeStrategic)} onSaved={project => {setBusinessProject(project); setStrategicPreview(null); setStrategicError("");}} />}
          {context && businessProject && <BusinessProgress key={"progress:" + context.startedAtISO + ":" + accountKey} scope={context.startedAtISO} offer={context.offerDescription} completed={completedStrategic} activeTitle={activeStrategic?.title} nextTitle={strategicPreview?.mission?.title} diagnostic={strategicPreview?.decision?.diagnostic} />} 
          {strategyEnabled && serverSynced && accountKey && context && businessProject && <StrategyAdvice key={["advice",accountKey,context.startedAtISO,context.offerDescription,businessProject.business_memory_v4?.revision,activeStrategic?.id,activeStrategic?.status].join(":")} location="coach" scope={context.startedAtISO} offer={context.offerDescription} accountKey={accountKey} />}
          {context && businessProject && <section id="alex-strategic-mission" className="mt-4 scroll-mt-4 rounded-2xl border border-yellow-400/30 bg-[#11151c] p-4">
            <h3 className="font-bold text-yellow-300">Mission stratégique IA Live</h3>
            <p className="mt-1 text-sm text-white/70">Analyse ton projet et tes acquis avant de proposer une action.</p>
            <button type="button" disabled={strategicBusy || !strategicLoaded || Boolean(activeStrategic)} onClick={() => {setStrategicPreview(null); void requestStrategic();}} className="mt-3 rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50">{strategicBusy ? <span role="status" className="inline-flex items-center gap-2"><span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border-2 border-black/25 border-t-black motion-safe:animate-spin" />Analyse en cours…</span> : "Analyser ma prochaine priorité"}</button>
            {strategicError && <p role="alert" className="mt-3 text-sm text-red-300">{strategicError}</p>}
            {activeStrategic && <div className="mt-4 space-y-3 rounded-xl border border-green-400/40 p-4 text-sm text-white/85">
              <p className="font-bold text-green-300">Mission du jour · IA Live active</p>
              <p className="text-lg font-bold text-white">{activeStrategic.title}</p>
              <p>{activeStrategic.objective}</p>
              <p>{activeStrategic.durationMinutes} min · {activeStrategic.module}</p>
              <p>{activeStrategic.brief}</p>
              <ol className="list-decimal space-y-1 pl-5">{(activeStrategic.actions || []).map((action: string, i: number) => <li key={i}>{action}</li>)}</ol>
              <p className="font-bold">Résultat attendu</p><p>{activeStrategic.expectedResult}</p>
              <p className="font-bold">Critères de validation</p>
              <ul className="list-disc pl-5">{(activeStrategic.validationCriteria || []).map((criterion: string, i: number) => <li key={i}>{criterion}</li>)}</ul>
              {activeStrategic.module === "coach" ? <button type="button" onClick={() => router.push("/dashboard/coach-ia/conversation?strategic=1")} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Exécuter ma mission avec Alex →</button> : ["lead_engine", "emailing"].includes(activeStrategic.module) ? <button type="button" onClick={() => router.push(activeStrategic.module === "lead_engine" ? "/dashboard/lead-engine?strategic=1" : "/dashboard/email-campaigns?strategic=1")} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">{activeStrategic.module === "lead_engine" ? "Exécuter avec Tunnel et Lead Magnet IA →" : "Exécuter avec Emailing IA →"}</button> : activeStrategic.module === "editor" ? <button type="button" onClick={() => router.push("/dashboard/automatisations/reseaux_sociaux/editor-intelligent?strategic=1")} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Exécuter avec Éditeur Intelligent →</button> : activeStrategic.module === "strategist" ? <button type="button" onClick={() => {setLiveStrategyOpen(true); window.requestAnimationFrame(() => document.getElementById("alex-scoped-strategist")?.scrollIntoView({behavior:"smooth"}));}} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Ouvrir Stratège IA Live →</button> : <p className="text-yellow-200">La passerelle vers ce module reste à intégrer.</p>}
              <DynamicMissionReview key={activeStrategic.project_scope + ":" + activeStrategic.id} mission={activeStrategic} onCompleted={() => {setActiveStrategic(null); setStrategicPreview(null); setStrategicError(""); setCompletedStrategic(true);}} />
              <p className="text-xs text-white/70">Ton parcours historique reste conservé. L'ouverture du module ne valide pas la mission.</p>
            </div>}
            {completedStrategic && !activeStrategic && <p role="status" className="mt-3 rounded-xl border border-green-400/40 p-3 text-green-300">Mission validée. Ton livrable est enregistré dans ta mémoire Business. Tu peux analyser ta prochaine priorité.</p>}
            {!activeStrategic && strategicPreview?.decision && <div className="mt-4 space-y-3 text-sm text-white/85">
              <p>{strategicPreview.decision.diagnostic}</p>
              <p className="font-bold text-white">{strategicPreview.decision.priority}</p>
              <p>{strategicPreview.decision.rationale}</p>
              {strategicPreview.confirmation_token && <div className="space-y-2">
                <label htmlFor="alex-strategic-answer">{strategicPreview.decision.confirmationQuestion}</label>
                <textarea id="alex-strategic-answer" value={strategicAnswer} onChange={e => setStrategicAnswer(e.target.value)} className="w-full rounded-xl border border-white/20 bg-black/30 p-3 text-white" />
                <button type="button" disabled={strategicBusy || !strategicAnswer.trim()} onClick={() => void requestStrategic({confirmation_token: strategicPreview.confirmation_token, answer: strategicAnswer.trim()})} className="rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50">Confirmer ma réponse</button>
              </div>}
              {strategicPreview.mission && <div className="rounded-xl border border-white/15 p-3 space-y-2">
                <p className="font-bold text-white">{strategicPreview.mission.title}</p>
                <p>{strategicPreview.mission.objective}</p>
                <p>{strategicPreview.mission.durationMinutes} min · {strategicPreview.mission.module}</p>
                <p>{strategicPreview.mission.brief}</p>
                {strategicPreview.activation_token && <button type="button" disabled={strategicBusy || !strategicLoaded} onClick={async () => { if (await confirmActivation({title: "Activer cette mission ?", message: "Cette mission devient ta priorité actuelle. Ton parcours historique reste conservé.", action: "Activer la mission"})) void requestStrategic({activation_token: strategicPreview.activation_token}); }} className="rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50">Activer cette mission</button>}
              </div>}
            </div>}
          </section>}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { title: "Conversation libre", description: "Échange avec Alex sur ton Business.", href: "/dashboard/coach-ia/conversation", icon: "💬" },
            { title: "FormAction 360°", description: "Explore les dix univers Business.", href: "/dashboard/formaction", icon: "🎓" },
            { title: "Mes livrables Business", description: "Retrouve et poursuis tes travaux.", href: "/dashboard/coach-ia/livrables", icon: "📁" },
          ].map(item => <a key={item.href} href={item.href} className="rounded-2xl border border-yellow-400/20 bg-[#11151c] p-4 transition hover:border-yellow-400/60"><span aria-hidden="true" className="text-xl">{item.icon}</span><h3 className="mt-2 font-bold text-white">{item.title}</h3><p className="mt-1 text-sm text-white/65">{item.description}</p><span className="mt-3 block text-sm font-semibold text-yellow-300">Accéder →</span></a>)}
          {process.env.NEXT_PUBLIC_LGD_ALEX_INTERTOOLS === "true" && context && businessProject && <a href="/dashboard/coach-ia/inter-tools" className="rounded-2xl border border-yellow-400/20 bg-[#11151c] p-4 transition hover:border-yellow-400/60"><span aria-hidden="true" className="text-xl">🛠️</span><h3 className="mt-2 font-bold text-white">Alex Inter-Outils</h3><p className="mt-1 text-sm text-white/65">Crée tes prompts experts et retrouve tes livrables Canva, Systeme.io et Stan Store.</p><span className="mt-3 block text-sm font-semibold text-yellow-300">Accéder →</span></a>}
          {process.env.NEXT_PUBLIC_LGD_ALEX_COMMANDS === "true" && <button type="button" aria-expanded={onDemandOpen} onClick={() => setOnDemandOpen(v => !v)} className="rounded-2xl border border-yellow-400/20 bg-[#11151c] p-4 text-left transition hover:border-yellow-400/60"><span aria-hidden="true" className="text-xl">✉️</span><h3 className="mt-2 font-bold text-white">Coach Alex à la demande</h3><p className="mt-1 text-sm text-white/65">Prépare ta campagne email à ton rythme.</p><span className="mt-3 block text-sm font-semibold text-yellow-300">{onDemandOpen ? "Fermer ↑" : "Accéder →"}</span></button>}
        </div>
      </section>
      {process.env.NEXT_PUBLIC_LGD_ALEX_COMMANDS === "true" && <div className={onDemandOpen ? "mb-6" : "hidden"}><AlexOnDemand /></div>}
      {/* Header */}
      <div className="mb-6 w-full max-w-none rounded-3xl border border-[#2a2416] bg-gradient-to-r from-[#0b0f16] to-[#0b1220] px-6 py-4 max-sm:rounded-none max-sm:border-x-0 max-sm:px-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-4xl font-semibold text-yellow-400">
             Mes ressources IA
            </div>
            <div className="text-sm text-white/55">
              Consulte ton quota et les outils disponibles.
            </div>
          </div>

          <div className="w-[320px] max-sm:w-full">
            <div className="rounded-2xl border border-[#2a2416] bg-black/15 p-3">
              <div className="text-xs text-white/50 mb-2">IA-Quotas</div>

              <div className="text-sm text-white/80">
                Plan :{" "}
                <span className="text-yellow-200 font-semibold">
                  {planLabel || "—"}
                </span>{" "}
                <span className="text-white/55">
                  ({new Intl.NumberFormat("fr-FR").format(planMonthlyLimit)}
                  /mois)
                </span>
              </div>

              <div className="mt-1 text-xs text-white/55">
                Quota / jour :{" "}
                {new Intl.NumberFormat("fr-FR").format(planDailySoft)}
              </div>

              <div className="mt-1 text-xs text-white/55">
                Restant :{" "}
                {new Intl.NumberFormat("fr-FR").format(remainingValue)}
              </div>

              <div className="mt-3">
                <a
                  href={systemePlansUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center rounded-xl border border-yellow-500/25 bg-black/30 px-4 py-2 text-xs font-semibold text-yellow-200 hover:bg-black/45"
                >
                  Voir les plans
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {process.env.NEXT_PUBLIC_LGD_ALEX_EMAIL_DRAFT === "true" && context && stage !== "ONBOARDING" && (
        <AlexEmailDraftPanel context={context} project={businessProject} />
      )}

      {cmoCoachBrief && (
        <div className="mb-6 w-full max-w-none rounded-3xl border border-yellow-500/25 bg-gradient-to-r from-yellow-500/10 via-[#0b0f16] to-yellow-500/10 p-5 shadow-[0_0_35px_rgba(234,179,8,0.08)] max-sm:rounded-none max-sm:border-x-0 max-sm:px-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-yellow-300/80">
                Mode CMO IA actif
              </div>
              <div className="mt-2 text-sm leading-6 text-white/75">
                {cmoCoachBrief}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSmartResume();
                setCommitOpen(true);
              }}
              className="inline-flex shrink-0 items-center justify-center rounded-2xl border border-yellow-400/40 bg-yellow-400 px-5 py-3 text-sm font-black text-black shadow-[0_0_22px_rgba(250,204,21,0.20)] transition hover:brightness-110"
            >
              Lancer la stratégie avec Alex
            </button>
          </div>
        </div>
      )}

      {context && today?.mission && canShowLiveStrategist && (
        <div id="alex-scoped-strategist" className="mb-6 w-full max-w-none rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-[#111827] via-[#080b10] to-[#050607] p-5 shadow-[0_0_35px_rgba(234,179,8,0.08)] max-sm:rounded-none max-sm:border-x-0 max-sm:px-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="max-w-3xl">
              <div className="text-xs font-black uppercase tracking-[0.24em] text-yellow-300/80">
                Alex Stratège IA Live Premium
              </div>
              <h2 className="mt-2 text-2xl font-black text-yellow-400">
                Analyse stratégique du jour
              </h2>
              <p className="mt-2 text-sm leading-6 text-white/65">
                {activeStrategic ? "Analyse de la mission active : " + activeStrategic.title : "Diagnostic, blocage réel, erreur à éviter et résultat attendu ce soir."}
              </p>

              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={toggleLiveStrategyOpen}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-yellow-500/30 bg-yellow-500/10 px-5 py-2 text-sm font-black text-yellow-100 transition hover:-translate-y-0.5 hover:bg-yellow-500/15 hover:text-yellow-200"
                  aria-expanded={liveStrategyOpen}
                >
                  <span className="text-base leading-none">
                    {liveStrategyOpen ? "▲" : "▼"}
                  </span>
                  <span>
                    {liveStrategyOpen ? "Fermer Stratège" : "Ouvrir Stratège"}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
              <div className="rounded-2xl border border-yellow-500/20 bg-black/25 px-4 py-2 text-xs font-bold text-yellow-100">
                {liveLoading
                  ? "Analyse en cours…"
                  : liveStrategy?.mode === "live"
                    ? "Mode IA Live"
                    : liveStrategy
                      ? "Mode fallback premium"
                      : "En attente de génération"}
              </div>
              <button
                type="button"
                onClick={() => {
                  setLiveStrategyOpen(true);
                  void refreshLiveStrategist({ force: Boolean(liveStrategy) });
                }}
                disabled={liveLoading || !serverSynced}
                className="rounded-2xl border border-yellow-500/30 bg-yellow-400 px-4 py-2 text-xs font-black text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {liveLoading ? "Génération…" : liveStrategy ? "Régénérer l’analyse" : "Générer l’analyse"}
              </button>
              {liveLastRefreshAtISO ? (
                <div className="rounded-2xl border border-yellow-500/10 bg-black/15 px-4 py-2 text-[11px] font-semibold text-white/45">
                  Mise à jour :{" "}
                  {new Date(liveLastRefreshAtISO).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </div>
              ) : null}
            </div>
          </div>

          <div
            className={[
              "grid transition-all duration-300 ease-out",
              (liveStrategyOpen || liveLoading)
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0",
            ].join(" ")}
          >
            <div className="overflow-hidden">
              {liveError && (
                <div className="mt-4 rounded-2xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-100">
                  {liveError}
                </div>
              )}

              {liveLoading ? (
                <div role="status" aria-live="polite" className="mt-5 flex flex-col items-center gap-3 rounded-2xl border border-yellow-500/20 bg-black/25 px-4 py-8 text-center">
                  <span aria-hidden="true" className="h-12 w-12 rounded-full border-[3px] border-yellow-400/20 border-t-yellow-300 border-r-yellow-400 motion-safe:animate-spin" />
                  <p className="text-base font-black text-yellow-300">Alex analyse ta stratégie…</p>
                  <p className="text-sm text-white/70">Préparation de ton analyse personnalisée et de ta mission premium.</p>
                </div>
              ) : liveStrategy ? (
                <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-4">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Diagnostic
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/78">
                      {liveStrategy.diagnostic}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-4">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Blocage réel
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/78">
                      {liveStrategy.realBlocker}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-4">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Résultat attendu
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/78">
                      {liveStrategy.expectedResult}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-7">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Mission premium
                    </div>
                    <h3 className="mt-2 text-lg font-black text-yellow-300">
                      {liveStrategy.title}
                    </h3>
                    <p className="mt-3 text-sm leading-6 text-white/80">
                      {liveStrategy.premiumMission}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-5">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Erreur à éviter
                    </div>
                    <p className="mt-2 text-sm leading-6 text-white/80">
                      {liveStrategy.mistakeToAvoid}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-yellow-500/15 bg-black/25 p-4 lg:col-span-12">
                    <div className="text-xs font-black uppercase tracking-[0.18em] text-yellow-300/70">
                      Actions à exécuter
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      {liveStrategy.actionSteps.map((step, index) => (
                        <div
                          key={`${index}-${step}`}
                          className="rounded-2xl border border-white/5 bg-white/[0.03] px-4 py-3 text-sm leading-6 text-white/78"
                        >
                          <span className="font-black text-yellow-300">
                            {index + 1}.
                          </span>{" "}
                          {step}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      </div>
      <div id="alex-guided-workspace" className="scroll-mt-24">
        {workspaceOpen && stage !== "ONBOARDING" && !cmoCoachBrief && <div className="mb-4 flex justify-end"><button type="button" onClick={() => setWorkspaceOpen(false)} className="rounded-xl border border-yellow-400/30 px-4 py-2 text-sm font-semibold text-yellow-300">Fermer le parcours ×</button></div>}

      {stage !== "ONBOARDING" && (workspaceOpen || cmoCoachBrief) && (
        <section className="mb-5 rounded-2xl border border-yellow-400/25 bg-[#11151c] p-4 text-center">
          <h2 className="text-lg font-bold text-white">La boucle permanente de réussite</h2>
          <svg viewBox="0 0 340 310" role="img" aria-label={cycleLabels.map((label, i) => label + " : " + (cycleStates[i] === "done" ? "terminé" : cycleStates[i] === "active" ? "en cours" : "à faire")).join(", ")} className="mx-auto mt-2 w-full max-w-[390px]">
            <defs>{[["done","#4ade80"],["active","#ffcc00"],["pending","#60646b"]].map(([key,color]) => <marker key={key} id={"alex-cycle-arrow-"+key} markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill={color}/></marker>)}</defs>
            {cycleLabels.map((label,i) => {
              const angle = (i*60-90)*Math.PI/180;
              const from = (i*60-90+20)*Math.PI/180;
              const to = (i*60-90+43)*Math.PI/180;
              const state = cycleStates[i];
              const color = state === "done" ? "#4ade80" : state === "active" ? "#ffcc00" : "#60646b";
              const fill = state === "done" ? "#103324" : state === "active" ? "#45370b" : "#151820";
              return <g key={label}><path d={`M ${170+108*Math.cos(from)} ${155+108*Math.sin(from)} A 108 108 0 0 1 ${170+108*Math.cos(to)} ${155+108*Math.sin(to)}`} stroke={color} strokeWidth="2" fill="none" markerEnd={`url(#alex-cycle-arrow-${state})`}/><g transform={`translate(${170+112*Math.cos(angle)},${155+112*Math.sin(angle)})`}>{state === "active" && <rect x="-51" y="-23" width="102" height="46" rx="11" fill="#ffcc00" opacity=".18" className="motion-safe:animate-pulse"/>}<rect x="-47" y="-19" width="94" height="38" rx="8" fill={fill} stroke={color} strokeWidth={state === "active" ? 2 : 1}/><text y="4" textAnchor="middle" fill={state === "pending" ? "#a0a4ad" : color} fontSize="11" fontWeight="bold">{label}</text></g></g>;
            })}
            <circle cx="170" cy="155" r="60" fill="#151820" stroke="#ffcc00" strokeWidth="2"/>
            <text x="170" y="143" fill="#ffcc00" fontSize="17" fontWeight="bold" textAnchor="middle">Coach Alex</text>
            <text x="170" y="161" fill="#fff" fontSize="12" textAnchor="middle">Business IA</text>
            <text x="170" y="180" fill={businessStatus.color} fontSize="9" textAnchor="middle">● {businessStatus.label}</text>
          </svg>
          <p className="text-sm text-white/70">Apprendre en faisant. Progresser en agissant.</p>
          <p className="mt-1 text-xs text-white/50">Étape actuelle : {cycleLabels[cycleActive]}{cycleReviewed && !cycleValidated ? " — résultat non validé, ajustement en cours" : ""}.</p>
          <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs"><span className="text-green-400">● Terminé</span><span className="text-yellow-300">● En cours</span><span className="text-white/50">● À faire</span></div>
        </section>
      )}

      <div className={stage === "ONBOARDING" ? "mx-auto w-full min-w-0 max-w-3xl pt-0 pb-4 sm:pb-6" : workspaceOpen || cmoCoachBrief ? "grid w-full max-w-none grid-cols-1 gap-6 lg:grid-cols-12" : "hidden"}>
        {/* LEFT */}
        <div className={stage === "ONBOARDING" ? "hidden" : "w-full max-w-none lg:col-span-4"}>
          <Stepper
            currentStage={stage}
            completedKeys={completedKeys}
            onGoStage={(s) => goStage(s)}
          />
        </div>

        {/* CENTER */}
        <div className={stage === "ONBOARDING" ? "w-full min-w-0" : "w-full max-w-none lg:col-span-5"}>
          <StageRenderer
            stage={stage}
            context={context}
            roadmap={roadmap}
            today={today}
            logs={effectiveLogs}
            businessProject={businessProject}
            onStartOnboarding={onStartOnboarding}
            onSubmitOnboarding={onSubmitOnboarding}
            onOpenPlan={onOpenPlan}
            onGoMission={onGoMission}
            onAskCommit={onAskCommit}
            onFinishCustomExecution={onFinishCustomExecution}
            missionIdentity={today && (context?.startedAtISO || roadmap?.createdAtISO) ? ["alex-v2", context?.startedAtISO || roadmap?.createdAtISO, today.weekIndex, today.dayIndex].join(":") : undefined}
            onFeedbackDone={onFeedbackDone}
            onFeedbackNotYet={onFeedbackNotYet}
            onSubmitFeedback={onSubmitFeedback}
            onGenerateNext={onGenerateNext}
            onOpenParcours={onOpenParcours}
            onAfterLiveMarketAnalysis={refreshQuota}
          />
        </div>

        {/* RIGHT */}
        <div className={stage === "ONBOARDING" ? "hidden" : "w-full max-w-none lg:col-span-3"}>
          <ActionPanel
            today={today}
            quota={{
              loading: quotaLoading,
              used,
              limit,
              remaining,
              planLabel,
            }}
            onOpenParcours={onOpenParcours}
            onResume={onSmartResume}
            onResetAlex={onResetAlex}
          />
        </div>
      </div>

      </div>

      {/* Modals */}
      {activationModal}
      <CommitModal
        open={commitOpen}
        today={today}
        onClose={() => setCommitOpen(false)}
        onCommit={() => {
          setCommitOpen(false);
          onCommit();
        }}
      />

      <ParcoursPanel
        open={parcoursOpen}
        onClose={() => setParcoursOpen(false)}
        roadmap={roadmap}
        today={today}
        logs={effectiveLogs}
      />
    </div>
  );
}


// S6.C.7.3 — local review preview, never a completion or profile write.
function DynamicMissionReview({ mission, onCompleted }: { mission: { id: string; project_scope: string }; onCompleted: () => void }) {
  const { confirm: confirmReview, modal: reviewModal } = useLGDConfirm();
  const [open, setOpen] = useState(false);
  const [deliverable, setDeliverable] = useState("");
  const [previewMode, setPreviewMode] = useState(true);
  const [hasOriginal, setHasOriginal] = useState(false);
  const draftKey = "lgd:strategic-review:v1:" + mission.project_scope + ":" + mission.id;
  const [draftStorage, setDraftStorage] = useState<"ready" | "unavailable" | "loading">("loading");
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(draftKey);
      setHasOriginal(!!sessionStorage.getItem(draftKey + ":original"));
      if (saved && saved.length <= 16000) { setDeliverable(saved); setOpen(true); }
      setResult(null);
      const cached = JSON.parse(sessionStorage.getItem(draftKey + ":evaluation") || "null");
      const authorization = getAuthHeaders().Authorization;
      if (authorization && cached?.authorization === authorization && cached.text === saved?.trim() && cached.result?.mission_id === mission.id && cached.result?.project_scope === mission.project_scope && cached.result?.source === "openai" && cached.result?.review_only === true && typeof cached.result.summary === "string" && Array.isArray(cached.result.checks)) {
        setResult(cached.result);
      }
      setDraftStorage("ready");
    } catch { setDraftStorage("unavailable"); }
  }, [draftKey]);
  function updateDeliverable(value: string) {
    setDeliverable(value); setResult(null); setError("");
    try { sessionStorage.removeItem(draftKey + ":evaluation"); } catch { /* unavailable */ }
    try {
      if (value) sessionStorage.setItem(draftKey, value);
      else sessionStorage.removeItem(draftKey);
      setDraftStorage("ready");
    } catch { setDraftStorage("unavailable"); }
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    eligible: boolean; summary: string; completion_token?: string;
    checks: { criterion: string; status: string; feedback: string; effective_criterion?: string; responsibility?: string }[];
    corrected_deliverable?: string; correction_completion_token?: string; correction_requires_adoption?: boolean; correction_adopted?: boolean;
    correction_status?: string; partial_correction_adopted?: boolean; partial_corrected_deliverable?: string;
    partial_correction_checks?: {criterion: string; status: string; feedback: string; effective_criterion?: string; responsibility?: string}[]; partial_correction_summary?: string;
  } | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(true);
  const [snapshotNotice, setSnapshotNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const authorization = getAuthHeaders().Authorization;
    let initial: string | null = null;
    let localEvaluation = false;
    try {
      initial = sessionStorage.getItem(draftKey);
      const cached = JSON.parse(sessionStorage.getItem(draftKey + ":evaluation") || "null");
      localEvaluation = !!authorization && cached?.authorization === authorization && cached.text === initial?.trim() && cached.result?.mission_id === mission.id && cached.result?.project_scope === mission.project_scope;
    } catch { /* Server recovery remains available. */ }
    setSnapshotLoading(true);
    setSnapshotNotice("");
    async function restoreSnapshot() {
      try {
        const base = apiBase();
        if (!base) throw new Error();
        const response = await fetch(`${base}/coach/strategic-mission/review-snapshot`, {
          credentials: "include", cache: "no-store", headers: getAuthHeaders(), signal: controller.signal
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted || getAuthHeaders().Authorization !== authorization) return;
        const snapshot = data.snapshot;
        if (!data.success || !snapshot) return;
        const review = snapshot.result;
        const text = snapshot.deliverable;
        if (typeof text !== "string" || !text.trim() || text.length > 16000 ||
            review?.mission_id !== mission.id || review?.project_scope !== mission.project_scope ||
            review?.source !== "openai" || review?.review_only !== true ||
            typeof review.eligible !== "boolean" || typeof review.summary !== "string" ||
            !Array.isArray(review.checks) || !review.checks.length ||
            !review.checks.every((c: any) => typeof c?.criterion === "string" && typeof c?.feedback === "string" && typeof c?.status === "string")) throw new Error();
        if (localEvaluation && !review.correction_adopted) return;
        if (initial?.trim() && initial.trim() !== text.trim() && !(review.correction_adopted && initial.trim() === snapshot.original_deliverable?.trim())) {
          setSnapshotNotice("Un brouillon local différent est conservé. La dernière évaluation serveur ne lui est pas appliquée.");
          return;
        }
        try {
          if (sessionStorage.getItem(draftKey) !== initial) return;
          if (review.correction_adopted && typeof snapshot.original_deliverable === "string") sessionStorage.setItem(draftKey + ":original", snapshot.original_deliverable);
          sessionStorage.setItem(draftKey, text);
          if (authorization) sessionStorage.setItem(draftKey + ":evaluation", JSON.stringify({authorization, text: text.trim(), result: review}));
          setDraftStorage("ready");
        } catch { setDraftStorage("unavailable"); }
        if (review.correction_adopted && typeof snapshot.original_deliverable === "string") setHasOriginal(true);
        setDeliverable(text); setResult(review); setOpen(true); setPreviewMode(true);
        setSnapshotNotice(snapshot.validation_expired ? "Évaluation restaurée gratuitement. Autorisation de validation expirée : renouvellement sécurisé à venir." : "Livrable et évaluation restaurés depuis LGD. Aucun token consommé.");
      } catch {
        if (!controller.signal.aborted) setSnapshotNotice("Restauration serveur indisponible. Ton brouillon local est conservé.");
      } finally {
        if (!controller.signal.aborted) setSnapshotLoading(false);
      }
    }
    void restoreSnapshot();
    return () => controller.abort();
  }, [draftKey, mission.id, mission.project_scope]);
  function saveEvaluation(value: NonNullable<typeof result>, text: string, authorization: string | undefined) {
    if (!authorization || getAuthHeaders().Authorization !== authorization) return;
    try { if (sessionStorage.getItem(draftKey)?.trim() === text.trim()) sessionStorage.setItem(draftKey + ":evaluation", JSON.stringify({authorization, text: text.trim(), result: value})); } catch { /* current result remains usable */ }
  }
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function submitReview() {
    if (snapshotLoading || inFlight.current || !deliverable.trim() || deliverable.length > 16000) return;
    if (/La réponse a atteint sa limite de longueur/i.test(deliverable)) { setError("Le livrable est incomplet. Termine le texte avec Alex avant de demander une évaluation."); return; }
    if (!(await confirmReview({title: "Évaluer ton travail ?", message: "Alex vérifiera ton livrable selon les critères de la mission. Cette évaluation est gratuite et ne valide pas définitivement la mission.", action: "Lancer l’évaluation"})) || !mounted.current || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setResult(null);
    const authorization = getAuthHeaders().Authorization;
    try { sessionStorage.removeItem(draftKey + ":evaluation"); } catch { /* unavailable */ }
    try {
      const base = apiBase();
      if (!base) throw new Error("API indisponible");
      const response = await fetch(`${base}/coach/strategic-mission/review`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: {...getAuthHeaders(), "Content-Type": "application/json"},
        body: JSON.stringify({mission_id: mission.id, deliverable: deliverable.trim()})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(response.status === 401 ? "Session expirée ou non reconnue. Copie ton brouillon avant de te reconnecter, puis réessaie." : response.status === 403 ? "Accès à cette mission refusé. Ton brouillon est conservé." : response.status === 402 ? "Quota IA insuffisant." :
          response.status === 409 || data.error === "mission_context_changed" ? "La mission a changé. Recharge la page." :
          typeof data.detail === "string" ? data.detail : `Évaluation indisponible (HTTP ${response.status}${typeof data.error === "string" ? " · " + data.error : ""}). Ton texte est conservé.`);
      }
      if (data.mission_id !== mission.id || data.project_scope !== mission.project_scope ||
          data.review_only !== true || data.source !== "openai" || typeof data.eligible !== "boolean" ||
          typeof data.summary !== "string" || !Array.isArray(data.checks) || !data.checks.length ||
          !data.checks.every((c: any) => typeof c?.criterion === "string" && typeof c?.feedback === "string" && typeof c?.status === "string")) {
        throw new Error("Résultat non concordant. Recharge la page.");
      }
      saveEvaluation(data, deliverable, authorization);
      if (mounted.current && getAuthHeaders().Authorization === authorization) setResult(data);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Erreur de connexion");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function adoptCorrection() {
    if (busy || snapshotLoading || inFlight.current || !result) return;
    const partial = result.correction_status === "partial_preview" && !result.partial_correction_adopted;
    const corrected = partial ? result.partial_corrected_deliverable : result.corrected_deliverable;
    if (!corrected || corrected.length > 16000 || (partial ? !result.partial_correction_checks?.length : (!result.correction_requires_adoption || !result.correction_completion_token))) return;
    const original = deliverable;
    const authorization = getAuthHeaders().Authorization;
    if (!authorization) { setError("Session non reconnue."); return; }
    inFlight.current = true; setBusy(true); setError("");
    try {
      const base = apiBase();
      if (!base) throw new Error("API indisponible");
      const response = await fetch(`${base}/coach/strategic-mission/adopt-correction`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: {...getAuthHeaders(), "Content-Type": "application/json"},
        body: JSON.stringify({mission_id: mission.id, deliverable: corrected, confirm: true})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success || data.correction_adopted !== true ||
          data.mission_id !== mission.id || data.project_scope !== mission.project_scope)
        throw new Error(typeof data.detail === "string" ? data.detail : "Adoption non confirmée. Ton original est conservé.");
      if (!mounted.current || getAuthHeaders().Authorization !== authorization) return;
      if (partial && (data.partial_correction_adopted !== true || data.eligible !== false)) throw new Error("Adoption partielle non confirmée.");
      const adopted = partial ? {...result, eligible: false, completion_token: undefined, correction_completion_token: undefined, correction_requires_adoption: false, correction_adopted: true, partial_correction_adopted: true, corrected_deliverable: corrected, checks: result.partial_correction_checks!, summary: result.partial_correction_summary || ""} : {...result, eligible: true, completion_token: result.correction_completion_token, correction_requires_adoption: false, correction_adopted: true};
      try {
        sessionStorage.setItem(draftKey + ":original", original);
        sessionStorage.setItem(draftKey, corrected);
        setDraftStorage("ready");
      } catch { setDraftStorage("unavailable"); }
      setHasOriginal(true); setDeliverable(corrected); setPreviewMode(true);
      saveEvaluation(adopted, corrected, authorization);
      setResult(adopted);
      setSnapshotNotice("Correction adoptée et sauvegardée dans LGD. Aucun token consommé.");
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Adoption indisponible. Ton original est conservé.");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function restoreOriginal() {
    if (busy || !hasOriginal) return;
    if (!(await confirmReview({title: "Restaurer le livrable original ?", message: "La validation de la version corrigée sera annulée. Ton original sera restauré.", action: "Restaurer"})) || !mounted.current || inFlight.current) return;
    try {
      const original = sessionStorage.getItem(draftKey + ":original");
      if (!original) throw new Error();
      sessionStorage.setItem(draftKey, original);
      sessionStorage.removeItem(draftKey + ":lead-return");
      sessionStorage.removeItem(draftKey + ":evaluation");
      setDeliverable(original); setResult(null); setPreviewMode(true); setError("");
    } catch { setError("Restauration impossible. Ton texte actuel est conservé."); }
  }

  function returnCorrectionToLead() {
    if (busy || snapshotLoading || !result?.correction_adopted || (!result.partial_correction_adopted && !result.eligible) || result.correction_requires_adoption || deliverable !== result.corrected_deliverable) return;
    try {
      const authorization = getAuthHeaders().Authorization;
      if (!authorization) throw new Error("Session non reconnue.");
      sessionStorage.setItem(draftKey + ":lead-return", JSON.stringify({text: deliverable, authorization, scope: mission.project_scope, id: mission.id}));
      window.location.assign("/dashboard/lead-engine?strategic=1&correction=1");
    } catch { setError("Retour impossible. Ton livrable reste conservé."); }
  }

  async function completeReview() {
    if (inFlight.current || !result?.eligible || !result.completion_token) return;
    if (!(await confirmReview({title: "Valider définitivement ta mission ?", message: "Ton livrable sera enregistré dans ta mémoire Business et la mission sera terminée. Aucun nouvel appel IA n’est nécessaire.", action: "Valider et enregistrer"})) || !mounted.current || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const base = apiBase();
      if (!base) throw new Error("API indisponible");
      const response = await fetch(`${base}/coach/strategic-mission/complete`, {
        method: "POST", credentials: "include", cache: "no-store",
        headers: {...getAuthHeaders(), "Content-Type": "application/json"},
        body: JSON.stringify({mission_id: mission.id, deliverable: deliverable.trim(), completion_token: result.completion_token, confirm: true})
      });
      const data = await response.json();
      if (!response.ok || !data.success || data.mission?.id !== mission.id ||
          data.mission?.project_scope !== mission.project_scope || data.mission?.status !== "completed")
        throw new Error(typeof data.detail === "string" ? data.detail : "Validation non confirmée. Ton texte est conservé.");
      try { sessionStorage.removeItem(draftKey); sessionStorage.removeItem(draftKey + ":evaluation"); } catch { /* Completion is already confirmed by the server. */ }
      if (mounted.current) onCompleted();
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Erreur de connexion");
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return <section className="mt-4 space-y-3 rounded-xl border border-yellow-400/30 bg-black/20 p-3 sm:p-4">
    {reviewModal}
    {snapshotLoading && <p role="status" className="text-sm text-yellow-300">Récupération du travail sauvegardé…</p>}
    {snapshotNotice && <p role="status" className="text-sm text-yellow-200">{snapshotNotice}</p>}
    <button type="button" aria-expanded={open} aria-controls="alex-dynamic-review" disabled={busy}
      onClick={() => setOpen(v => !v)} className="w-full rounded-xl border border-yellow-400/60 px-4 py-3 font-bold text-yellow-300 sm:w-auto disabled:opacity-50">
      {open ? "Masquer la zone de soumission" : "Soumettre mon travail à Alex"}
    </button>
    {open && <div id="alex-dynamic-review" className="space-y-3">
      <label htmlFor="alex-review-deliverable" className="block font-bold text-white">Ton travail réalisé</label>
      <p className="text-white/70">Transmets ton livrable depuis Alex ou ajoute ton propre travail ici. Relis et modifie le contenu avant de demander son évaluation.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Présentation du livrable">
        <button type="button" aria-pressed={!previewMode} onClick={() => setPreviewMode(false)} className={`rounded-lg border px-4 py-2 font-semibold ${!previewMode ? "border-yellow-400 bg-yellow-400/10 text-yellow-300" : "border-white/20 text-white/70"}`}>Modifier le texte</button>
        <button type="button" aria-pressed={previewMode} onClick={() => setPreviewMode(true)} className={`rounded-lg border px-4 py-2 font-semibold ${previewMode ? "border-yellow-400 bg-yellow-400/10 text-yellow-300" : "border-white/20 text-white/70"}`}>Aperçu du livrable</button>
      </div>
      {previewMode ? <div className="max-h-[65vh] min-w-0 space-y-3 overflow-auto break-words rounded-xl border border-white/20 bg-black/40 p-4 text-base leading-7 text-white [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_h1]:font-bold [&_h2]:font-bold [&_h3]:font-bold [&_h1]:text-yellow-300 [&_h2]:text-yellow-200 [&_h3]:text-yellow-200 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_p]:whitespace-pre-line [&_table]:w-full [&_td]:border [&_td]:border-white/20 [&_td]:p-2 [&_th]:p-2 [&_pre]:overflow-auto">
        {deliverable.trim() ? <Markdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img"]} components={{a: ({children}) => <span className="text-yellow-200">{children}</span>}}>{deliverable}</Markdown> : <p className="text-white/60">Aucun livrable à afficher.</p>}
      </div> :
      <textarea id="alex-review-deliverable" rows={10} maxLength={16000} disabled={busy || snapshotLoading}
        value={deliverable} onChange={e => updateDeliverable(e.target.value)}
        placeholder="Ton livrable à relire ou à compléter…"
        className="w-full min-w-0 rounded-xl border border-white/20 bg-black/40 p-3 text-base text-white" />}
      <p className="text-xs text-white/60">{deliverable.length} / 16 000 caractères · {draftStorage === "ready" ? "Brouillon conservé dans cet onglet après rechargement." : draftStorage === "loading" ? "Chargement du brouillon…" : "Sauvegarde locale indisponible : conserve une copie de ton texte."}</p>
      <button type="button" disabled={busy || snapshotLoading || !deliverable.trim()} onClick={() => void submitReview()}
        className="w-full rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black disabled:opacity-50 sm:w-auto">
        {busy ? "Alex évalue ton travail…" : result ? "Réévaluer mon travail" : "Faire évaluer mon travail"}
      </button>
      {busy && <div role="status" className="flex items-center gap-3 text-yellow-300"><span aria-hidden="true" className="h-5 w-5 animate-spin rounded-full border-2 border-yellow-400/30 border-t-yellow-400"/> Contrôle qualité LGD en cours : analyse, correction si possible et réévaluation. Aucun token débité.</div>}
      {hasOriginal && <button type="button" disabled={busy} onClick={() => void restoreOriginal()} className="rounded-xl border border-yellow-400/40 px-4 py-3 text-yellow-200">Restaurer le livrable original</button>}
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {result && <div aria-live="polite" className="space-y-3 rounded-xl border border-white/20 p-3">
        <h4 className="font-bold text-white">Évaluation IA Live</h4>
        <p className={result.eligible || result.correction_requires_adoption ? "font-bold text-green-300" : "font-bold text-yellow-300"}>{result.correction_requires_adoption ? "Correction conforme — adoption nécessaire" : result.eligible ? "Travail éligible à la validation" : "Travail à compléter ou à vérifier"}</p>
        {result.checks.map((check, i) => <div key={i} className="space-y-1 rounded-lg border border-white/15 p-3">
          <p className="font-semibold text-white">{check.effective_criterion || check.criterion}</p>
          <p className={check.status === "met" ? "text-green-300" : "text-yellow-300"}>{check.status === "met" ? "Satisfait" : check.responsibility === "lgd_correction" ? "Correction à la charge de LGD" : check.responsibility === "missing_information" ? "Information indispensable manquante" : check.status === "unmet" ? "À corriger" : "À vérifier"}</p>
          <p className="whitespace-pre-wrap break-words">{check.feedback}</p>
        </div>)}
        <p className="font-bold text-white">Conseils d’Alex</p>
        <p className="whitespace-pre-wrap break-words">{result.summary}</p>
        <p className="text-xs text-yellow-200">Ta mission reste active jusqu’à ta confirmation définitive.</p>
        {result.correction_requires_adoption && result.corrected_deliverable && result.correction_completion_token && <div className="space-y-3 rounded-xl border border-yellow-400/40 p-3"><p className="font-bold text-yellow-300">LGD a corrigé et réévalué ton livrable gratuitement.</p><div className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-words text-white">{result.corrected_deliverable}</div><button type="button" disabled={busy} onClick={adoptCorrection} className="w-full rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">Adopter la version corrigée</button></div>}
        {result.correction_status === "partial_preview" && !result.partial_correction_adopted && result.partial_corrected_deliverable && <div className="space-y-3 rounded-xl border border-yellow-400/40 p-3"><p className="font-bold text-yellow-300">Correction partielle gratuite — mission à compléter</p>{result.partial_correction_checks?.map((check,i)=><div key={i} className="rounded-lg border border-white/15 p-2"><p className="font-semibold">{check.effective_criterion || check.criterion}</p><p className={check.status === "met" ? "text-green-300" : "text-yellow-300"}>{check.status === "met" ? "Satisfait" : "Reste à compléter ou vérifier"}</p><p>{check.feedback}</p></div>)}<div className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-words">{result.partial_corrected_deliverable}</div><button type="button" disabled={busy || snapshotLoading} onClick={()=>void adoptCorrection()} className="w-full rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">{busy ? "Enregistrement…" : "Adopter la correction partielle"}</button></div>}
        {result.partial_correction_adopted && <p className="text-yellow-300">Correction partielle sauvegardée. Complète les critères restants avant validation.</p>}
        {result.correction_adopted && (result.partial_correction_adopted || result.eligible) && !result.correction_requires_adoption && deliverable === result.corrected_deliverable && <button type="button" disabled={busy} onClick={returnCorrectionToLead} className="w-full rounded-xl border border-yellow-400/60 px-4 py-3 font-bold text-yellow-300">Retourner la correction dans Lead Engine</button>}
        {result.eligible && result.completion_token && <button type="button" disabled={busy} onClick={() => void completeReview()} className="w-full rounded-xl bg-green-400 px-4 py-3 font-bold text-black disabled:opacity-50 sm:w-auto">Valider ma mission</button>}
      </div>}
    </div>}
  </section>;
}

 
function BusinessProgress({scope, offer, completed, activeTitle, nextTitle, diagnostic}: {scope: string; offer: string; completed: boolean; activeTitle?: string; nextTitle?: string; diagnostic?: string}) {
  const [state, setState] = useState<{rows: {id: string; title: string; date: string}[]; status: "loading" | "ready" | "error"}>({rows: [], status: "loading"});
  useEffect(() => {
    const controller = new AbortController();
    setState({rows: [], status: "loading"});
    async function load() {
      try {
        const base = apiBase();
        if (!base) throw new Error("API indisponible");
        const response = await fetch(base + "/coach-profile", {credentials: "include", headers: getAuthHeaders(), cache: "no-store", signal: controller.signal});
        if (!response.ok) throw new Error("Profil indisponible");
        const {profile} = await response.json();
        const project = profile?.alex_business_project;
        if (!scope || !offer || profile?.coach_v2?.context?.startedAtISO !== scope || profile?.coach_v2?.context?.offerDescription !== offer || project?.offerDescription !== offer) throw new Error("Projet non concordant");
        const records = project.business_memory_v4?.deliverables || {};
        const results = project.business_memory_v4?.mission_results || {};
        const rows: {id: string; title: string; date: string}[] = [];
        for (const [id, raw] of Object.entries(records)) {
          const v = raw as Record<string, unknown> | null;
          if (!v || v.source !== "dynamic_mission_review" || v.status !== "accepted" || v.project_scope !== scope || results[id]?.status !== "completed" || results[id]?.project_scope !== scope || results[id]?.deliverable_key !== id || typeof v.title !== "string" || typeof v.content !== "string" || !v.content.trim()) continue;
          rows.push({id, title: v.title, date: typeof v.recorded_at === "string" ? v.recorded_at : ""});
        }
        if (!controller.signal.aborted) setState({rows: rows.sort((a,b) => b.date.localeCompare(a.date)), status: "ready"});
      } catch { if (!controller.signal.aborted) setState({rows: [], status: "error"}); }
    }
    void load();
    return () => controller.abort();
  }, [scope, offer, completed]);
  return <section className="mt-4 rounded-2xl border border-yellow-400/25 bg-[#11151c] p-4 text-sm">
    <h3 className="font-bold text-yellow-300">Ma progression Business</h3>
    <p className="mt-1 text-white/70">Tes acquis réels, sans calendrier imposé.</p>
    {state.status === "loading" ? <p role="status" className="mt-3 text-white/70">Lecture de tes acquis…</p> : state.status === "error" ? <p role="status" className="mt-3 text-yellow-200">Acquis indisponibles. Recharge la page pour les consulter.</p> : <div className="mt-3">
      <p className="text-2xl font-bold text-green-300">{state.rows.length}</p>
      <p className="text-white/75">Livrable(s) IA Live validé(s) pour ce projet</p>
      {state.rows.length > 0 && <details className="mt-3"><summary className="cursor-pointer text-yellow-200">Voir mes acquis validés</summary><ul className="mt-2 space-y-2">{state.rows.map(row => <li key={row.id} className="rounded-lg border border-white/10 p-2 text-white/85">✓ {row.title}</li>)}</ul></details>}
    </div>}
    <div className="mt-3 border-t border-white/10 pt-3">
      <p className="font-semibold text-white">{activeTitle ? "Priorité active" : nextTitle ? "Prochaine priorité proposée" : "Prochaine étape"}</p>
      <p className="mt-1 text-yellow-200">{activeTitle || nextTitle || "À déterminer lors de la prochaine analyse IA Live."}</p>
      {!activeTitle && diagnostic && <p className="mt-2 text-white/75">{diagnostic}</p>}
      <p className="mt-2 text-xs text-white/60">Un livrable validé ne signifie pas que le produit entier est terminé ou prêt à vendre.</p>
    </div>
    <a href="/dashboard/coach-ia/livrables" className="mt-3 inline-block rounded-xl border border-yellow-400/40 px-4 py-2 font-semibold text-yellow-200">Consulter mes livrables Business →</a>
  </section>;
}


function BusinessPilot({project, scope, minutes, disabled, onSaved}: {project: FormActionBusinessProject; scope: string; minutes: number; disabled: boolean; onSaved: (p: FormActionBusinessProject) => void}) {
  const [open, setOpen] = useState(false);
  const [savedResources, setSavedResources] = useState<PilotResources | null>(null);
  const successDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (savedResources && successDialog.current && !successDialog.current.open) successDialog.current.showModal();
  }, [savedResources]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [draft, setDraft] = useState<Record<string,string>>({});
  function begin() {
    const r: Partial<PilotResources> = project.businessResourcesV3 ?? {};
    setDraft({dailyMinutes:String(r.dailyMinutes ?? minutes ?? 30), monthlyTargetEUR:String(r.monthlyTargetEUR ?? ""), priceEUR:String(r.priceEUR ?? ""), maturity:r.maturity ?? "", modelDetails:r.modelDetails ?? "", emailCount:String(r.emailAudience?.contactCount ?? ""), emailPermission:r.emailAudience?.marketingPermission ?? "", assets:(r.assets ?? []).join("\n"), blockers:(r.blockers ?? []).join("\n")});
    setMessage(""); setError(false); setOpen(true);
  }
  async function save() {
    if (busy || disabled) return;
    setBusy(true); setMessage(""); setError(false);
    try {
      const optionalNumber = (key:string) => draft[key].trim() === "" ? null : Number(draft[key]);
      const list = (key:string) => draft[key].split("\n").map(v=>v.trim()).filter(Boolean);
      const base = apiBase();
      if (!base) throw new Error("API indisponible");
      const res = await fetch(base + "/coach-profile/business-project/pilot", {method:"PATCH", credentials:"include", headers:{"Content-Type":"application/json", ...getAuthHeaders()}, body:JSON.stringify({scope, revision:project.business_memory_v4?.revision ?? 0, dailyMinutes:Number(draft.dailyMinutes), monthlyTargetEUR:optionalNumber("monthlyTargetEUR"), priceEUR:optionalNumber("priceEUR"), maturity:draft.maturity, modelDetails:draft.modelDetails, emailCount:optionalNumber("emailCount"), emailPermission:draft.emailPermission, assets:list("assets"), blockers:list("blockers")})});
      if (!res.ok) throw new Error(res.status === 409 ? "Projet modifié ou mission active. Recharge la page avant de réessayer." : "Sauvegarde refusée (HTTP " + res.status + "). Vérifie les paramètres.");
      const data = await res.json();
      const saved = data.alex_business_project as FormActionBusinessProject;
      if (!saved || saved.offerDescription !== project.offerDescription || saved.business_memory_v4?.revision !== (project.business_memory_v4?.revision ?? 0)+1) throw new Error("Sauvegarde non confirmée. Recharge la page.");
      onSaved(saved); setOpen(false); setMessage("Paramètres enregistrés. La prochaine analyse utilisera tes nouvelles données.");
      if (saved.businessResourcesV3) setSavedResources(saved.businessResourcesV3);
    } catch(e) {setError(true); setMessage(e instanceof Error ? e.message : "Sauvegarde indisponible.");}
    finally {setBusy(false);}
  }
  const cls="mt-1 w-full rounded-lg border border-white/20 bg-black/40 p-3 text-white";
  const fields = [{key:"dailyMinutes",label:"Minutes disponibles par jour",numeric:true},{key:"monthlyTargetEUR",label:"Objectif mensuel (€)",numeric:true},{key:"priceEUR",label:"Prix de l’offre (€)",numeric:true},{key:"emailCount",label:"Nombre de contacts email",numeric:true}];
  return <section className="mt-4 rounded-xl border border-yellow-400/25 p-4">
    <h3 className="font-bold text-yellow-300">Centre de pilotage Business</h3>
    <p className="mt-1 text-sm text-white/70">Actualise tes ressources et tes objectifs sans recommencer ton parcours.</p>
    {!open && <button type="button" disabled={disabled} onClick={begin} className="mt-3 rounded-lg border border-yellow-400/60 px-4 py-2 font-semibold text-yellow-300 disabled:opacity-50">Modifier mes paramètres</button>}
    {disabled && <p className="mt-2 text-xs text-white/60">Modification disponible hors mission active et hors analyse.</p>}
    {open && <form className="mt-4 space-y-4" onSubmit={e=>{e.preventDefault(); void save();}}>
      <fieldset disabled={busy || disabled} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">{fields.map(f=><label key={f.key} className="text-sm text-white/85">{f.label}<input className={cls} type="number" min={f.key==="dailyMinutes"?1:0} max={f.key==="dailyMinutes"?1440:100000000} step={f.key==="priceEUR"||f.key==="monthlyTargetEUR"?"0.01":"1"} required={f.key==="dailyMinutes"} value={draft[f.key] ?? ""} onChange={e=>setDraft(d=>({...d,[f.key]:e.target.value}))}/></label>)}</div>
      <label className="block text-sm">Situation actuelle<select className={cls} value={draft.maturity} onChange={e=>setDraft(d=>({...d,maturity:e.target.value}))}>{Array.from(new Set(["","Idée à définir","Création en cours","Offre prête à vendre","Activité avec des ventes",draft.maturity])).map(v=><option key={v} value={v}>{v||"Non renseignée"}</option>)}</select></label>
      <label className="block text-sm">Autorisation marketing<select className={cls} value={draft.emailPermission} onChange={e=>setDraft(d=>({...d,emailPermission:e.target.value}))}>{Array.from(new Set(["","Oui","Non","Je ne sais pas",draft.emailPermission])).map(v=><option key={v} value={v}>{v||"Non renseignée"}</option>)}</select></label>
      { [{key:"modelDetails",label:"Précisions sur ton modèle économique"},{key:"assets",label:"Ressources disponibles (une par ligne)"},{key:"blockers",label:"Blocages actuels (un par ligne)"}].map(f=><label key={f.key} className="block text-sm">{f.label}<textarea rows={3} className={cls} maxLength={2000} value={draft[f.key] ?? ""} onChange={e=>setDraft(d=>({...d,[f.key]:e.target.value}))}/></label>)}
      <p className="text-xs text-white/60">Ton offre, ton client idéal et tes livrables restent inchangés. Aucun appel IA lors de la sauvegarde.</p>
      <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setOpen(false)} className="rounded-lg border border-white/20 px-4 py-2">Annuler</button><button type="submit" className="rounded-lg bg-yellow-400 px-4 py-2 font-bold text-black">{busy?"Enregistrement…":"Enregistrer mes modifications"}</button></div>
      </fieldset>
    </form>}
    {savedResources && <dialog ref={successDialog} aria-label="Paramètres enregistrés" onClose={()=>setSavedResources(null)} className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-yellow-400/40 bg-[#151922] p-5 text-white shadow-2xl backdrop:bg-black/80 sm:p-7">
      <p className="mb-2 text-xs font-bold uppercase tracking-widest text-yellow-400">Coach Alex · Centre de pilotage</p>
      <h2 className="text-xl font-bold text-green-300">✓ Paramètres enregistrés</h2>
      <p className="mt-3 text-sm text-white/80">Tes modifications ont été enregistrées avec succès.</p>
      <dl className="my-4 space-y-3 border-y border-white/10 py-4 text-sm">
        <div className="flex justify-between gap-3"><dt>Temps disponible</dt><dd className="font-bold">{savedResources.dailyMinutes ?? "—"} min/jour</dd></div>
        <div className="flex justify-between gap-3"><dt>Objectif mensuel</dt><dd className="font-bold">{savedResources.monthlyTargetEUR == null ? "Non renseigné" : savedResources.monthlyTargetEUR.toLocaleString("fr-FR")+" €"}</dd></div>
        <div className="flex justify-between gap-3"><dt>Contacts email</dt><dd className="font-bold">{savedResources.emailAudience?.contactCount?.toLocaleString("fr-FR") ?? "Non renseigné"}</dd></div>
      </dl>
      <p className="text-sm text-green-300">Tes acquis Business restent conservés.</p>
      <p className="mt-2 text-sm text-white/70">Alex tiendra compte de tes nouveaux paramètres lors de sa prochaine analyse stratégique.</p>
      <button type="button" autoFocus onClick={()=>successDialog.current?.close()} className="mt-5 min-h-12 w-full rounded-xl bg-yellow-400 px-4 py-3 font-bold text-black">Compris</button>
    </dialog>}
    {message && <p role={error?"alert":"status"} className={"mt-3 text-sm "+(error?"text-red-300":"text-green-300")}>{message}</p>}
  </section>;
}
