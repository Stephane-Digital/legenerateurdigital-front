"use client";

import { b6 } from "../../lib/b6";
import Link from "next/link";
import TrialTurnstile from "./TrialTurnstile";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import {
  FaArrowRight,
  FaCheckCircle,
  FaEnvelope,
  FaEye,
  FaEyeSlash,
  FaKey,
  FaLock,
  FaRedo,
  FaUser,
} from "react-icons/fa";

function getApiBaseUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://127.0.0.1:8000"
  ).replace(/\/+$/, "");
}

type PendingAccessResponse = {
  email?: string;
  has_access?: boolean;
  status?: string | null;
  access_type?: string | null;
  plan?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
};

type ActivateTokenResponse = {
  email?: string;
  access_type?: string | null;
  plan?: string | null;
  expires_at?: string | null;
  used?: boolean;
  turnstile?: { required: boolean; site_key?: string; action?: string; cdata?: string };
};

function ActivateAccountInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const apiBaseUrl = useMemo(() => getApiBaseUrl(), []);
  const [trialTest] = useState(() => searchParams.get("b6")==="1");
  const [testReady,setTestReady]=useState(false);
  const [linkToken] = useState(() => trialTest ? "" : (searchParams.get("token") || "").trim());
  const activationToken=trialTest ? (testReady?"synthetic":"") : linkToken;
  const [securityCheck, setSecurityCheck] = useState<ActivateTokenResponse["turnstile"]>();
  const [proof, setProof] = useState("");
  const [challengeRevision, setChallengeRevision] = useState(0);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [checking, setChecking] = useState(false);
  const [activating, setActivating] = useState(false);

  const [pendingInfo, setPendingInfo] = useState<PendingAccessResponse | null>(null);
  const [accessChecked, setAccessChecked] = useState(false);
  const [tokenChecked, setTokenChecked] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [tokenInvalidMessage, setTokenInvalidMessage] = useState("");

  async function checkToken(tokenValue: string) {
    const cleanToken = (tokenValue || "").trim();

    setError("");
    setSuccess("");
    setTokenInvalid(false);
    setTokenInvalidMessage("");
    setAccessChecked(false);
    setTokenChecked(false);
    setEmail("");
    setPendingInfo(null);
    setSecurityCheck(undefined);
    setProof("");

    if (!cleanToken) {
      return;
    }

    try {
      setChecking(true);

      const res = await fetch(
        `${apiBaseUrl}/auth/activate-token`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: cleanToken }),
          cache: "no-store",
        }
      );

      const data: ActivateTokenResponse = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(
          (data as any)?.detail || "Lien d’activation invalide, expiré ou déjà utilisé."
        );
      }

      const cleanEmail = String(data?.email || "").trim().toLowerCase();

      if (data?.turnstile?.required) {
        if (!data.turnstile.site_key || !data.turnstile.action) {
          throw new Error("Vérification de sécurité indisponible. Contacte le support LGD.");
        }
        // Remove the sensitive link from the route before mounting the external widget.
        router.replace("/auth/activate", { scroll: false });
      }
      setSecurityCheck(data?.turnstile);
      setEmail(cleanEmail);
      setPendingInfo({
        email: cleanEmail,
        has_access: true,
        status: "token_valid",
        access_type: data?.access_type || "activation sécurisée",
        plan: data?.plan || null,
        starts_at: null,
        ends_at: data?.expires_at || null,
      });
      setAccessChecked(true);
      setTokenChecked(true);
      setSuccess("Lien sécurisé validé. Tu peux maintenant finaliser ton compte LGD.");
    } catch (err: any) {
      setTokenInvalid(true);
      setTokenInvalidMessage(
        err?.message || "Lien d’activation invalide, expiré ou déjà utilisé."
      );
      setError("");
      setSuccess("");
      setTokenChecked(true);
    } finally {
      setChecking(false);
    }
  }

  async function handleActivate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();
    const cleanPassword = password;

    setError("");
    setSuccess("");

    if (!activationToken || !tokenChecked || !accessChecked || tokenInvalid) {
      setError("Utilise le lien sécurisé reçu par email.");
      return;
    }
    if (securityCheck?.required && (!proof || searchParams.has("token"))) {
      setError("Valide la vérification de sécurité pour continuer.");
      return;
    }
    if (!cleanEmail || !cleanName || !cleanPassword) {
      setError("Merci de remplir le nom, l’email et le mot de passe.");
      return;
    }

    try {
      setActivating(true);

      if (trialTest) {
        const result=await b6("activate",{password:cleanPassword,proof});
        if(!result.activated) throw Error("Activation B.6 non confirmée.");
        sessionStorage.setItem("lgd-b6-email",cleanEmail);
        setPassword("");
        router.replace("/auth/login?b6=1");
        return;
      }
      const consumeRes = await fetch(`${apiBaseUrl}/auth/consume-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify({
          token: activationToken,
          email: cleanEmail,
          password: cleanPassword,
          full_name: cleanName,
          ...(securityCheck?.required ? { turnstile_token: proof } : {}),
        }),
      });
      const consumeData = await consumeRes.json().catch(() => ({}));
      if (!consumeRes.ok) {
        throw new Error(typeof consumeData?.detail === "string" ? consumeData.detail : "Impossible d’activer le compte.");
      }
      const token = consumeData?.access_token || consumeData?.token || "";
      if (!token || consumeData?.auto_login !== true) {
        throw new Error("Compte activé. Connecte-toi avec ton mot de passe.");
      }

      if (typeof window !== "undefined" && token) {
        window.localStorage.setItem("access_token", token);
        window.localStorage.setItem("lgd_token", token);
      }

      setSuccess("Compte activé avec succès. Redirection vers le dashboard...");
      router.replace("/dashboard");
    } catch (err: any) {
      setError(err?.message || "Une erreur est survenue.");
    } finally {
      setActivating(false);
      if (securityCheck?.required) {
        setProof("");
        setChallengeRevision(v => v + 1);
      }
    }
  }

  useEffect(() => {
    if (trialTest) return;
    if (activationToken) {
      checkToken(activationToken);
      return;
    }

    setAccessChecked(false);
    setTokenChecked(false);
    setPendingInfo(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activationToken,trialTest]);

  if(trialTest && !testReady) return (
    <main className="grid min-h-screen place-items-center bg-[#101114] p-4 text-white">
      <form className="w-full max-w-md rounded-3xl border border-yellow-400/30 bg-[#191a1d] p-7" onSubmit={async e=>{
        e.preventDefault();
        if(checking)return;
        const field=e.currentTarget.elements.namedItem("ticket") as HTMLInputElement;
        const code=field.value.trim();field.value="";
        setChecking(true);setError("");
        try{
          const data=await b6("exchange",{code});
          if(!data.turnstile?.required || !data.turnstile.cdata || !data.turnstile.site_key ||
            data.turnstile.action!=="lgd_trial_activation" || !data.email)throw Error("Session de test incomplète.");
          setEmail(data.email);setFullName("LGD B6");setSecurityCheck(data.turnstile);
          setPendingInfo({email:data.email,plan:"azur",access_type:"trial",has_access:true});
          setAccessChecked(true);setTokenChecked(true);setTestReady(true);
        }catch(e){setError(e instanceof Error?e.message:"Accès refusé.")}
        finally{setChecking(false)}
      }}>
        <strong className="text-[#f4cd76]">LGD · PRÉPRODUCTION · B.6</strong>
        <h1 className="my-4 text-2xl font-bold">Activer un essai temporaire</h1>
        <label>Code à usage unique fourni par Render
          <input required name="ticket" autoComplete="off" type="password" maxLength={64} className="my-4 w-full rounded-xl bg-black p-3"/>
        </label>
        <p>Ne saisis aucune clé permanente ici.</p>
        <button disabled={checking} className="my-4 rounded-xl bg-[#f4cd76] p-3 font-bold text-black">Valider mon code</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#030303] text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-20 top-20 h-72 w-72 rounded-full bg-[#f5b700]/10 blur-3xl" />
        <div className="absolute right-[-80px] top-[-40px] h-80 w-80 rounded-full bg-[#f5b700]/8 blur-3xl" />
        <div className="absolute bottom-[-90px] right-[8%] h-72 w-72 rounded-full bg-[#7c3aed]/10 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-6xl items-center px-4 py-10 md:px-8">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <section className="rounded-[30px] border border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),rgba(255,255,255,0.015))] p-8 shadow-[0_0_35px_rgba(0,0,0,0.45)]">
            <div className="mb-6 flex items-start gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[#f5b700]/30 bg-[linear-gradient(180deg,rgba(245,191,33,0.22),rgba(245,191,33,0.06))] text-2xl text-[#f5b700] shadow-[0_0_24px_rgba(245,183,0,0.15)]">
                <FaKey />
              </div>

              <div>
                <h1 className="text-3xl font-black text-white md:text-4xl">
                  Finaliser mon compte <span className="text-[#f5b700]">LGD</span>
                </h1>
                <p className="mt-2 text-white/70">
                  Définis maintenant ton mot de passe pour activer ton accès acheté ou ton essai.
                </p>
              </div>
            </div>

            {(!activationToken || tokenInvalid) ? (
              <div className="rounded-[24px] border border-red-700/40 bg-red-950/25 p-6 shadow-[0_0_28px_rgba(127,29,29,0.22)]">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border border-red-500/30 bg-red-500/10 text-xl text-red-200">
                    <FaKey />
                  </div>

                  <div>
                    <h2 className="text-xl font-black text-white">
                      {activationToken ? "Ce lien ne permet pas de finaliser ton compte" : "Ton lien sécurisé est nécessaire"}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-red-100/80">
                      {tokenInvalidMessage || "Ouvre le lien reçu par email lors de ton achat ou de ta demande d’essai."}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-white/62">
                      Pour protéger ton accès LGD, chaque lien est personnel, temporaire et utilisable une seule fois.
                    </p>
                  </div>
                </div>

                <a
                  href="mailto:contact@legenerateurdigital.fr?subject=LGD%20-%20Lien%20d%27activation"
                  className="mt-6 flex w-full items-center justify-center gap-3 rounded-[20px] bg-[#f5bf21] px-6 py-4 text-center text-base font-black text-black transition hover:brightness-105"
                >
                  <FaRedo className="text-sm" />
                  Contacter le support LGD
                </a>

                <p className="mt-4 text-center text-xs text-white/70">
                  Déjà inscrit ? <Link href="/auth/forgot-password" className="text-[#f5b700] underline">Réinitialiser mon mot de passe</Link>.
                  Une nouvelle demande d’essai ne prolonge pas un accès existant.
                </p>
              </div>
            ) : (
            <form onSubmit={handleActivate} className="space-y-5">
            {trialTest && <p className="mb-4 text-[#f4cd76]">B.6 · Choisis un mot de passe jetable et réutilise-le à la connexion suivante.</p>}
              <div className="group flex items-center gap-3 rounded-[20px] border border-white/14 bg-black/45 px-5 py-4">
                <FaEnvelope className="shrink-0 text-white/45" />
                <input
                  type="email"
                  value={email}
                  readOnly
                  autoComplete="email"
                  placeholder="Email du lien sécurisé"
                  className="w-full bg-transparent text-base text-white outline-none placeholder:text-white/45"
                />
              </div>

              <div className="rounded-[18px] border border-[#f5b700]/25 bg-[#f5b700]/8 px-5 py-3 text-sm text-[#f8d66f]">
                {checking || !tokenChecked ? "Vérification du lien sécurisé..." : "Lien sécurisé validé."}
              </div>

              <div className="group flex items-center gap-3 rounded-[20px] border border-white/14 bg-black/45 px-5 py-4">
                <FaUser className="shrink-0 text-white/45" />
                <input
                  type="text"
                  readOnly={trialTest}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nom et prénom"
                  className="w-full bg-transparent text-base text-white outline-none placeholder:text-white/45"
                />
              </div>

              <div className="group flex items-center gap-3 rounded-[20px] border border-white/14 bg-black/45 px-5 py-4">
                <FaLock className="shrink-0 text-white/45" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  autoComplete="new-password"
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Choisis ton mot de passe LGD"
                  className="w-full bg-transparent text-base text-white outline-none placeholder:text-white/45"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-white/45 transition hover:text-[#f5b700]"
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>

              {accessChecked && securityCheck?.required && securityCheck.site_key && securityCheck.action && !searchParams.has("token") ? (
                <TrialTurnstile
                  key={challengeRevision}
                  cData={trialTest ? securityCheck.cdata : undefined}
                  siteKey={securityCheck.site_key}
                  action={securityCheck.action}
                  onProof={setProof}
                />
              ) : null}

              <button
                type="submit"
                disabled={activating || checking || !tokenChecked || !accessChecked || tokenInvalid || Boolean(securityCheck?.required && (!proof || searchParams.has("token")))}
                className="flex w-full items-center justify-center gap-3 rounded-[20px] bg-[#f5bf21] px-6 py-4 text-center text-xl font-black text-black transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {activating ? "Activation..." : "Activer mon compte"}
                <FaArrowRight className="text-lg" />
              </button>
            </form>

            )}
            {error ? (
              <div className="mt-5 rounded-[18px] border border-red-700/40 bg-red-950/35 px-4 py-3 text-sm text-red-100">
                {error}
              </div>
            ) : null}

            {success ? (
              <div className="mt-5 rounded-[18px] border border-emerald-700/40 bg-emerald-950/35 px-4 py-3 text-sm text-emerald-100">
                {success}
              </div>
            ) : null}

            <p className="mt-6 text-center text-sm text-white/60">
              Déjà activé ? <Link href="/auth/login" className="font-semibold text-[#f5b700]">Se connecter</Link>
            </p>
          </section>

          <section className="relative overflow-hidden rounded-[30px] border border-[#f5b700]/25 bg-[linear-gradient(180deg,rgba(245,183,0,0.08),rgba(255,255,255,0.02))] p-8 shadow-[0_0_35px_rgba(245,183,0,0.12)]">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute right-8 top-8 h-44 w-44 rounded-full bg-[#f5b700]/10 blur-3xl" />
              <div className="absolute bottom-6 left-6 h-36 w-36 rounded-full bg-[#7c3aed]/10 blur-3xl" />
            </div>

            <div className="relative">
              <h2 className="text-4xl font-black leading-none text-white md:text-5xl">
                Activation <span className="block text-[#f5b700]">ultra simple</span>
              </h2>

              <p className="mt-4 max-w-2xl text-lg leading-8 text-white/80">
                LGD détecte ton achat ou ton essai, puis te laisse créer ton mot de passe
                directement sur la plateforme. Une fois activé, ton plan et tes quotas sont
                appliqués automatiquement.
              </p>

              <div className="mt-8 space-y-4">
                <div className="flex items-start gap-4 rounded-[20px] border border-white/10 bg-black/20 px-4 py-4">
                  <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/12 bg-black/45 text-[#f5b700]">
                    <FaEnvelope />
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">1. Vérifie ton email</div>
                    <div className="mt-1 text-white/65">
                      {activationToken
                        ? "Le lien contient un token unique et sécurisé."
                        : "Ouvre le lien individuel envoyé à ton adresse email."}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-[20px] border border-white/10 bg-black/20 px-4 py-4">
                  <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/12 bg-black/45 text-[#f5b700]">
                    <FaLock />
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">2. Choisis ton mot de passe</div>
                    <div className="mt-1 text-white/65">
                      Ton mot de passe LGD est créé ici, jamais dans Systeme.io.
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-4 rounded-[20px] border border-white/10 bg-black/20 px-4 py-4">
                  <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-white/12 bg-black/45 text-[#f5b700]">
                    <FaCheckCircle />
                  </div>
                  <div>
                    <div className="text-lg font-bold text-white">3. Accès immédiat</div>
                    <div className="mt-1 text-white/65">
                      Ton plan, tes quotas et ton compte sont activés automatiquement.
                    </div>
                  </div>
                </div>
              </div>

              {(!activationToken || tokenInvalid) ? (
                <div className="mt-8 rounded-[22px] border border-red-700/35 bg-red-950/25 px-5 py-5">
                  <div className="text-sm uppercase tracking-[0.24em] text-red-200/85">
                    lien non valide
                  </div>
                  <p className="mt-3 text-sm leading-6 text-red-100/80">
                    Utilise ton lien reçu par email ou contacte le support LGD. Si ton compte existe déjà, connecte-toi.
                  </p>
                </div>
              ) : accessChecked && pendingInfo?.has_access ? (
                <div className="mt-8 rounded-[22px] border border-[#f5b700]/18 bg-[linear-gradient(180deg,rgba(255,186,8,0.08),rgba(255,255,255,0.02))] px-5 py-5">
                  <div className="text-sm uppercase tracking-[0.24em] text-[#f5b700]/85">
                    accès détecté
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Type d’accès</div>
                      <div className="font-bold text-white">{pendingInfo.access_type || "—"}</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Plan</div>
                      <div className="font-bold text-white">{pendingInfo.plan || "—"}</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Statut</div>
                      <div className="font-bold text-white">{pendingInfo.status || "—"}</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Email</div>
                      <div className="font-bold text-white break-all">{pendingInfo.email || email}</div>
                    </div>
                  </div>
                </div>
              ) : tokenChecked && activationToken && !error ? (
                <div className="mt-8 rounded-[22px] border border-[#f5b700]/18 bg-[linear-gradient(180deg,rgba(255,186,8,0.08),rgba(255,255,255,0.02))] px-5 py-5">
                  <div className="text-sm uppercase tracking-[0.24em] text-[#f5b700]/85">
                    lien sécurisé validé
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Type d’accès</div>
                      <div className="font-bold text-white">{pendingInfo?.access_type || "activation sécurisée"}</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Plan</div>
                      <div className="font-bold text-white">{pendingInfo?.plan || "—"}</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Statut</div>
                      <div className="font-bold text-white">token_valid</div>
                    </div>
                    <div className="rounded-[16px] border border-white/10 bg-black/20 px-4 py-3">
                      <div className="text-white/55">Email</div>
                      <div className="font-bold text-white break-all">{pendingInfo?.email || email}</div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function ActivateAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#030303] text-white flex items-center justify-center">
          Chargement de l’activation LGD...
        </div>
      }
    >
      <ActivateAccountInner />
    </Suspense>
  );
}
