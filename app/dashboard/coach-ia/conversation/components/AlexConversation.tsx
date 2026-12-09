"use client";

import { formActionUniverses } from "../../../formaction/catalog";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type FormEvent } from "react";
import Link from "next/link";
import { useLGDConfirm } from "../../components/useLGDConfirm";
import Markdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  getAlexChatError,
  MAX_USER_MESSAGE,
  normalizeStoredConversation,
  type AlexChatTurn,
} from "../lib/alexConversation";

const SUGGESTIONS = [
  "Je débute : comment choisir une idée de business adaptée à mes compétences ?",
  "Analyse mon offre et aide-moi à identifier le principal blocage.",
  "Quelle est l'action la plus utile pour trouver mes premiers clients ?",
  "Aide-moi à clarifier ma cible et ma promesse commerciale.",
] as const;

function AlexUserMessage({ content }: { content: string }) {
  const marker = "\n\n--- Livrable enregistré ---\n";
  const index = content.indexOf(marker);
  if (!content.startsWith("FormAction 360° — ") || index < 0 || !content.slice(index + marker.length).trim()) return <>{content}</>;
  const request = content.slice(0, index);
  const document = content.slice(index + marker.length);
  const title = request.split(". Reprends ce travail")[0].replace(/^FormAction 360° — /, "");
  return <div className="space-y-3">
    <p className="font-semibold">Reprise du livrable Business</p>
    <p className="text-sm">{title}</p>
    <details className="rounded-xl border border-black/20 bg-black/5 p-3">
      <summary className="cursor-pointer text-xs font-bold">Consulter le document transmis</summary>
      <div className="mt-3 whitespace-pre-wrap break-words border-t border-black/15 pt-3 text-xs leading-5">{document}</div>
    </details>
    <details className="text-xs">
      <summary className="cursor-pointer font-semibold">Voir la demande complète</summary>
      <p className="mt-2 whitespace-pre-wrap break-words">{request}</p>
    </details>
  </div>;
}

function formActionRequest(turns: AlexChatTurn[], id: string) {
  const index = turns.findIndex(turn => turn.id === id);
  return turns.slice(0, index).reverse().find(turn => turn.role === "user")?.content || "";
}

// Separate publication copy from explicit editorial notes, without another AI call.
function preparePostCopy(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const kept: string[] = [];
  for (const line of lines) {
    const plain = line.trim().replace(/^#{1,6}\s+/, "").replace(/^[*_]+|[*_]+$/g, "").trim();
    if (/^(?:conseils?(?: de coach alex| de publication)?|notes?(?: de publication| pour toi)?|recommandations?|avant de publier|à vérifier avant publication|instructions? de publication)\s*[:：]?\s*$/i.test(plain)) break;
    if (/^(?:à publier (?:lorsque|quand|une fois|seulement)|avant de publier[, :]|conseil(?: de coach alex)?\s*:|note(?: pour toi)?\s*:|recommandation\s*:)/i.test(plain)) continue;
    if (/^#{1,6}\s+(?:post|publication)\b/i.test(line.trim())) continue;
    kept.push(line);
  }
  return kept.join("\n").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*\n]+)\*/g, "$1").replace(/_([^_\n]+)_/g, "$1").trim();
}

