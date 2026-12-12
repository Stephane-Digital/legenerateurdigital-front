"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

type WidgetAPI = {
  render: (node: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
};
const getWidgetAPI = () => (window as Window & { turnstile?: WidgetAPI }).turnstile;

export default function TrialTurnstile({ siteKey, action, cData, onProof }: {
  siteKey: string;
  action: string;
  cData?: string;
  onProof: (proof: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("Vérification de sécurité en cours…");

  useEffect(() => {
    if (!ready) return;
    const api = getWidgetAPI();
    if (!api || !host.current) {
      onProof("");
      setMessage("Vérification indisponible. Rouvre ton lien.");
      return;
    }
    let active = true;
    const clear = (text: string) => {
      if (!active) return;
      onProof("");
      setMessage(text);
    };
    try {
      widget.current = api.render(host.current, {
        sitekey: siteKey,
        action,
        ...(cData ? {cData} : {}),
        theme: "dark",
        size: host.current.clientWidth < 300 ? "compact" : "flexible",
        language: "fr",
        "response-field": false,
        "refresh-expired": "auto",
        callback: (proof: string) => {
          if (!active) return;
          onProof(proof);
          setMessage("Vérification réussie.");
        },
        "expired-callback": () => clear("Vérification expirée. Renouvellement en cours…"),
        "timeout-callback": () => clear("Vérification interrompue. Réessaie."),
        "error-callback": () => {
          clear("Vérification indisponible. Réessaie ou contacte le support.");
          return true;
        },
        "unsupported-callback": () => clear("Navigateur incompatible. Essaie un autre navigateur."),
      });
    } catch {
      clear("Vérification indisponible. Rouvre ton lien ou contacte le support.");
    }
    return () => {
      active = false;
      if (widget.current !== null) {
        try { api.remove(widget.current); } catch { /* already removed */ }
        widget.current = null;
      }
    };
  }, [ready, siteKey, action, cData, onProof]);

  function retry() {
    onProof("");
    setMessage("Vérification de sécurité en cours…");
    const api = getWidgetAPI();
    if (api && widget.current !== null) {
      try { api.reset(widget.current); return; } catch { /* recovery message */ }
    }
    setMessage("Rouvre le lien reçu par email pour réessayer.");
  }

  return (
    <div className="min-w-0 rounded-[18px] border border-[#f5b700]/25 bg-black/45 p-3">
      <Script
        id="lgd-trial-turnstile"
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
        onError={() => { onProof(""); setMessage("Vérification indisponible. Rouvre ton lien ou contacte le support."); }}
      />
      <div className="mb-2 text-sm font-semibold text-[#f5b700]">LGD Trial Shield — Vérification anti-robot</div>
      <div ref={host} className="w-full min-w-0" />
      <p role="status" className="mt-2 text-xs text-white/75">{message}</p>
      <button type="button" onClick={retry} className="mt-2 text-xs font-semibold text-[#f5b700] underline">
        Relancer la vérification
      </button>
    </div>
  );
}
