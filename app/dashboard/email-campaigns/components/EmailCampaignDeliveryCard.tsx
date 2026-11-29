"use client";

import { ExternalLink, Send, Server, ShieldCheck } from "lucide-react";
import { useState } from "react";

import type { SystemeIoPreparePayload } from "./types";

type Props = {
  savedCampaignId: number | null;
};

const cardClass =
  "rounded-3xl border border-yellow-400/15 bg-[#111111] p-6 shadow-[0_0_40px_rgba(250,204,21,0.04)]";
const inputClass =
  "w-full rounded-2xl border border-yellow-400/10 bg-[#181818] px-4 py-3 text-sm text-white outline-none transition focus:border-yellow-400/40 focus:ring-1 focus:ring-yellow-400/30";
const SYSTEME_IO_AFFILIATE_URL =
  process.env.NEXT_PUBLIC_SYSTEME_IO_AFFILIATE_URL ||
  "https://systeme.io/?sa=sa0197731656f2e6f1c5c435a0f1dd73840b7fc8b";

function isTokenExpired(token: string) {
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) return true;
    const payload = JSON.parse(atob(payloadPart.replace(/-/g, "+").replace(/_/g, "/")));
    if (!payload?.exp) return false;
    return Date.now() >= Number(payload.exp) * 1000;
  } catch {
    return true;
  }
}

function getStoredToken() {
  if (typeof window === "undefined") return "";

  const candidates = [
    window.localStorage.getItem("access_token"),
    window.localStorage.getItem("lgd_token"),
    window.localStorage.getItem("token"),
    window.localStorage.getItem("jwt"),
  ];

  for (const candidate of candidates) {
    const token = (candidate || "").trim();
    if (token && !isTokenExpired(token)) return token;
  }

  return "";
}

function getAuthHeaders() {
  const token = getStoredToken();
  if (!token) return {};
  return { Authorization: `Bearer ${token}`, "X-LGD-Token": token };
}

export default function EmailCampaignDeliveryCard({ savedCampaignId }: Props) {
  const [form, setForm] = useState<SystemeIoPreparePayload>({
    systeme_tag: "",
    systeme_campaign_name: "",
    mode: "ready",
  });
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [payloadPreview, setPayloadPreview] = useState<string>("");
  const [showTechnical, setShowTechnical] = useState(false);

  const updateForm = (patch: Partial<SystemeIoPreparePayload>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setStatus(null);
    setPayloadPreview("");
    setShowTechnical(false);
  };

  const preparePayload = async () => {
    if (!savedCampaignId || loading) return;

    setLoading(true);
    setStatus(null);
    setPayloadPreview("");
    setShowTechnical(false);

    try {
      const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "https://legenerateurdigital-backend-m9b5.onrender.com").replace(/\/+$/, "");
      const response = await fetch(`${baseUrl}/email-campaigns/${savedCampaignId}/prepare-systeme-io`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const detail = await response.text();
        if (detail.includes("Aucune séquence générée")) {
          throw new Error("Génère puis sauvegarde ta séquence email avant de préparer sa diffusion dans Systeme.io.");
        }
        if (response.status === 401 || response.status === 403) {
          throw new Error("Reconnecte-toi à LGD puis réessaie.");
        }
        if (response.status === 404) {
          throw new Error("Campagne introuvable. Ouvre une campagne sauvegardée puis réessaie.");
        }
        throw new Error("La préparation a échoué. Vérifie ta campagne sauvegardée puis réessaie.");
      }

      const data = await response.json();
      setPayloadPreview(JSON.stringify(data.payload, null, 2));
      setStatus(data.delivery_status === "draft" ? "Brouillon préparé et enregistré dans LGD." : "Campagne préparée avec succès et enregistrée dans LGD.");
    } catch (err) {
      console.error(err);
      setStatus(err instanceof Error && err.name !== "TypeError" ? err.message : "Impossible de préparer la campagne. Réessaie dans quelques instants.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={cardClass}>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-yellow-500/10 text-yellow-300">
            <Server size={20} />
          </div>
          <div>
            <h2 className="text-xl font-semibold text-yellow-300">Diffusion Systeme.io</h2>
            <p className="text-sm text-zinc-400">Prépare ta campagne pour une future diffusion.</p>
          </div>
        </div>

        <a
          href={SYSTEME_IO_AFFILIATE_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-2xl border border-yellow-400/20 bg-[#181818] px-4 py-3 text-sm font-medium text-yellow-100 transition hover:border-yellow-400/40 hover:text-yellow-300"
        >
          <ExternalLink size={16} /> Créer un compte Systeme.io gratuitement
        </a>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div>
          <label className="mb-2 block text-sm font-medium text-yellow-200">Tag / segment</label>
          <input disabled={loading} className={inputClass} value={form.systeme_tag} onChange={(e) => updateForm({ systeme_tag: e.target.value })} placeholder="Ex. leads-chauds" />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-yellow-200">Nom campagne Systeme.io</label>
          <input disabled={loading} className={inputClass} value={form.systeme_campaign_name} onChange={(e) => updateForm({ systeme_campaign_name: e.target.value })} placeholder="Ex. LGD 7 jours Code Liberté" />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-yellow-200">Mode de préparation</label>
          <select disabled={loading} className={inputClass} value={form.mode} onChange={(e) => updateForm({ mode: e.target.value as SystemeIoPreparePayload["mode"] })}>
            <option value="ready">Prêt pour diffusion</option>
            <option value="draft">Brouillon</option>
            <option value="payload">Données techniques uniquement</option>
          </select>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-2 rounded-2xl border border-yellow-400/15 bg-[#181818] px-4 py-2 text-sm text-zinc-300">
          <ShieldCheck size={16} className="text-yellow-300" />
          {savedCampaignId ? `Campagne #${savedCampaignId} sauvegardée` : "Sauvegarde requise avant préparation"}
        </div>

        <button
          type="button"
          disabled={!savedCampaignId || loading}
          onClick={preparePayload}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-yellow-500 via-yellow-400 to-amber-300 px-5 py-3 text-sm font-semibold text-black transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send size={16} />
          {loading ? "Préparation..." : "Préparer pour Systeme.io"}
        </button>
      </div>

      <p className="mt-3 text-sm text-zinc-400">Génère puis sauvegarde ta séquence email avant de préparer sa diffusion.</p>

      {status && (
        <div role="status" className="mt-4 rounded-2xl border border-yellow-400/15 bg-yellow-500/10 px-4 py-3 text-sm text-yellow-200">
          {status}
        </div>
      )}

      {payloadPreview && (
        <div className="mt-6 rounded-2xl border border-yellow-400/10 bg-[#161616] p-4">
          <button type="button" aria-expanded={showTechnical} onClick={() => setShowTechnical((prev) => !prev)} className="text-sm font-semibold text-yellow-200 hover:text-yellow-300">
            {showTechnical ? "Masquer les données techniques" : "Afficher les données techniques"}
          </button>
          {showTechnical && (
            <pre className="mt-3 max-h-[360px] overflow-auto whitespace-pre-wrap text-xs leading-6 text-zinc-300">{payloadPreview}</pre>
          )}
        </div>
      )}

      <div className="mt-4 rounded-2xl border border-yellow-400/10 bg-[#161616] p-4 text-sm leading-7 text-zinc-400">
        <p className="font-medium text-yellow-200">Préparation uniquement</p>
        <p>Aucun email n'est transféré ni envoyé automatiquement. La connexion directe avec Systeme.io n'est pas encore disponible dans ce parcours.</p>
      </div>
    </div>
  );
}