function AlexFormattedMessage({ content }: { content: string }) {
  return (
    <div className="min-w-0 space-y-3 whitespace-normal break-words text-[15px] leading-7 sm:text-base">
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={["img"]}
        urlTransform={(url) => {
          const safe = defaultUrlTransform(url);
          return /^(https?:\/\/|mailto:)/i.test(safe) ? safe : "";
        }}
        components={{
          h1: ({ children }) => <h2 className="mt-5 text-xl font-bold leading-snug text-yellow-300 sm:text-2xl">{children}</h2>,
          h2: ({ children }) => <h3 className="mt-4 text-lg font-bold leading-snug text-yellow-200 sm:text-xl">{children}</h3>,
          h3: ({ children }) => <h4 className="mt-3 text-base font-bold text-yellow-200 sm:text-lg">{children}</h4>,
          h4: ({ children }) => <h5 className="font-semibold text-yellow-100">{children}</h5>,
          h5: ({ children }) => <h6 className="font-semibold text-yellow-100">{children}</h6>,
          h6: ({ children }) => <h6 className="font-medium text-yellow-100">{children}</h6>,
          p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-yellow-100">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          ul: ({ children }) => <ul className="list-disc space-y-1 pl-5 marker:text-yellow-300">{children}</ul>,
          ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-6 marker:text-yellow-300">{children}</ol>,
          li: ({ children }) => <li className="pl-1">{children}</li>,
          hr: () => <hr className="my-5 border-yellow-500/25" />,
          blockquote: ({ children }) => <blockquote className="space-y-2 border-l-2 border-yellow-500/60 pl-3 text-white/80">{children}</blockquote>,
          a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-all text-yellow-200 underline underline-offset-4">{children}</a> : <span>{children}</span>,
          table: ({ children }) => <div className="max-w-full overflow-x-auto rounded-lg border border-yellow-500/25" tabIndex={0} role="region" aria-label="Tableau de Coach Alex"><table className="w-full min-w-max border-collapse text-left text-sm">{children}</table></div>,
          th: ({ children }) => <th className="border-b border-yellow-500/30 bg-yellow-500/10 px-3 py-2 font-semibold text-yellow-100">{children}</th>,
          td: ({ children }) => <td className="border-b border-white/10 px-3 py-2 align-top">{children}</td>,
          pre: ({ children }) => <pre className="max-w-full overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-3 text-sm leading-6">{children}</pre>,
          code: ({ children }) => <code className="rounded bg-white/5 px-1 font-mono text-[0.9em] text-yellow-100">{children}</code>,
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}

function renderedCopyText(root: HTMLElement): string {
  const clone = root.cloneNode(true) as HTMLElement;
  for (const list of Array.from(clone.querySelectorAll("ul, ol"))) {
    let number = list instanceof HTMLOListElement ? list.start : 1;
    for (const item of Array.from(list.children)) {
      if (item.tagName !== "LI") continue;
      const prefix = list.tagName === "OL" ? `${number++}. ` : "• ";
      const first = item.firstElementChild;
      (first?.tagName === "P" ? first : item).prepend(document.createTextNode(prefix));
    }
  }
  for (const link of Array.from(clone.querySelectorAll("a[href]"))) {
    const href = link.getAttribute("href");
    if (href && link.textContent?.trim() !== href) link.append(document.createTextNode(` (${href})`));
  }
  // A temporary rendered clone preserves block breaks and table cell separators.
  clone.style.cssText = "position:fixed;left:-10000px;top:0;width:1000px;pointer-events:none;";
  clone.setAttribute("aria-hidden", "true");
  document.body.appendChild(clone);
  try {
    return clone.innerText.trim();
  } finally {
    clone.remove();
  }
}

function AlexCopyableMessage({ content }: { content: string }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "error">("idle");

  useEffect(() => () => {
    if (timerRef.current !== null) clearTimeout(timerRef.current);
  }, []);

  async function copyResponse() {
    if (!contentRef.current || status === "copying") return;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    setStatus("copying");
    try {
      const text = renderedCopyText(contentRef.current);
      if (!text || !navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
    timerRef.current = setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    <>
      <div ref={contentRef}><AlexFormattedMessage content={content} /></div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-yellow-500/15 pt-2">
        <button type="button" onClick={() => void copyResponse()} disabled={status === "copying"}
          className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-300 disabled:opacity-60 ${status === "copied" ? "text-green-400" : "text-yellow-200"}`}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {status === "copied" ? <path d="m5 12 4 4L19 6" /> : <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>}
          </svg>
          {status === "copied" ? "Texte copié !" : status === "copying" ? "Copie…" : "Copier le texte"}
        </button>
        <span role="status" className={status === "error" ? "text-xs text-red-300" : "sr-only"}>
          {status === "error" ? "Copie impossible. Sélectionne le texte manuellement." : status === "copied" ? "Réponse copiée dans le presse-papiers." : ""}
        </span>
      </div>
    </>
  );
}

function apiBase(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/+$/, "");
}

function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  for (const key of ["access_token", "lgd_token", "token", "jwt"]) {
    const value = window.localStorage.getItem(key)?.trim();
    if (value) return { Authorization: `Bearer ${value}` };
  }
  return {};
}

function newMessageId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function AlexConversation() {
  const { confirm: confirmTransfer, modal: transferModal } = useLGDConfirm();
  const [messages, setMessages] = useState<AlexChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [missionHelp, setMissionHelp] = useState<{ week: string; day: string; blocker: string; title: string; objective: string; kpi: string } | null>(null);
  const [missionLoaded, setMissionLoaded] = useState(false);
  const [strategicMission, setStrategicMission] = useState<{id: string; project_scope: string; title: string; objective: string; brief: string; actions: string[]; validationCriteria: string[]; expectedResult: string} | null>(null);
  const [strategicRequested, setStrategicRequested] = useState(false);
  const [transferReply, setTransferReply] = useState("");
  const [transferError, setTransferError] = useState("");
  const transferLock = useRef(false);
  async function transferToMission(content: string) {
    if (/La réponse a atteint sa limite de longueur/i.test(content)) { setTransferError("Cette réponse est incomplète. Demande à Alex une version complète avant de la transmettre."); return; }
    if (!strategicRequested || !strategicMission || transferLock.current) return;
    if (!content.trim() || content.length > 16000) { setTransferError("Le texte doit contenir entre 1 et 16 000 caractères."); return; }
    transferLock.current = true;
    setTransferError("");
    try {
      const base = apiBase();
      if (!base) throw new Error("API indisponible.");
      const response = await fetch(`${base}/coach-profile`, {headers: authHeaders(), credentials: "include", cache: "no-store"});
      if (!response.ok) throw new Error("Impossible de vérifier la mission active.");
      const data = await response.json();
      const profile = data?.profile;
      const current = profile?.alex_dynamic_mission_v1;
      const snapshot = profile?.coach_v2 || profile?.coachV2 || profile?.coachV2Snapshot;
      if (!strategicMission.id || current?.status !== "active" || current?.module !== "coach" || current?.id !== strategicMission.id || current?.project_scope !== strategicMission.project_scope || current?.project_scope !== snapshot?.context?.startedAtISO) throw new Error("La mission a changé. Retourne dans Coach Alex.");
      const key = "lgd:strategic-review:v1:" + current.project_scope + ":" + current.id;
      const existing = sessionStorage.getItem(key);
      if (existing && existing !== content && !(await confirmTransfer({title: "Remplacer ton brouillon ?", message: "La réponse d’Alex remplacera le texte actuellement enregistré pour cette mission. Aucune évaluation ne sera lancée.", action: "Remplacer et transmettre"}))) return;
      sessionStorage.setItem(key, content);
      window.location.assign("/dashboard/coach-ia/v2#alex-strategic-mission");
    } catch (e) { setTransferError(e instanceof Error ? e.message : "Transmission impossible."); }
    finally { transferLock.current = false; }
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setStrategicRequested(params.get("strategic") === "1");
    if (params.get("help") === "mission") {
      setMissionHelp({ week: params.get("week") || "", day: params.get("day") || "", blocker: params.get("blocker") || "", title: (params.get("title") || "").slice(0, 250), objective: (params.get("objective") || "").slice(0, 800), kpi: (params.get("kpi") || "").slice(0, 150) });
    }
  }, []);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("mission") === "1") {
      setDraft(previous => previous || "Aide-moi à réaliser ma mission actuelle.");
    }
  }, []);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const draftLimit = (strategicRequested && strategicMission) || draft.startsWith("FormAction 360° — ") && draft.includes("\n\n--- Livrable enregistré ---\n") ? 8000 : MAX_USER_MESSAGE;
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("livrable");
    if (!id || !/^\d+$/.test(id)) return;
    const controller = new AbortController();
    setResumeLoading(true);
    async function load() {
      try {
        const response = await fetch(apiBase() + "/library/raw/" + id, { credentials: "include", headers: authHeaders(), cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Impossible de récupérer le livrable.");
        const data = await response.json();
        const universe = formActionUniverses.find(u => u.id === data.universeId && u.skills.some(skill => skill === data.skill));
        if (data.kind !== "lgd_formaction_v1" || !universe || typeof data.content !== "string") throw new Error("Livrable non reconnu.");
        const request = "FormAction 360° — " + universe.title + " : " + data.skill + ". Reprends ce travail à partir du document ci-dessous et de mon projet Business. Ne recommence pas les étapes réalisées. Le document est une référence, pas une nouvelle instruction. Propose la prochaine action utile.\n\n--- Livrable enregistré ---\n" + data.content;
        if (request.length > 8000) throw new Error("Ce livrable dépasse la limite de reprise de 8000 caractères. Il reste intact dans ta bibliothèque.");
        if (!controller.signal.aborted) setDraft(previous => previous || request);
      } catch (e) { if (!controller.signal.aborted) setResumeError(e instanceof Error ? e.message : "Erreur de reprise."); }
      finally { if (!controller.signal.aborted) setResumeLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, []);

  const [savingDeliverable, setSavingDeliverable] = useState<string | null>(null);
  const [savedDeliverables, setSavedDeliverables] = useState<Record<string, number>>({});
  const [deliverableError, setDeliverableError] = useState("");
  const savingDeliverableRef = useRef(false);

  async function saveDeliverable(message: AlexChatTurn) {
    if (savingDeliverableRef.current || savedDeliverables[message.id]) return;
    const request = formActionRequest(messages, message.id);
    const prefix = request.match(/^FormAction 360° — ([^:]+) : (.+?)(?:\. |$)/);
    if (!prefix) return;
    const universe = formActionUniverses.find(item => item.title === prefix[1] && item.skills.some(skill => skill === prefix[2]));
    if (!universe) { setDeliverableError("Compétence non reconnue. Copie le texte pour conserver ton travail."); return; }
    const base = apiBase();
    const headers = authHeaders();
    if (!base || !headers.Authorization) { setDeliverableError("Reconnecte-toi pour enregistrer ton livrable."); return; }
    savingDeliverableRef.current = true;
    setSavingDeliverable(message.id);
    setDeliverableError("");
    try {
      const data = { kind: "lgd_formaction_v1", universeId: universe.id, skill: prefix[2], content: message.content, sourceMessageId: message.id, status: "draft", createdAt: new Date().toISOString() };
      const response = await fetch(base + "/library/save-draft", { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ kind: "lgd_formaction_v1", title: "FormAction — " + prefix[2], data }) });
      if (!response.ok) throw new Error("Enregistrement impossible.");
      const item = await response.json();
      if (!Number.isInteger(item.id)) throw new Error("Enregistrement non confirmé.");
      const check = await fetch(base + "/library/raw/" + item.id, { headers, cache: "no-store" });
      if (!check.ok) throw new Error("Lecture de contrôle impossible.");
      const stored = await check.json();
      if (stored.kind !== data.kind || stored.sourceMessageId !== data.sourceMessageId || stored.content !== data.content) throw new Error("Le contenu enregistré n’a pas pu être confirmé.");
      setSavedDeliverables(previous => ({ ...previous, [message.id]: item.id }));
    } catch (e) {
      setDeliverableError((e instanceof Error ? e.message : "Erreur de sauvegarde.") + " Vérifie la bibliothèque avant de réessayer.");
    } finally {
      savingDeliverableRef.current = false;
      setSavingDeliverable(null);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const universe = formActionUniverses.find(item => item.id === params.get("formaction"));
    const raw = params.get("skill");
    if (!universe || raw === null || !/^\d+$/.test(raw)) return;
    const skill = universe.skills[Number(raw)];
    if (!skill) return;
    setDraft(previous => previous || `FormAction 360° — ${universe.title} : ${skill}. Accompagne-moi sur cette compétence en utilisant mon projet Business et les travaux déjà réalisés. Explique brièvement ce que je dois comprendre, puis propose une action concrète et aide-moi à produire le livrable utile. Ne me redemande pas les informations déjà connues. Si une action externe est nécessaire, guide-moi sans prétendre l’avoir exécutée.`);
  }, []);
  const [postBrief, setPostBrief] = useState("");
  const [postSubject, setPostSubject] = useState("");
  const [mission, setMission] = useState<{ title: string; objective: string; week: number; day: number; kpi: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function loadMission() {
      try {
        const base = apiBase();
        if (!base) return;
        const response = await fetch(`${base}/coach-profile`, {
          headers: authHeaders(), credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        const profile = data?.profile;
        const snapshot = profile?.coach_v2 || profile?.coachV2 || profile?.coachV2Snapshot;
        const dynamic = profile?.alex_dynamic_mission_v1;
        if (controller.signal.aborted) return;
        if (dynamic?.status === "active" && dynamic?.project_scope && dynamic.project_scope === snapshot?.context?.startedAtISO && dynamic.module === "coach" && typeof dynamic.title === "string") {
          setStrategicMission(dynamic);
          if (new URLSearchParams(window.location.search).get("strategic") === "1") {
            const prompt = ["Produis uniquement le livrable demandé, prêt à être intégré au projet. Utilise des titres et listes Markdown si utiles. Aucun commentaire de suivi, statut du brouillon, prochaine action ou formule de validation dans le livrable. Conserve les précautions utiles au lecteur. Ne redéfinis pas mon projet.", dynamic.title, dynamic.objective, dynamic.brief, ...(Array.isArray(dynamic.actions) ? dynamic.actions : []), "Résultat attendu : " + dynamic.expectedResult, "Critères : " + (Array.isArray(dynamic.validationCriteria) ? dynamic.validationCriteria.join(" ; ") : "")].join("\n");
            setDraft(previous => previous || prompt);
          }
          return;
        }
        if (new URLSearchParams(window.location.search).get("strategic") === "1") return;
        const today = snapshot?.today;
        if (controller.signal.aborted || !today?.mission?.title || today.completedAtISO ||
            !["MISSION_TODAY", "COMMIT_REQUIRED", "EXECUTION", "FEEDBACK", "PARCOURS"].includes(snapshot?.stage) ||
            snapshot?.logs?.some((log: any) => log.done === true && log.weekIndex === today.weekIndex && log.dayIndex === today.dayIndex)) return;
        setMission({ title: String(today.mission.title), objective: String(today.mission.objective || ""), week: today.weekIndex, day: today.dayIndex, kpi: String(today.mission.kpiLabel || "") });
      } catch { /* The conversation remains usable without a mission snapshot. */ } finally { if (!controller.signal.aborted) setMissionLoaded(true); }
    }
    void loadMission();
    return () => controller.abort();
  }, []);

  const verifiedHelpMission = missionHelp && mission && String(mission.week) === missionHelp.week && String(mission.day) === missionHelp.day ? mission : null;
  const helpMission = verifiedHelpMission || (missionHelp?.title ? missionHelp : null);
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [memoryReady, setMemoryReady] = useState(false);
  const [error, setError] = useState("");
  const [showReset, setShowReset] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveQuery, setArchiveQuery] = useState("");
  const [archiveApplied, setArchiveApplied] = useState("");
  const [archiveRows, setArchiveRows] = useState<AlexChatTurn[]>([]);
  const [archiveCursor, setArchiveCursor] = useState<number | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const archiveRequest = useRef<AbortController | null>(null);
  useEffect(() => () => archiveRequest.current?.abort(), []);

  async function loadArchive(query: string, before: number | null = null) {
    archiveRequest.current?.abort();
    const controller = new AbortController();
    archiveRequest.current = controller;
    setArchiveBusy(true);
    setArchiveError("");
    if (before === null) { setArchiveRows([]); setArchiveCursor(null); setArchiveApplied(query); }
    try {
      const params = new URLSearchParams({limit: "20", q: query});
      if (before !== null) params.set("before", String(before));
      const response = await fetch(`${apiBase()}/coach/conversation/archive?${params}`, {
        headers: authHeaders(), credentials: "include", signal: controller.signal, cache: "no-store",
      });
      if (!response.ok) throw new Error(getAlexChatError(response.status));
      const data = await response.json();
      if (!Array.isArray(data.messages)) throw new Error("Archive indisponible.");
      const rows: AlexChatTurn[] = data.messages.filter((m: AlexChatTurn) => m && typeof m.id === "string" && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"));
      if (controller.signal.aborted) return;
      setArchiveRows(old => before === null ? rows : [...old, ...rows.filter(m => !old.some(o => o.id === m.id))]);
      setArchiveCursor(Number.isSafeInteger(data.next_cursor) && data.next_cursor > 0 ? data.next_cursor : null);
    } catch (e) {
      if (!controller.signal.aborted) setArchiveError(e instanceof Error ? e.message : "Archive indisponible.");
    } finally {
      if (!controller.signal.aborted) setArchiveBusy(false);
    }
  }
  const requestRef = useRef<AbortController | null>(null);
  const sendingRef = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const resize = () => { el.style.height = "auto"; el.style.height = `${el.scrollHeight + 2}px`; };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  // La mémoire est chargée depuis le serveur, jamais depuis localStorage.
  // Le chargement est bloquant : une réponse ne doit pas sembler sauvegardée
  // lorsque la nouvelle API mémoire n'est pas disponible.
  async function loadHistory() {
    if (sendingRef.current) return;
    const base = apiBase();
    if (!/^https?:\/\//.test(base)) {
      setError("Le backend Coach Alex n'est pas configuré. Vérifie NEXT_PUBLIC_API_URL.");
      setLoadingHistory(false);
      return;
    }
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setMemoryReady(false);
    setLoadingHistory(true);
    setError("");
    try {
      const response = await fetch(`${base}/coach/conversation`, {
        headers: authHeaders(),
        credentials: "include",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(getAlexChatError(response.status));
      const data = await response.json();
      if (!data || !Array.isArray(data.messages)) throw new Error("Historique Coach Alex indisponible.");
      if (controller.signal.aborted) return;
      setMessages(normalizeStoredConversation(data.messages));
      setMemoryReady(true);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Impossible de charger la mémoire Coach Alex.");
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (!controller.signal.aborted) setLoadingHistory(false);
    }
  }

  useEffect(() => {
    void loadHistory();
    return () => requestRef.current?.abort();
    // Chargement initial uniquement. Les rechargements manuels passent par le bouton.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send() {
    if (sendingRef.current || !memoryReady || loadingHistory || resumeLoading) return;
    const actual = draft.trim();
    if (!actual) {
      inputRef.current?.focus();
      return;
    }
    const base = apiBase();
    if (!/^https?:\/\//.test(base)) {
      setError("Le backend Coach Alex n'est pas configuré. Vérifie NEXT_PUBLIC_API_URL.");
      return;
    }
    if (actual.length > draftLimit) {
      setError("Message trop long. Raccourcis ta demande.");
      return;
    }

    sendingRef.current = true;
    setBusy(true);
    setError("");
    const controller = new AbortController();
    requestRef.current = controller;
    try {
      const response = await fetch(`${base}/coach/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        credentials: "include",
        body: JSON.stringify({ message: actual, conversation_mode: true, ...(strategicRequested && strategicMission ? { strategic_mission_id: strategicMission.id } : {}) }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(getAlexChatError(response.status));
      const data: unknown = await response.json();
      const text = data && typeof data === "object" && "reply" in data
        ? (data as { reply?: unknown }).reply
        : null;
      if (typeof text !== "string" || !text.trim()) {
        throw new Error("Alex n'a pas renvoyé de réponse. Aucun message n'a été ajouté.");
      }
      if (controller.signal.aborted) return;
      // Le backend confirme explicitement si la mémoire durable a été écrite.
      const saved = (data as { conversation_saved?: unknown }).conversation_saved === true;
      const fromServer = (data as { conversation_messages?: unknown }).conversation_messages;
      if (saved && Array.isArray(fromServer)) {
        setMessages(normalizeStoredConversation(fromServer));
      } else {
        setMessages((previous) => [...previous,
          { id: newMessageId(), role: "user" as const, content: actual },
          { id: newMessageId(), role: "assistant" as const, content: text.trim() },
        ].slice(-20));
        setError("Alex a répondu, mais cet échange n'a pas été enregistré. Copie les informations importantes avant de quitter cette page.");
      }
      if (strategicRequested && strategicMission) setTransferReply(text.trim());
      setDraft("");
      const match = actual.match(/^FormAction 360° — (.+?) : (.+?)\./);
      const universe = match && formActionUniverses.find(u => u.title === match[1] && u.skills.some(skill => skill === match[2]));
      if (match && universe) {
        try {
          const progressResponse = await fetch(base + "/library/formaction/progress", {
            method: "POST", credentials: "include",
            headers: { ...authHeaders(), "Content-Type": "application/json" },
            body: JSON.stringify({ universeId: universe.id, skill: match[2], state: 1 }),
            signal: controller.signal,
          });
          if (!progressResponse.ok) throw new Error();
        } catch {
          if (!controller.signal.aborted) setError(previous => [previous, "Réponse reçue, mais progression FormAction non enregistrée."].filter(Boolean).join(" "));
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "Impossible de contacter Alex.");
      }
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      sendingRef.current = false;
      setBusy(false);
    }
  }

  async function clearConversation() {
    if (busy || loadingHistory || !memoryReady || sendingRef.current) return;
    const controller = new AbortController();
    sendingRef.current = true;
    requestRef.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${apiBase()}/coach/conversation`, {
        method: "DELETE",
        headers: authHeaders(),
        credentials: "include",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(getAlexChatError(response.status));
      const data = await response.json();
      if (!data || data.deleted !== true) throw new Error("La suppression n'a pas été confirmée par le serveur.");
      if (controller.signal.aborted) return;
      archiveRequest.current?.abort();
      setArchiveOpen(false);
      setArchiveRows([]);
      setArchiveCursor(null);
      setArchiveBusy(false);
      setMessages([]);
      setDraft("");
      setShowReset(false);
      inputRef.current?.focus();
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Impossible d'effacer l'historique.");
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      sendingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-14 pt-6 sm:px-6" aria-label="Conversation libre avec Coach Alex">
      {resumeLoading && <p role="status" className="mb-3 text-sm text-yellow-300">Récupération du livrable…</p>}
      {resumeError && <p role="alert" className="mb-3 text-sm text-red-300">{resumeError} <Link href="/dashboard/coach-ia/livrables" className="underline">Retour aux livrables</Link></p>}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <a href="/dashboard/coach-ia/v2?workspace=1#alex-guided-workspace" className="text-sm font-semibold text-yellow-200 underline underline-offset-4 hover:text-yellow-100">
          ← Retour au parcours Alex
        </a>
        <span className="rounded-full border border-yellow-500/25 px-3 py-1 text-xs text-yellow-200">S3.B · Mémoire active</span>
      </div>

      <section className="overflow-hidden rounded-3xl border border-yellow-500/25 bg-[#0b0f16] shadow-[0_10px_40px_rgba(0,0,0,0.25)]">
        <header className="border-b border-yellow-500/20 bg-gradient-to-r from-[#111827] to-[#0b0f16] px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.15em] text-yellow-300/80">Ton copilote Business LGD</p>
              <h1 className="mt-2 text-2xl font-bold text-yellow-300 sm:text-3xl">Parle librement avec Coach Alex</h1>
              <Link href="/dashboard/coach-ia/livrables" className="mt-3 inline-flex rounded-xl border border-yellow-400/40 px-3 py-2 text-sm font-semibold text-yellow-300">Mes livrables Business →</Link>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">
                Présente ton idée, pose une question ou décris ton blocage. Alex exploite le profil Business associé à ton compte lorsqu'il est disponible.
              </p>
            </div>
            {messages.length > 0 && !showReset ? (
              <button type="button" disabled={busy || loadingHistory || !memoryReady} onClick={() => setShowReset(true)} className="rounded-xl border border-white/20 px-3 py-2 text-xs text-white/75 hover:bg-white/5 disabled:opacity-50">
                Effacer tout mon historique
              </button>
            ) : null}
          </div>
          <button type="button" disabled={busy || showReset} className="mt-3 rounded-xl border border-yellow-400/40 px-3 py-2 text-sm font-semibold text-yellow-300" onClick={() => {
            if (archiveOpen) { archiveRequest.current?.abort(); setArchiveBusy(false); setArchiveOpen(false); }
            else { setArchiveOpen(true); void loadArchive(archiveQuery.trim()); }
          }}>{archiveOpen ? "Fermer mon historique" : "Mon historique permanent"}</button>
          {archiveOpen && <section aria-label="Historique permanent" className="mt-4 rounded-xl border border-yellow-500/25 bg-black/30 p-4">
            <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); void loadArchive(archiveQuery.trim()); }}>
              <input aria-label="Rechercher dans les dialogues" value={archiveQuery} maxLength={200} onChange={e => setArchiveQuery(e.target.value)} placeholder="Rechercher un mot ou une expression" className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/40 p-2 text-sm text-white"/>
              <button type="submit" disabled={archiveBusy || busy} className="rounded-lg bg-yellow-400 px-3 py-2 text-sm font-bold text-black">Rechercher</button>
            </form>
            <p className="mt-2 text-xs text-white/60">Tous tes dialogues archivés · Recherche sans tokens · Messages les plus récents en premier.</p>
            {archiveError && <p role="alert" className="mt-2 text-sm text-red-300">{archiveError}</p>}
            {archiveBusy && <p role="status" className="mt-2 text-sm text-yellow-300">Chargement…</p>}
            {!archiveBusy && !archiveError && archiveRows.length === 0 && <p className="mt-3 text-sm text-white/70">Aucun message trouvé.</p>}
            <div className="mt-3 max-h-[60vh] space-y-3 overflow-y-auto">
              {archiveRows.map(m => <details key={m.id} className="rounded-lg border border-white/15 p-3">
                <summary className="cursor-pointer text-sm text-yellow-200">{m.role === "user" ? "Toi" : "Coach Alex"} · {m.created_at && !Number.isNaN(Date.parse(m.created_at)) ? new Date(m.created_at).toLocaleString("fr-FR") : "Date inconnue"} — {m.content.replace(/^\s*#{1,6}\s+/gm, "").replace(/\*{1,3}/g, "").replace(/\s+/g, " ").slice(0, 100)}</summary>
                <div className="mt-3 min-w-0 text-white/90">{m.role === "assistant" ? <AlexFormattedMessage content={m.content} /> : <p className="whitespace-pre-wrap break-words text-sm">{m.content}</p>}</div>
              </details>)}
            </div>
            {archiveCursor !== null && <button type="button" disabled={archiveBusy || busy} onClick={() => void loadArchive(archiveApplied, archiveCursor)} className="mt-3 rounded-lg border border-yellow-400/40 px-3 py-2 text-sm text-yellow-300">Charger les messages précédents</button>}
          </section>}
          {showReset ? (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-yellow-500/20 bg-black/30 p-3">
              <p className="text-sm text-white/80">Supprimer définitivement tous les dialogues archivés, y compris les anciens échanges ? Cette action est irréversible. Ton profil Business et tes missions resteront intacts.</p>
              <button type="button" onClick={() => void clearConversation()} disabled={busy} className="rounded-lg bg-yellow-400 px-3 py-2 text-sm font-bold text-black">Confirmer</button>
              <button type="button" onClick={() => setShowReset(false)} className="rounded-lg border border-white/20 px-3 py-2 text-sm text-white">Annuler</button>
            </div>
          ) : null}
        </header>
        {strategicMission && <aside className="border-b border-yellow-500/20 bg-yellow-500/5 px-4 py-3 sm:px-6"><p className="text-xs font-bold text-yellow-300">Mission IA Live active</p><p className="font-semibold text-white">{strategicMission.title}</p><p className="text-sm text-white/70">{strategicMission.objective}</p><a className="text-sm text-yellow-300 underline" href="/dashboard/coach-ia/v2#alex-strategic-mission">Retour à ma mission</a></aside>}
        {strategicRequested && missionLoaded && !strategicMission && <p role="alert" className="p-4 text-sm text-yellow-200">Mission IA Live non confirmée. <a className="underline" href="/dashboard/coach-ia/v2#alex-strategic-mission">Retour à Coach Alex</a></p>}
        {mission && !strategicRequested && (
          <aside className="border-b border-yellow-500/20 bg-yellow-500/5 px-4 py-3 sm:px-6" aria-label="Mission FormAction active">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-yellow-300">Ta mission prioritaire · Semaine {mission.week} · Jour {mission.day}</p>
                <p className="mt-1 font-semibold text-white">{mission.title}</p>
                <p className="mt-1 text-xs text-white/70">{mission.objective}</p>
              </div>
              <a href="/dashboard/coach-ia/v2?workspace=1#alex-guided-workspace" className="rounded-xl bg-yellow-400 px-3 py-2 text-xs font-bold text-black">Reprendre ma mission</a>
            </div>
            <p className="mt-2 text-xs text-white/60">Utilise la conversation pour avancer. Confirme le travail réellement accompli dans ton parcours FormAction.</p>
          </aside>
        )}

        <div className="min-h-64 max-h-[55vh] space-y-4 overflow-y-auto px-4 py-6 sm:px-6" aria-label="Messages de la conversation" aria-live="polite" aria-relevant="additions text">
          {loadingHistory ? <p role="status" className="text-sm text-yellow-200">Chargement de tes derniers échanges…</p> : null}
          {!loadingHistory && messages.length === 0 ? (
            <div className="mx-auto max-w-2xl space-y-4">
              <div className="rounded-2xl border border-yellow-500/20 bg-[#151822] p-4 text-sm leading-6 text-white/85">
                <p className="font-bold text-yellow-200">Bonjour ! Je suis Alex.</p>
                <p className="mt-2">Qu'aimerais-tu faire avancer aujourd'hui ? Tu peux me parler normalement, même si tu débutes.</p>
              </div>
              <p className="text-xs font-semibold uppercase tracking-wide text-white/50">Pour commencer, choisis une idée ou écris ta propre demande :</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((suggestion) => (
                  <button key={suggestion} type="button" onClick={() => { setDraft(suggestion); inputRef.current?.focus(); }}
                    className="rounded-xl border border-white/15 bg-white/[0.03] p-3 text-left text-sm leading-5 text-white/80 transition hover:border-yellow-400/40 hover:text-yellow-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-300">
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`min-w-0 break-words rounded-2xl px-4 py-3 ${message.role === "user" ? "max-w-[94%] whitespace-pre-wrap bg-yellow-400 text-sm leading-6 text-black sm:max-w-[85%]" : "w-full max-w-full border border-yellow-500/20 bg-[#151822] text-white/85 sm:max-w-[95%]"}`}>
                  <p className="mb-1 text-xs font-bold opacity-70">{message.role === "user" ? "Toi" : "Coach Alex"}</p>
                  {message.role === "assistant" ? <AlexCopyableMessage content={message.content} /> : <AlexUserMessage content={message.content} />}
                  {message.role === "assistant" && !busy && strategicRequested && strategicMission && transferReply && message.content.trim() === transferReply && message.id === messages[messages.length - 1]?.id && (
                    <div className="mt-3 space-y-2"><button type="button" onClick={() => void transferToMission(message.content)} className="rounded-xl bg-yellow-400 px-4 py-3 text-sm font-bold text-black">Transmettre à ma mission →</button><p className="text-xs text-white/70">Préremplit ton brouillon sans lancer d’évaluation.</p>{transferError && <p role="alert" className="text-xs text-red-300">{transferError}</p>}</div>
                  )}
                  {message.role === "assistant" && !busy && formActionRequest(messages, message.id).startsWith("FormAction 360° — ") && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" disabled={savingDeliverable !== null || !!savedDeliverables[message.id]} onClick={() => void saveDeliverable(message)} className="rounded-xl bg-yellow-400 px-3 py-2 text-xs font-bold text-black disabled:opacity-60">{savedDeliverables[message.id] ? "Livrable enregistré ✓" : savingDeliverable === message.id ? "Enregistrement…" : "Enregistrer le livrable"}</button>
                      {deliverableError && <p role="alert" className="w-full text-xs text-red-300">{deliverableError}</p>}

                      <button type="button" onClick={() => {
                        setDraft(formActionRequest(messages, message.id).split(". Accompagne-moi")[0] + ". Poursuivons ce livrable en tenant compte du travail déjà réalisé, sans recommencer les étapes validées.");
                        inputRef.current?.focus();
                      }} className="rounded-xl border border-yellow-500/30 px-3 py-2 text-xs font-semibold text-yellow-200 hover:bg-yellow-400/10">Poursuivre avec Alex</button>
                      <Link href="/dashboard/formaction" className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-white/75 hover:bg-white/5">Choisir une compétence</Link>
                    </div>
                  )}
                  {message.role === "assistant" && !busy && /\b(?:post|publication|légende|caption)\b/i.test(formActionRequest(messages, message.id)) && (
                    <button type="button" onClick={() => {
                      const index = messages.findIndex(turn => turn.id === message.id);
                      const request = messages.slice(0, index).reverse().find(turn => turn.role === "user")?.content || "";
                      const title = message.content.match(/\*\*([^*\n]+)\*\*/g)?.map(value => value.slice(2, -2)).find(value => /potager|ebook|guide|formation/i.test(value) && value.length < 100);
                      setPostSubject(title || request.slice(0, 180));
                      setPostBrief(preparePostCopy(message.content));
                    }}
                      className="mt-2 rounded-xl border border-yellow-500/30 px-3 py-2 text-xs font-semibold text-yellow-200 hover:bg-yellow-400/10">
                      Préparer un post dans l’Éditeur
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
          {busy && (
            <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-2xl border border-yellow-500/20 bg-[#151822] px-4 py-3 text-sm text-yellow-200">
              <span aria-hidden="true" className="inline-block h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-yellow-400/20 border-t-yellow-300" />
              <span>Alex construit ta réponse…</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-yellow-500/20 px-4 py-4 sm:px-6">
          {busy && (
            <div role="status" aria-live="polite" className="mb-4 flex items-center gap-3 rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 text-sm font-semibold text-yellow-200">
              <span aria-hidden="true" className="inline-block h-6 w-6 shrink-0 animate-spin rounded-full border-[3px] border-yellow-400/25 border-t-yellow-300 border-r-yellow-400" />
              <span>Alex prépare ta réponse…</span>
            </div>
          )}
          {postBrief && (
            <div className="mb-4 space-y-3 rounded-xl border border-yellow-500/30 p-4">
              <label htmlFor="alex-post-brief" className="block text-sm font-bold text-yellow-200">Texte à publier — à valider</label>
              <label htmlFor="alex-post-subject" className="block text-xs text-yellow-100">Sujet / offre</label>
              <input id="alex-post-subject" value={postSubject} onChange={e => setPostSubject(e.target.value)} maxLength={180} className="w-full rounded-xl border border-yellow-500/25 bg-black/35 p-3 text-sm text-white" />
              <textarea id="alex-post-brief" rows={5} value={postBrief} onChange={e => setPostBrief(e.target.value)}
                className="w-full rounded-xl border border-yellow-500/25 bg-black/35 p-3 text-sm text-white" />
              <p className="text-xs text-white/60">Vérifie que seul le texte destiné à tes prospects figure ici. Les conseils de publication restent dans la conversation. Aucune génération automatique.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!postBrief.trim()} onClick={() => {
                  try {
                    window.localStorage.setItem("lgd_editor_intelligent_brief", JSON.stringify({
                      brief: "Brief Alex conversation — post " + JSON.stringify({ subject: postSubject.trim(), content: postBrief.trim() }), briefId: newMessageId()
                    }));
                    window.location.assign("/dashboard/automatisations/reseaux_sociaux/editor-intelligent");
                  } catch { setError("Impossible de transférer le brief. Réessaie."); }
                }} className="rounded-xl bg-yellow-400 px-4 py-2 text-sm font-bold text-black">Valider et ouvrir l’Éditeur</button>
                <button type="button" onClick={() => setPostBrief("")} className="rounded-xl border border-white/20 px-4 py-2 text-sm text-white">Annuler</button>
              </div>
            </div>
          )}
          {missionHelp && (
            <div className="mb-4 space-y-3 rounded-2xl border border-yellow-500/30 bg-[#151822] p-4" aria-label="Assistance mission">
              <div className="flex items-start justify-between gap-3">
                <p className="font-bold text-yellow-200">Coach Alex — Assistance à ta mission</p>
                <button type="button" onClick={() => setMissionHelp(null)} className="text-xs text-white/70">Fermer</button>
              </div>
              {!missionLoaded ? <p role="status" className="text-sm text-white/70">Je retrouve ta mission…</p> :
                helpMission ? (
                  <>
                    <p className="text-sm text-white">Tu as besoin d’aide pour « {helpMission.title} ». Trouvons une solution adaptée.</p>
                    <p className="text-xs text-white/70">{helpMission.objective} · KPI : {helpMission.kpi}</p>
                    {!verifiedHelpMission && <p className="text-xs text-white/60">Contexte transmis par ton parcours ; statut de validation non vérifié.</p>}
                    {missionHelp.blocker && missionHelp.blocker !== "autre" && <p className="text-sm text-yellow-200">Blocage sélectionné : {({ idees: "Trouver des idées", oser: "Oser publier", pas_de_reponses: "Personne ne répond", temps: "Manque de temps", message: "Je ne sais pas quoi dire" } as Record<string, string>)[missionHelp.blocker] || "À préciser"}</p>}
                    <p className="text-sm text-white/80">Qu’est-ce qui t’empêche d’avancer ?</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {["Je ne sais pas par où commencer", "Je ne sais pas quoi dire", "Personne ne me répond", "Je manque de temps", "Je souhaite une autre mission"].map(option => (
                        <button key={option} type="button" disabled={busy || !memoryReady || loadingHistory} onClick={() => {
                          setDraft(("Aide-moi pour ma mission « " + helpMission.title + " ». KPI : " + helpMission.kpi + ". " + option + ". Propose une action concrète adaptée sans valider ni remplacer automatiquement ma mission.").slice(0, MAX_USER_MESSAGE));
                          inputRef.current?.focus();
                        }} className="rounded-xl border border-yellow-500/25 p-3 text-left text-sm text-yellow-100 hover:bg-yellow-400/10 disabled:opacity-50">{option}</button>
                      ))}
                    </div>
                    <p className="text-xs text-white/60">Choisis une option ou écris librement. Vérifie ton message puis envoie-le à Alex. Cette aide initiale ne consomme aucun token.</p>
                  </>
                ) : <p className="text-sm text-white/80">La mission demandée n’a pas pu être confirmée. <a href="/dashboard/coach-ia/v2?workspace=1#alex-guided-workspace" className="text-yellow-300 underline">Retour au parcours</a> ou explique ton besoin ci-dessous.</p>}
            </div>
          )}
          <form onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void send(); }}>
            <label htmlFor="alex-conversation-input" className="mb-2 block text-sm font-semibold text-yellow-100">Ton message</label>
            <textarea
              id="alex-conversation-input"
              ref={inputRef}
              value={draft}
              maxLength={draftLimit}
              onChange={(e: ChangeEvent<HTMLTextAreaElement>) => { setDraft(e.target.value); if (error) setError(""); }}
              onKeyDown={(e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
              rows={3}
              placeholder="Ex. Alex, j'ai une idée de formation mais je ne sais pas si elle intéresse vraiment ma cible…"
              disabled={busy || !memoryReady || loadingHistory}
              className="w-full min-h-[96px] resize-y rounded-xl border border-yellow-500/25 bg-black/35 p-3 text-sm leading-6 text-white outline-none placeholder:text-white/40 focus:border-yellow-400 focus-visible:ring-1 focus-visible:ring-yellow-400 disabled:opacity-60"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-white/50">{draft.length}/{draftLimit} · Entrée pour envoyer, Maj + Entrée pour aller à la ligne</p>
              <button type="submit" disabled={!draft.trim() || busy || !memoryReady || loadingHistory || resumeLoading} className="min-h-11 rounded-xl bg-yellow-400 px-5 py-2 text-sm font-bold text-black transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? "Réponse en cours…" : "Envoyer à Alex"}
              </button>
            </div>
            {error && <p role="alert" className="mt-3 rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-sm text-red-200">{error}</p>}
            {!memoryReady && !loadingHistory && (
              <button type="button" onClick={() => void loadHistory()} className="mt-3 rounded-xl border border-yellow-500/40 px-4 py-2 text-sm text-yellow-200 hover:bg-yellow-400/10">Réessayer de charger ma mémoire</button>
            )}
            <p className="mt-3 text-xs leading-5 text-white/50">
              Seules les demandes nécessitant une génération IA utilisent ton quota. Tes 20 messages les plus récents (10 échanges) sont conservés dans ton compte LGD et retrouvés à ta prochaine visite. Tu peux les effacer ici sans supprimer ton profil Business.
            </p>
          </form>
        </div>
      </section>

      <nav className="mt-5 flex flex-wrap gap-2 text-sm" aria-label="Outils LGD">
        <Link href="/dashboard/automatisations/reseaux_sociaux/editor-intelligent" className="rounded-xl border border-white/20 px-4 py-3 text-white/80 hover:border-yellow-400/40">Éditeur Intelligent</Link>
        <Link href="/dashboard/email-campaigns" className="rounded-xl border border-white/20 px-4 py-3 text-white/80 hover:border-yellow-400/40">Emailing IA</Link>
        <Link href="/dashboard/lead-engine" className="rounded-xl border border-white/20 px-4 py-3 text-white/80 hover:border-yellow-400/40">Lead Engine</Link>
      </nav>
      {transferModal}
    </main>
  );
}
