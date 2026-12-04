"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LayerData } from "../v5/types/layers";
import EditorLayout from "../v5/ui/EditorLayout";
import SchedulePlannerModal from "../ui/SchedulePlannerModal";
import useSchedulePlanner from "../v5/hooks/useSchedulePlanner";
import { renderEditorCreationToDataUrl } from "../utils/downloadEditorCreation";

interface Props {
  mobileToolsOpen?: boolean;
  onCloseMobileTools?: () => void;

  // ✅ Coach brief (Alex V2) — optional
  brief?: string;
  missionId?: string;

  // ✅ snapshot vivant pour archiver sans relire un localStorage incomplet
  onSnapshot?: (snapshot: { ui?: any; slides: any[] }) => void;
}

const LS_CARROUSEL = "lgd_editor_carrousel_draft_v5";
const LS_CARROUSEL_ACTIVE_SLIDE = "lgd_editor_carrousel_active_slide_v5";

// Copilot toggle (persisted)
const LS_CARROUSEL_COPILOT_OPEN = "lgd_editor_carrousel_copilot_open_v5";

// Brief banner dismissed (per user)
const LS_BRIEF_DISMISSED = "lgd_editor_brief_dismissed";
const LGD_EDITOR_LOAD_DRAFT_EVENT = "lgd:editor:load-draft";

type SlideDraft = {
  id: string;
  layers: LayerData[];
};

/** =========================
 *  IA Copilot (SAFE / texte-only)
 *  - utilise /ai/text/rewrite existant
 *  - ne touche PAS au moteur canvas
 *  - CARROUSEL : slide active uniquement
 *  ========================= */

type Network = "Instagram" | "TikTok" | "LinkedIn" | "Facebook";
type Objective = "Attirer" | "Éduquer" | "Convertir" | "Story" | "Engagement";
type Angle =
  | "MRR débutant"
  | "Produit digital"
  | "Objection"
  | "Storytelling"
  | "Preuve"
  | "Tutoriel"
  | "Erreur fréquente"
  | "Mindset / discipline";


type SocialPromptTemplate = {
  id: string;
  category: string;
  title: string;
  description: string;
  idea: string;
  network: Network;
  objective: Objective;
  angle: Angle;
  tone: string;
  maxChars: number;
};

const SOCIAL_PROMPT_LIBRARY: SocialPromptTemplate[] = [
  {
    "id": "hook-interruption",
    "category": "Hooks psychologiques",
    "title": "Interruption pattern",
    "description": "Casser le scroll avec une phrase qui surprend sans faire putaclic.",
    "idea": "Crée un post qui interrompt le scroll dès la première ligne. Le contenu doit montrer que le vrai problème n'est pas le manque d'informations, mais le manque d'ordre et d'exécution. Termine par un CTA doux qui invite à sauvegarder ou commenter.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Objection",
    "tone": "premium, direct, lucide, anti-blabla, orienté déclic",
    "maxChars": 900
  },
  {
    "id": "hook-verite-derangeante",
    "category": "Hooks psychologiques",
    "title": "Vérité dérangeante",
    "description": "Dire une vérité marketing que l'audience sent déjà mais n'ose pas formuler.",
    "idea": "Crée un post autour d'une vérité dérangeante : beaucoup de personnes n'ont pas besoin d'une nouvelle stratégie, mais d'appliquer une seule action simple. Le ton doit être respectueux, ferme et premium.",
    "network": "LinkedIn",
    "objective": "Attirer",
    "angle": "Erreur fréquente",
    "tone": "expert, premium, franc, sans jugement",
    "maxChars": 1100
  },
  {
    "id": "hook-frustration",
    "category": "Hooks psychologiques",
    "title": "Frustration silencieuse",
    "description": "Transformer une frustration quotidienne en accroche engageante.",
    "idea": "Crée un post qui parle à une personne frustrée de consommer du contenu business sans avancer. Ouvre par une phrase très reconnaissable, puis explique le blocage avec empathie et termine sur une action simple.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "MRR débutant",
    "tone": "empathique, concret, premium, orienté action",
    "maxChars": 1000
  },
  {
    "id": "hook-curiosite",
    "category": "Hooks psychologiques",
    "title": "Curiosité stratégique",
    "description": "Créer une tension de curiosité sans promesse magique.",
    "idea": "Crée un post qui donne envie de lire jusqu'au bout avec une promesse claire : comprendre pourquoi une méthode simple exécutée vaut mieux que dix idées accumulées. Le contenu doit rester crédible et orienté marketing digital.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Produit digital",
    "tone": "curieux, premium, structuré, crédible",
    "maxChars": 1000
  },
  {
    "id": "hook-aspiration",
    "category": "Hooks psychologiques",
    "title": "Aspiration crédible",
    "description": "Faire rêver sans tomber dans le revenu magique.",
    "idea": "Crée un post qui montre une aspiration réaliste : reprendre de la clarté, publier avec intention, construire une première action marketing concrète. Pas de promesse de richesse rapide.",
    "network": "Facebook",
    "objective": "Attirer",
    "angle": "Mindset / discipline",
    "tone": "inspirant, réaliste, humain, premium",
    "maxChars": 1000
  },
  {
    "id": "hook-erreur",
    "category": "Hooks psychologiques",
    "title": "Erreur fréquente",
    "description": "Transformer une erreur en prise de conscience utile.",
    "idea": "Crée un post sur l'erreur de vouloir tout comprendre avant d'agir. Montre pourquoi cette logique bloque l'exécution, puis propose une prochaine étape simple.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Erreur fréquente",
    "tone": "pédagogique, lucide, premium, actionnable",
    "maxChars": 1000
  },
  {
    "id": "hook-confession",
    "category": "Hooks psychologiques",
    "title": "Confession marketing",
    "description": "Utiliser un angle confession pour créer proximité et confiance.",
    "idea": "Crée un post style confession professionnelle : 'j'ai longtemps cru que...' puis montre une prise de conscience liée au marketing digital, aux contenus ou aux offres. Termine par un CTA engagement.",
    "network": "Facebook",
    "objective": "Story",
    "angle": "Storytelling",
    "tone": "authentique, sobre, premium, humain",
    "maxChars": 1200
  },
  {
    "id": "hook-anti-mythe",
    "category": "Hooks psychologiques",
    "title": "Anti-mythe social media",
    "description": "Démonter une fausse croyance sans agressivité.",
    "idea": "Crée un post qui démonte le mythe : il faut publier tous les jours pour vendre. Explique que la clarté du message, l'angle et l'appel à l'action comptent davantage que la quantité.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "expert, calme, premium, anti-bullshit",
    "maxChars": 1200
  },
  {
    "id": "hook-tension-cognitive",
    "category": "Hooks psychologiques",
    "title": "Tension cognitive",
    "description": "Opposer deux idées pour déclencher la lecture.",
    "idea": "Crée un post basé sur une tension : plus on accumule de conseils, moins on agit. Explique pourquoi cela arrive et comment reprendre une action claire.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Objection",
    "tone": "lucide, premium, psychologique, concret",
    "maxChars": 1000
  },
  {
    "id": "hook-avant-apres",
    "category": "Hooks psychologiques",
    "title": "Contraste avant/après",
    "description": "Montrer le passage de la confusion à l'action.",
    "idea": "Crée un post avant/après : avant, l'audience saute d'une idée à l'autre ; après, elle suit une action simple avec un objectif clair. Le rendu doit être visuel et facile à lire.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Tutoriel",
    "tone": "clair, visuel, premium, structuré",
    "maxChars": 1000
  },
  {
    "id": "engagement-commentaire",
    "category": "Psychologie & engagement",
    "title": "Commentaire intelligent",
    "description": "Faire commenter sans question basique.",
    "idea": "Crée un post qui pousse les lecteurs à commenter leur principal blocage business sans les mettre mal à l'aise. La question finale doit être simple, humaine et utile pour qualifier les prospects.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Objection",
    "tone": "humain, engageant, premium, sans jugement",
    "maxChars": 900
  },
  {
    "id": "engagement-debat-soft",
    "category": "Psychologie & engagement",
    "title": "Débat intelligent",
    "description": "Créer une discussion sans polémique cheap.",
    "idea": "Crée un post qui lance un débat soft : faut-il apprendre plus ou exécuter mieux ? Le post doit rester respectueux et inviter à partager son avis.",
    "network": "LinkedIn",
    "objective": "Attirer",
    "angle": "Preuve",
    "tone": "expert, nuancé, premium, engageant",
    "maxChars": 1100
  },
  {
    "id": "engagement-validation",
    "category": "Psychologie & engagement",
    "title": "Validation émotionnelle",
    "description": "Faire sentir au lecteur qu'il n'est pas seul.",
    "idea": "Crée un post qui valide la fatigue mentale des personnes qui essaient de construire un business digital après plusieurs formations. Pas de culpabilisation, juste une reconnaissance précise puis une action simple.",
    "network": "Facebook",
    "objective": "Story",
    "angle": "MRR débutant",
    "tone": "empathique, profond, premium, rassurant",
    "maxChars": 1200
  },
  {
    "id": "engagement-miroir",
    "category": "Psychologie & engagement",
    "title": "Miroir psychologique",
    "description": "Décrire exactement le comportement du prospect.",
    "idea": "Crée un post miroir : ouvrir plusieurs onglets, sauvegarder des contenus, prendre des notes, puis repousser l'action. Termine par un CTA qui invite à identifier sa première action.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Storytelling",
    "tone": "précis, humain, premium, très concret",
    "maxChars": 1000
  },
  {
    "id": "engagement-appartenance",
    "category": "Psychologie & engagement",
    "title": "Appartenance",
    "description": "Créer un sentiment de communauté autour d'un problème commun.",
    "idea": "Crée un post qui rassemble les personnes qui veulent construire un business digital sans se perdre dans les promesses faciles. Le ton doit créer confiance et appartenance.",
    "network": "Facebook",
    "objective": "Story",
    "angle": "Produit digital",
    "tone": "communautaire, premium, sincère, fédérateur",
    "maxChars": 1100
  },
  {
    "id": "engagement-choix",
    "category": "Psychologie & engagement",
    "title": "Choix impossible",
    "description": "Faire réagir sur une décision stratégique simple.",
    "idea": "Crée un post qui demande au lecteur de choisir entre deux priorités : créer plus de contenu ou clarifier son offre. Explique pourquoi ce choix révèle souvent le vrai blocage.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Objection",
    "tone": "stratégique, premium, engageant, clair",
    "maxChars": 1100
  },
  {
    "id": "authority-framework",
    "category": "Autorité / expertise",
    "title": "Framework expert",
    "description": "Présenter une méthode simple et mémorisable.",
    "idea": "Crée un post d'autorité qui présente un framework en 3 étapes pour transformer une idée en contenu qui attire, éduque et convertit. Le ton doit être expert mais accessible.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "expert, premium, pédagogique, structuré",
    "maxChars": 1300
  },
  {
    "id": "authority-cas-client",
    "category": "Autorité / expertise",
    "title": "Mini étude de cas",
    "description": "Montrer une transformation sans inventer de chiffres irréalistes.",
    "idea": "Crée un post type mini étude de cas fictive et crédible : une personne dispersée clarifie son message, crée un contenu utile et obtient plus d'engagement qualifié. Pas de chiffre magique.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "crédible, premium, concret, orienté preuve",
    "maxChars": 1300
  },
  {
    "id": "authority-coulisses",
    "category": "Autorité / expertise",
    "title": "Coulisses stratégie",
    "description": "Montrer comment réfléchir comme un marketeur.",
    "idea": "Crée un post coulisses qui montre comment choisir un angle de contenu avant de publier : audience, douleur, croyance, CTA. Le lecteur doit apprendre une vraie logique marketing.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "expert, clair, premium, utile",
    "maxChars": 1200
  },
  {
    "id": "authority-erreur-client",
    "category": "Autorité / expertise",
    "title": "Erreur client fréquente",
    "description": "Montrer une erreur sans rabaisser l'audience.",
    "idea": "Crée un post expliquant une erreur fréquente : parler de son outil au lieu de parler du problème du prospect. Donne une correction simple et actionnable.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Erreur fréquente",
    "tone": "pédagogique, premium, direct, bienveillant",
    "maxChars": 1200
  },
  {
    "id": "authority-positionnement",
    "category": "Autorité / expertise",
    "title": "Positionnement premium",
    "description": "Clarifier pourquoi un bon message vaut mieux qu'un joli visuel.",
    "idea": "Crée un post d'autorité qui explique que le design attire, mais que le message convertit. Fais le lien avec l'importance du hook, du problème, de la promesse et du CTA.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "premium, expert, clair, orienté conversion",
    "maxChars": 1200
  },
  {
    "id": "conversion-dm",
    "category": "Conversion douce",
    "title": "CTA DM naturel",
    "description": "Amener vers le DM sans forcing.",
    "idea": "Crée un post qui donne envie d'envoyer un DM pour obtenir une ressource ou un diagnostic. Le CTA doit être doux, humain et précis.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "Produit digital",
    "tone": "humain, premium, orienté confiance, soft sell",
    "maxChars": 1000
  },
  {
    "id": "conversion-commentaire",
    "category": "Conversion douce",
    "title": "CTA commentaire qualifiant",
    "description": "Faire commenter un mot-clé utile.",
    "idea": "Crée un post qui mène naturellement vers un commentaire mot-clé. Le mot-clé doit être lié à une ressource gratuite ou un plan d'action clair.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "MRR débutant",
    "tone": "direct, premium, simple, non agressif",
    "maxChars": 1000
  },
  {
    "id": "conversion-lead-magnet",
    "category": "Conversion douce",
    "title": "Lead magnet social",
    "description": "Transformer un post en capture indirecte de leads.",
    "idea": "Crée un post qui vend l'envie de recevoir un guide gratuit. Le contenu doit montrer le problème, la micro-transformation du guide et finir par un CTA clair.",
    "network": "Facebook",
    "objective": "Convertir",
    "angle": "Produit digital",
    "tone": "conversion douce, premium, clair, rassurant",
    "maxChars": 1100
  },
  {
    "id": "conversion-soft-sell",
    "category": "Conversion douce",
    "title": "Vente douce",
    "description": "Parler d'une offre sans vendre frontalement.",
    "idea": "Crée un post de vente douce qui explique pourquoi une personne bloquée a besoin d'un chemin guidé plutôt que d'un outil IA brut. Respecte les autres outils, mais différencie LGD.",
    "network": "LinkedIn",
    "objective": "Convertir",
    "angle": "Objection",
    "tone": "respectueux, premium, stratégique, crédible",
    "maxChars": 1300
  },
  {
    "id": "conversion-transition-offre",
    "category": "Conversion douce",
    "title": "Transition vers offre",
    "description": "Faire passer d'un contenu éducatif à une prochaine étape logique.",
    "idea": "Crée un post qui commence par une idée éducative, puis amène naturellement vers une offre ou une ressource. La transition doit être fluide et non commerciale agressive.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "Tutoriel",
    "tone": "fluide, premium, utile, orienté action",
    "maxChars": 1100
  },
  {
    "id": "carousel-mini-plan",
    "category": "Carrousel premium",
    "title": "Mini-plan 5 slides",
    "description": "Créer un carrousel clair et actionnable.",
    "idea": "Crée une structure de carrousel en 5 slides pour aider une personne dispersée à reprendre une action marketing claire cette semaine. Une idée forte par slide, CTA final simple.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "clair, premium, structuré, actionnable",
    "maxChars": 1400
  },
  {
    "id": "carousel-erreur-solution",
    "category": "Carrousel premium",
    "title": "Erreur → solution",
    "description": "Transformer une erreur en progression slide par slide.",
    "idea": "Crée un carrousel : slide 1 hook, slide 2 erreur, slide 3 conséquence, slide 4 correction, slide 5 action. Sujet : consommer trop de contenu sans agir.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Erreur fréquente",
    "tone": "pédagogique, visuel, premium, concret",
    "maxChars": 1400
  },
  {
    "id": "carousel-avant-apres",
    "category": "Carrousel premium",
    "title": "Avant / après",
    "description": "Visualiser une transformation simple.",
    "idea": "Crée un carrousel avant/après sur la différence entre une personne qui empile des idées et une personne qui suit un plan marketing simple. CTA final vers guide gratuit.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "Preuve",
    "tone": "premium, clair, motivant, réaliste",
    "maxChars": 1400
  },
  {
    "id": "carousel-storytelling",
    "category": "Carrousel premium",
    "title": "Storytelling carrousel",
    "description": "Créer une histoire courte en slides.",
    "idea": "Crée un carrousel storytelling sur une personne qui pense avoir besoin d'une nouvelle formation, puis comprend qu'elle a surtout besoin d'un ordre d'action clair.",
    "network": "Instagram",
    "objective": "Story",
    "angle": "Storytelling",
    "tone": "narratif, empathique, premium, déclic",
    "maxChars": 1500
  },
  {
    "id": "carousel-framework",
    "category": "Carrousel premium",
    "title": "Framework 5 étapes",
    "description": "Créer une structure mémorisable.",
    "idea": "Crée un carrousel avec un framework en 5 étapes : attirer, clarifier, structurer, publier, convertir. Chaque slide doit être courte et utile.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "expert, premium, structuré, mémorisable",
    "maxChars": 1500
  },
  {
    "id": "persona-salarie",
    "category": "Personas marketing",
    "title": "Salarié épuisé",
    "description": "Parler à une personne qui veut avancer sans tout quitter.",
    "idea": "Crée un post pour un salarié fatigué qui veut construire une activité digitale progressivement, sans quitter son travail du jour au lendemain. Ton réaliste et rassurant.",
    "network": "Facebook",
    "objective": "Convertir",
    "angle": "Mindset / discipline",
    "tone": "empathique, premium, réaliste, sans promesse magique",
    "maxChars": 1100
  },
  {
    "id": "persona-parent",
    "category": "Personas marketing",
    "title": "Parent débordé",
    "description": "Parler à un parent qui manque de temps.",
    "idea": "Crée un post pour un parent qui veut avancer dans le digital malgré peu de temps, de la fatigue et beaucoup de responsabilités. Mets l'accent sur une action courte et claire.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "Storytelling",
    "tone": "humain, premium, concret, encourageant",
    "maxChars": 1100
  },
  {
    "id": "persona-coach",
    "category": "Personas marketing",
    "title": "Coach débutant",
    "description": "Aider un coach à publier sans se sentir illégitime.",
    "idea": "Crée un post pour un coach débutant qui a peur de publier parce qu'il ne se sent pas assez expert. Montre comment partager une idée utile sans prétendre tout savoir.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Objection",
    "tone": "rassurant, premium, expert, humain",
    "maxChars": 1200
  },
  {
    "id": "persona-entrepreneur-bloque",
    "category": "Personas marketing",
    "title": "Entrepreneur bloqué",
    "description": "Parler à un entrepreneur qui réfléchit trop.",
    "idea": "Crée un post pour un entrepreneur qui a une offre, des idées et des outils, mais qui reste bloqué par manque de priorité. Le post doit l'aider à choisir une première action.",
    "network": "LinkedIn",
    "objective": "Convertir",
    "angle": "Produit digital",
    "tone": "stratégique, premium, direct, utile",
    "maxChars": 1200
  },
  {
    "id": "persona-freelance",
    "category": "Personas marketing",
    "title": "Freelance invisible",
    "description": "Aider un freelance à créer un contenu qui attire des prospects.",
    "idea": "Crée un post pour un freelance qui sait faire son métier mais ne sait pas comment se rendre visible sans se vendre lourdement. Angle : contenu utile + preuve + CTA doux.",
    "network": "LinkedIn",
    "objective": "Convertir",
    "angle": "Preuve",
    "tone": "professionnel, premium, concret, non agressif",
    "maxChars": 1200
  },
  {
    "id": "persona-mrr",
    "category": "Personas marketing",
    "title": "MRR / affiliation bloqué",
    "description": "Parler aux acheteurs de formations sans résultat.",
    "idea": "Crée un post pour une personne qui a acheté des formations MRR, affiliation ou IA, mais qui n'a pas encore de système simple pour agir. Reconnais la fatigue et propose une étape claire.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "MRR débutant",
    "tone": "empathique, direct, premium, anti-bullshit",
    "maxChars": 1100
  },
  {
    "id": "persona-createur",
    "category": "Personas marketing",
    "title": "Créateur de contenu dispersé",
    "description": "Aider un créateur à arrêter de poster au hasard.",
    "idea": "Crée un post pour un créateur qui publie sans stratégie claire. Explique la différence entre poster pour exister et publier pour construire une relation puis convertir.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Produit digital",
    "tone": "clair, premium, stratégique, actionnable",
    "maxChars": 1100
  },
  {
    "id": "persona-audience-froide",
    "category": "Personas marketing",
    "title": "Audience froide",
    "description": "Créer un contenu pour des gens qui ne connaissent pas encore l'offre.",
    "idea": "Crée un post pour audience froide : ne vends pas tout de suite. Commence par une douleur précise, crée de la confiance et propose une ressource ou une action simple.",
    "network": "Facebook",
    "objective": "Attirer",
    "angle": "Objection",
    "tone": "pédagogique, premium, doux, accessible",
    "maxChars": 1100
  },
  {
    "id": "strategy-nurturing",
    "category": "Stratégie contenu",
    "title": "Nurturing audience",
    "description": "Créer un post qui nourrit la confiance avant la vente.",
    "idea": "Crée un post de nurturing qui aide l'audience à comprendre son blocage sans vendre immédiatement. Le contenu doit augmenter la confiance et préparer une future conversion.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "stratégique, premium, patient, utile",
    "maxChars": 1200
  },
  {
    "id": "strategy-autorite-long-terme",
    "category": "Stratégie contenu",
    "title": "Autorité long terme",
    "description": "Installer une expertise durable.",
    "idea": "Crée un post qui installe l'autorité sur le long terme : expliquer une idée simple mais profonde que l'audience peut réutiliser. Pas de buzzword, pas d'exagération.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "expert, posé, premium, durable",
    "maxChars": 1300
  },
  {
    "id": "strategy-acquisition",
    "category": "Stratégie contenu",
    "title": "Acquisition audience",
    "description": "Créer un contenu qui attire de nouvelles personnes qualifiées.",
    "idea": "Crée un post d'acquisition pour attirer des personnes intéressées par le marketing digital, l'IA et les revenus complémentaires, sans promesse irréaliste.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Produit digital",
    "tone": "accessible, premium, clair, orienté audience",
    "maxChars": 1100
  },
  {
    "id": "strategy-conversion-organique",
    "category": "Stratégie contenu",
    "title": "Conversion organique",
    "description": "Transformer l'attention en prochaine action.",
    "idea": "Crée un post qui transforme une prise de conscience en action organique : sauvegarde, commentaire, DM ou inscription à un guide. Le CTA doit être naturel.",
    "network": "Instagram",
    "objective": "Convertir",
    "angle": "Objection",
    "tone": "conversion douce, premium, clair, orienté action",
    "maxChars": 1100
  },
  {
    "id": "strategy-relationnel",
    "category": "Stratégie contenu",
    "title": "Contenu relationnel",
    "description": "Créer proximité et confiance sans vendre.",
    "idea": "Crée un post relationnel qui montre une compréhension fine du quotidien de l'audience : fatigue, doutes, surcharge d'idées. Termine par une question simple et humaine.",
    "network": "Facebook",
    "objective": "Story",
    "angle": "Storytelling",
    "tone": "humain, premium, relationnel, empathique",
    "maxChars": 1200
  }  ,{
    "id": "advice-authority-simple",
    "category": "Conseils expert audience",
    "title": "Conseil d'autorité",
    "description": "Donner un conseil simple que l'audience veut sauvegarder.",
    "idea": "Crée un post conseil d'expert pour l'audience de l'utilisateur. Le contenu doit donner une seule idée forte, simple, crédible et directement applicable aujourd'hui. Objectif : faire paraître l'utilisateur utile, clair et intéressant à suivre, sans jargon ni posture de guru.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "expert accessible, premium, concret, humain, actionnable",
    "maxChars": 1100
  },
  {
    "id": "advice-stop-doing",
    "category": "Conseils expert audience",
    "title": "Arrête de faire ça",
    "description": "Conseil utile sous forme de prise de conscience.",
    "idea": "Crée un post qui commence par ce que l'audience doit arrêter de faire, puis explique quoi faire à la place. Le conseil doit être précis, utile, non culpabilisant et donner envie de commenter ou sauvegarder.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Erreur fréquente",
    "tone": "direct, premium, bienveillant, anti-blabla",
    "maxChars": 1000
  },
  {
    "id": "advice-if-i-started-again",
    "category": "Conseils expert audience",
    "title": "Si je recommençais",
    "description": "Conseil crédible qui installe l'expérience.",
    "idea": "Crée un post 'si je devais recommencer aujourd'hui' adapté au sujet de l'utilisateur. Donne 3 conseils précis que son audience peut appliquer sans se sentir perdue. Pas de promesse magique.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Preuve",
    "tone": "expert, posé, premium, utile, sincère",
    "maxChars": 1300
  },
  {
    "id": "advice-mini-audit",
    "category": "Conseils expert audience",
    "title": "Mini audit",
    "description": "Permet à l'audience de s'auto-diagnostiquer.",
    "idea": "Crée un post mini-audit avec 5 signes qui montrent que l'audience doit corriger son approche. Chaque signe doit être concret, reconnaissable et orienté passage à l'action.",
    "network": "Instagram",
    "objective": "Engagement",
    "angle": "Tutoriel",
    "tone": "clair, premium, diagnostic, concret",
    "maxChars": 1200
  },
  {
    "id": "advice-one-rule",
    "category": "Conseils expert audience",
    "title": "Une règle à retenir",
    "description": "Un principe simple qui renforce l'autorité.",
    "idea": "Crée un post autour d'une règle unique que l'audience devrait retenir pour obtenir un meilleur résultat. Le contenu doit être court, mémorable, utile et crédible.",
    "network": "Facebook",
    "objective": "Éduquer",
    "angle": "Mindset / discipline",
    "tone": "humain, simple, premium, mémorable",
    "maxChars": 950
  },
  {
    "id": "advice-content-routine",
    "category": "Conseils expert audience",
    "title": "Routine contenu",
    "description": "Aider à publier sans page blanche.",
    "idea": "Crée un post qui donne une routine simple pour créer du contenu sans repartir de zéro. L'audience doit sentir qu'elle peut l'appliquer dès aujourd'hui.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "pratique, rassurant, premium, actionnable",
    "maxChars": 1100
  },
  {
    "id": "algo-first-seconds",
    "category": "Algorithmes & publication",
    "title": "Premières secondes",
    "description": "Expliquer pourquoi le début décide souvent de la suite.",
    "idea": "Crée un post conseil qui explique simplement pourquoi les premières secondes ou premières lignes comptent autant. Donne une méthode concrète pour améliorer l'accroche sans faire putaclic.",
    "network": "TikTok",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "pédagogique, direct, moderne, premium",
    "maxChars": 1000
  },
  {
    "id": "algo-watch-time",
    "category": "Algorithmes & publication",
    "title": "Watch time",
    "description": "Rendre la rétention compréhensible.",
    "idea": "Crée un post qui explique le watch time de façon simple et utile. Montre comment structurer un contenu pour donner envie de rester jusqu'au bout.",
    "network": "TikTok",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "expert accessible, clair, concret",
    "maxChars": 1100
  },
  {
    "id": "algo-comments-qualified",
    "category": "Algorithmes & publication",
    "title": "Commentaires qualifiés",
    "description": "Déclencher des réponses utiles sans mendier.",
    "idea": "Crée un post conseil sur la façon de déclencher des commentaires qualifiés. Explique pourquoi une bonne question vaut mieux qu'un CTA générique du type 'tu en penses quoi ?'.",
    "network": "Instagram",
    "objective": "Engagement",
    "angle": "Tutoriel",
    "tone": "premium, stratégique, simple, actionnable",
    "maxChars": 1100
  },
  {
    "id": "algo-posting-time-test",
    "category": "Algorithmes & publication",
    "title": "Heures de publication",
    "description": "Conseil prudent pour tester ses créneaux.",
    "idea": "Crée un post qui explique comment tester ses meilleurs horaires de publication sans suivre aveuglément des règles génériques. Donne une méthode simple sur 14 jours.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "prudent, expert, clair, premium",
    "maxChars": 1200
  },
  {
    "id": "algo-saveable-content",
    "category": "Algorithmes & publication",
    "title": "Contenu sauvegardable",
    "description": "Créer de la valeur que l'audience garde.",
    "idea": "Crée un post qui montre comment produire un contenu que les gens ont envie de sauvegarder : checklist, erreur à éviter, méthode simple, rappel utile. Donne un exemple concret.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "utile, concret, premium, social media manager",
    "maxChars": 1150
  },
  {
    "id": "algo-recycle-one-idea",
    "category": "Algorithmes & publication",
    "title": "Recycler une idée",
    "description": "Transformer une idée en plusieurs formats.",
    "idea": "Crée un post conseil sur comment recycler une idée forte en post, reel, carrousel et story sans lasser l'audience. Donne une structure simple.",
    "network": "LinkedIn",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "stratégique, premium, pratique, clair",
    "maxChars": 1300
  },
  {
    "id": "viral-relatable-truth",
    "category": "Astuces virales",
    "title": "Vérité relatable",
    "description": "Créer le sentiment 'moi aussi'.",
    "idea": "Crée un post viral doux basé sur une situation que beaucoup de personnes vivent mais formulent rarement. Le contenu doit provoquer identification, partage ou commentaire sans être agressif.",
    "network": "Instagram",
    "objective": "Engagement",
    "angle": "Storytelling",
    "tone": "humain, premium, émotionnel, précis",
    "maxChars": 1000
  },
  {
    "id": "viral-unpopular-opinion",
    "category": "Astuces virales",
    "title": "Opinion impopulaire douce",
    "description": "Prise de position forte mais propre.",
    "idea": "Crée un post avec une opinion impopulaire mais mature dans le sujet de l'utilisateur. Le but est de faire réfléchir, pas de provoquer gratuitement.",
    "network": "LinkedIn",
    "objective": "Engagement",
    "angle": "Objection",
    "tone": "assumé, calme, premium, lucide",
    "maxChars": 1200
  },
  {
    "id": "viral-myth-break",
    "category": "Astuces virales",
    "title": "Mythe cassé",
    "description": "Démonter une croyance populaire.",
    "idea": "Crée un post qui casse un mythe courant de la niche de l'utilisateur et propose une vision plus utile, plus simple et plus actionnable.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Erreur fréquente",
    "tone": "expert, accessible, premium, clair",
    "maxChars": 1100
  },
  {
    "id": "viral-shareable-line",
    "category": "Astuces virales",
    "title": "Phrase partageable",
    "description": "Une punchline mémorable sans cliché.",
    "idea": "Crée 12 phrases fortes et partageables sur le sujet de l'utilisateur. Chaque phrase doit être courte, mémorable, utile, sans cliché motivationnel.",
    "network": "Instagram",
    "objective": "Attirer",
    "angle": "Mindset / discipline",
    "tone": "punchy, premium, mémorable, humain",
    "maxChars": 900
  },
  {
    "id": "viral-contrast",
    "category": "Astuces virales",
    "title": "Contraste fort",
    "description": "Opposer deux comportements pour créer un déclic.",
    "idea": "Crée un post basé sur un contraste net entre ce que fait la majorité et ce qui produit vraiment des résultats. Le ton doit être utile et crédible.",
    "network": "Facebook",
    "objective": "Engagement",
    "angle": "Erreur fréquente",
    "tone": "clair, humain, premium, déclic",
    "maxChars": 1050
  },
  {
    "id": "advice-90-plan-overview",
    "category": "Conseils 90 jours",
    "title": "Plan conseils 90 jours",
    "description": "Prépare un calendrier de conseils pour 90 jours.",
    "idea": "Crée un plan éditorial de conseils sur 90 jours pour l'audience de l'utilisateur. Pour chaque semaine : thème, intention, type de conseil, angle principal et objectif. Ne génère pas 90 posts complets : prépare une feuille de route claire et exploitable.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "stratégique, premium, clair, orienté action",
    "maxChars": 1800
  },
  {
    "id": "advice-90-first-week",
    "category": "Conseils 90 jours",
    "title": "Semaine 1 détaillée",
    "description": "7 conseils prêts à générer en live IA.",
    "idea": "Crée la première semaine d'un calendrier de conseils experts : 7 jours, 7 angles différents, 7 objectifs, 7 formats recommandés. Chaque jour doit donner envie de générer le post complet en live IA ensuite.",
    "network": "Instagram",
    "objective": "Éduquer",
    "angle": "Tutoriel",
    "tone": "stratégique, concret, premium, social media manager",
    "maxChars": 1800
  }

];

type CopilotTask = "hooks" | "slideText" | "steps" | "caption" | "cta" | "hashtags" | "rewrite";

function apiBase() {
  return (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");
}

function systemePlansUrl() {
  return (
    process.env.NEXT_PUBLIC_SYSTEME_PLANS_URL ||
    "https://legenerateurdigital.systeme.io/plans"
  ).trim();
}

function openPlans() {
  if (typeof window === "undefined") return;
  const url = systemePlansUrl();
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

function isQuotaError(msg: string) {
  const m = (msg || "").toLowerCase();
  return m.includes("quota") || m.includes("plan") || m.includes("systeme");
}

function getAuthHeaders() {
  if (typeof window === "undefined") return {};
  const token =
    window.localStorage.getItem("lgd_token") ||
    window.localStorage.getItem("access_token") ||
    window.localStorage.getItem("token") ||
    window.localStorage.getItem("jwt") ||
    "";
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function estimateTokens(text: string) {
  const t = (text || "").trim();
  if (!t) return 1;
  return Math.max(1, Math.ceil(t.length / 4));
}

async function consumeCoachQuota(amount: number) {
  const base = apiBase();
  if (!base) return;
  const a = Math.max(1, Math.trunc(Number(amount) || 1));
  const res = await fetch(`${base}/ai-quota/consume?amount=${a}&feature=coach`, {
    method: "POST",
    headers: {
      ...getAuthHeaders(),
    },
    credentials: "include",
  });

  if (!res.ok) {
    let detail = "";
    try {
      const j = await res.json();
      detail = j?.detail || j?.message || "";
    } catch {
      // ignore
    }

    if (res.status === 400) {
      throw new Error(detail || "Quota insuffisant. Veuillez changer de plan.");
    }

    throw new Error(detail || `Erreur IA-Quotas (HTTP ${res.status})`);
  }
}


type SocialAiLiveBlock = {
  role?: "hook" | "body" | "cta" | "slide" | "title" | string;
  text?: string;
};

function cleanLiveText(value: unknown) {
  return String(value || "")
    .replace(/\*\*/g, "")
    .replace(/\r/g, "")
    .replace(/^\s*(HOOK|BODY|CTA|TITRE|LÉGENDE|LEGENDE|SLIDE)\s*[:：-]\s*/gim, "")
    .trim();
}

function liveBlocksToCopilotText(blocks: SocialAiLiveBlock[]) {
  const safeBlocks = Array.isArray(blocks) ? blocks : [];
  const hook = safeBlocks.find((b) => String(b?.role || "").toLowerCase() === "hook")?.text;
  const cta = safeBlocks.find((b) => String(b?.role || "").toLowerCase() === "cta")?.text;
  const body = safeBlocks
    .filter((b) => {
      const role = String(b?.role || "").toLowerCase();
      return role !== "hook" && role !== "cta";
    })
    .map((b) => cleanLiveText(b?.text))
    .filter(Boolean)
    .join("\n\n");

  const parts: string[] = [];
  if (cleanLiveText(hook)) parts.push(`HOOK: ${cleanLiveText(hook)}`);
  if (cleanLiveText(body)) parts.push(`BODY: ${cleanLiveText(body)}`);
  if (cleanLiveText(cta)) parts.push(`CTA: ${cleanLiveText(cta)}`);

  return parts.join("\n\n").trim();
}

async function generateSocialAiLive(args: {
  format: string;
  network: string;
  goal: string;
  objective: string;
  category: string;
  tone: string;
  prompt: string;
  context?: string;
  subject?: string;
}) {
  const base = apiBase();
  if (!base) throw new Error("NEXT_PUBLIC_API_URL manquant");

  const res = await fetch(`${base}/social-ai/live/generate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    credentials: "include",
    body: JSON.stringify({
      format: args.format,
      network: args.network,
      goal: args.goal,
      objective: args.objective,
      category: args.category,
      tone: args.tone,
      prompt: args.prompt,
      brief: args.prompt,
      context: args.context || args.prompt,
      offer: args.subject || args.prompt,
      product: args.subject || args.prompt,
      subject: args.subject || args.prompt,
      cta: "CTA court, humain, naturel, sans pression commerciale.",
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const j = await res.json();
      detail = typeof j?.detail === "string" ? j.detail : JSON.stringify(j?.detail || j);
    } catch {
      detail = await res.text();
    }
    throw new Error(detail || `Social AI LIVE indisponible (HTTP ${res.status})`);
  }

  const data = await res.json().catch(() => ({} as any));
  const out = liveBlocksToCopilotText(data?.blocks || []);
  if (!out) throw new Error("Réponse Social AI LIVE invalide");
  return out;
}


async function aiRewriteText(args: { text: string; tone?: string; max_length?: number }) {
  const base = apiBase();
  if (!base) throw new Error("NEXT_PUBLIC_API_URL manquant");

  const res = await fetch(`${base}/ai/text/rewrite`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    credentials: "include",
    body: JSON.stringify({
      text: args.text,
      tone: args.tone || undefined,
      max_length: args.max_length && args.max_length > 0 ? args.max_length : undefined,
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const j = await res.json();
      detail = j?.detail || j?.message || "";
    } catch {
      // ignore
    }
    throw new Error(detail || `IA indisponible (HTTP ${res.status})`);
  }

  const data = await res.json().catch(() => ({} as any));
  const out = data?.result ?? data?.text ?? data?.output ?? "";
  if (!out || typeof out !== "string") throw new Error("Réponse IA invalide");

  await consumeCoachQuota(estimateTokens(args.text) + estimateTokens(out));
  return out;
}

function safeJsonParse(raw: string | null) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const LGD_IDB_NAME = "lgd_editor_persistence_v1";
const LGD_IDB_STORE = "drafts";

function isIndexedDbDraftMarker(value: any) {
  return !!value && typeof value === "object" && value.__lgd_idb_draft__ === true;
}

function openEditorDraftDB(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);

  return new Promise((resolve) => {
    const request = window.indexedDB.open(LGD_IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LGD_IDB_STORE)) {
        db.createObjectStore(LGD_IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function idbGetEditorDraft(key: string) {
  const db = await openEditorDraftDB();
  if (!db) return null;

  return await new Promise<any>((resolve) => {
    try {
      const tx = db.transaction(LGD_IDB_STORE, "readonly");
      const req = tx.objectStore(LGD_IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => resolve(null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  }).finally(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
  });
}

async function idbSetEditorDraft(key: string, value: any) {
  const db = await openEditorDraftDB();
  if (!db) return false;

  return await new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(LGD_IDB_STORE, "readwrite");
      tx.objectStore(LGD_IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  }).finally(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
  });
}

async function persistEditorDraftDurable(key: string, draft: any) {
  if (typeof window === "undefined") return;

  await idbSetEditorDraft(key, draft);

  try {
    window.localStorage.setItem(key, JSON.stringify(draft ?? {}));
    return;
  } catch {
    // Les créations avec images peuvent dépasser localStorage : IndexedDB devient la vérité.
  }

  try {
    window.localStorage.setItem(key, JSON.stringify({ __lgd_idb_draft__: true, key }));
  } catch {
    // ignore
  }
}

async function loadEditorDraftDurable(key: string) {
  if (typeof window === "undefined") return null;

  const parsed = safeJsonParse(window.localStorage.getItem(key));
  if (parsed && !isIndexedDbDraftMarker(parsed)) return parsed;

  const idbDraft = await idbGetEditorDraft(key);
  return idbDraft || (isIndexedDbDraftMarker(parsed) ? null : parsed);
}

function stableSig(value: any) {
  try {
    return JSON.stringify(value ?? null);
  } catch {
    return "";
  }
}

function hasRenderableCarrouselSlides(slides: any): boolean {
  return (
    Array.isArray(slides) &&
    slides.length > 0 &&
    slides.some((slide: any) => Array.isArray(slide?.layers) && slide.layers.length > 0)
  );
}

function stripNonSerializableUI(input: any): any {
  if (input == null) return input;
  const t = typeof input;
  if (t === "function") return undefined;
  if (t !== "object") return input;

  const anyObj: any = input as any;
  if (anyObj?.nodeType === 1 || anyObj?.tagName || anyObj?.nodeName) return undefined;

  if (Array.isArray(input)) {
    return input
      .map((x) => stripNonSerializableUI(x))
      .filter((x) => x !== undefined);
  }

  const out: any = {};
  for (const [k, v] of Object.entries(anyObj)) {
    if (v === undefined) continue;
    if (k === "runtime" || k === "_runtime" || k === "__runtime") continue;
    if (k === "konva" || k === "_konva" || k === "__konva") continue;
    if (k === "stage" || k === "layer" || k === "node" || k === "ref") continue;
    if (k === "imageElement" || k === "imgEl" || k === "htmlImage") continue;

    const cleaned = stripNonSerializableUI(v);
    if (cleaned !== undefined) out[k] = cleaned;
  }
  return out;
}

function stableSerialize(value: any): string {
  const seen = new WeakSet();

  const normalize = (input: any): any => {
    if (input == null || typeof input !== "object") return input;
    if (seen.has(input)) return undefined;
    seen.add(input);

    if (Array.isArray(input)) return input.map(normalize);

    const out: Record<string, any> = {};
    for (const key of Object.keys(input).sort()) {
      const normalized = normalize(input[key]);
      if (normalized !== undefined) out[key] = normalized;
    }
    return out;
  };

  try {
    return JSON.stringify(normalize(value));
  } catch {
    return String(value);
  }
}

function layersSignature(layers: LayerData[] | null | undefined) {
  return stableSerialize(
    (layers || []).map((l: any) => ({
      id: l?.id,
      type: l?.type,
      src: typeof l?.src === "string" ? l.src : undefined,
      text: typeof l?.text === "string" ? l.text : undefined,
      x: l?.x,
      y: l?.y,
      width: l?.width,
      height: l?.height,
      zIndex: l?.zIndex,
      visible: l?.visible,
      style: l?.style,
    }))
  );
}

function clip(s: string, n = 46) {
  const t = (s || "").replace(/\s+/g, " ").trim();
  if (t.length <= n) return t;
  return t.slice(0, n - 1) + "…";
}

function cryptoId(prefix = "id") {
  const r = Math.random().toString(16).slice(2);
  return `${prefix}-${Date.now()}-${r}`;
}

function ensureSlide(slides: SlideDraft[] | null | undefined): SlideDraft[] {
  if (slides && Array.isArray(slides) && slides.length > 0) return slides;
  return [{ id: cryptoId("slide"), layers: [] }];
}

function extractTextFromLayers(layers: LayerData[]) {
  return (layers || [])
    .filter((l: any) => l?.type === "text")
    .map((l: any) => String(l?.text ?? "").trim())
    .filter(Boolean)
    .join("\n");
}

function normalizeBriefSig(b: string) {
  return (b || "").replace(/\s+/g, " ").trim();
}

function inferObjectiveFromBrief(brief: string): Objective {
  const b = (brief || "").toLowerCase();

  if (
    /\b(vendre|vente|acheter|commande|panier|promo|promotion|offre|prix|tarif|inscription|inscris|réserve|rdv|appel|dm|message)\b/.test(b) ||
    /\b(convert|conversion|closing|close)\b/.test(b)
  ) {
    return "Convertir";
  }

  if (/\b(tuto|tutoriel|comment|étapes|etapes|guide|méthode|checklist|process|processus)\b/.test(b)) {
    return "Éduquer";
  }

  if (/\b(story|histoire|parcours|avant\s*\/\s*après|avant-après|avant apres|mon expérience|mon experience)\b/.test(b)) {
    return "Story";
  }

  return "Attirer";
}

function inferAngleFromBrief(brief: string): Angle {
  const b = (brief || "").toLowerCase();

  if (/\b(trop\s*cher|pas\s*le\s*temps|je\s*(pense|crois)|peur|objection|bloqué|bloque|doute)\b/.test(b)) {
    return "Objection";
  }
  if (/\b(preuve|résultat|resultat|chiffre|cas\s*client|témoignage|temoignage|avant\s*\/\s*après|avant-après)\b/.test(b)) {
    return "Preuve";
  }
  if (/\b(tuto|tutoriel|étapes|etapes|checklist|process|processus)\b/.test(b)) {
    return "Tutoriel";
  }
  if (/\b(story|histoire|parcours)\b/.test(b)) {
    return "Storytelling";
  }
  if (/\b(erreur|à\s*éviter|a\s*eviter|ne\s*fait\s*pas|stop|piège|piege)\b/.test(b)) {
    return "Erreur fréquente";
  }
  if (/\b(mindset|discipline|habitude|routine|procrast|procrastination|motivation)\b/.test(b)) {
    return "Mindset / discipline";
  }

  if (/\bmrr\b/.test(b)) return "MRR débutant";
  return "Produit digital";
}


const FONT_STYLESHEET_IDS: Record<string, string> = {
  inter: "lgd-font-inter",
  lora: "lgd-font-lora",
  oswald: "lgd-font-oswald",
  montserrat: "lgd-font-montserrat",
  merriweather: "lgd-font-merriweather",
  roboto: "lgd-font-roboto",
  "playfair display": "lgd-font-playfair-display",
};

function getFontKey(font?: string) {
  return String(font || "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function getFontImportCss(font?: string) {
  const key = getFontKey(font);
  const map: Record<string, string> = {
    inter: "@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;800&display=swap');",
    lora: "@import url('https://fonts.googleapis.com/css2?family=Lora:wght@400;700&display=swap');",
    oswald: "@import url('https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&display=swap');",
    montserrat: "@import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');",
    merriweather: "@import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&display=swap');",
    roboto: "@import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700;900&display=swap');",
    "playfair display": "@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;500;600;700;800;900&display=swap');",
  };
  return map[key] || "";
}

function ensureFontStylesheetLoaded(font?: string) {
  if (typeof document === "undefined") return;
  const key = getFontKey(font);
  const css = getFontImportCss(font);
  if (!css) return;
  const id = FONT_STYLESHEET_IDS[key] || `lgd-font-${key}`;
  if (document.getElementById(id)) return;
  const style = document.createElement("style");
  style.id = id;
  style.textContent = css;
  document.head.appendChild(style);
}


function estimateSocialTextHeight({
  text,
  width,
  fontSize,
  fontFamily,
  lineHeight,
}: {
  text: string;
  width: number;
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
}) {
  const safeText = String(text ?? "");
  const safeWidth = Math.max(120, Math.round(width || 0));
  const safeFontSize = Math.max(10, Number(fontSize || 24));
  const safeLineHeight = Math.max(0.8, Number(lineHeight || 1.2));
  const horizontalPadding = 24;
  const innerWidth = Math.max(40, safeWidth - horizontalPadding);

  const measureWithCanvas = () => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.font = `${safeFontSize}px ${fontFamily || "Inter"}`;
    const paragraphs = safeText.split("\n");
    let lines = 0;

    for (const paragraph of paragraphs) {
      const words = String(paragraph || "").split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines += 1;
        continue;
      }

      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        const candidateWidth = ctx.measureText(candidate).width;
        if (candidateWidth <= innerWidth || !current) {
          current = candidate;
          continue;
        }
        lines += 1;
        current = word;
      }
      if (current) lines += 1;
    }

    return Math.max(1, lines);
  };

  const measuredLines = measureWithCanvas();
  const approxLines = measuredLines ?? Math.max(1, Math.ceil((safeText.length * safeFontSize * 0.58) / innerWidth));
  const verticalPadding = 24;
  return Math.max(48, Math.ceil(approxLines * safeFontSize * safeLineHeight + verticalPadding));
}

type SocialCopilotBlock = {
  role: "hook" | "body" | "cta";
  text: string;
};

function stripSocialSectionLabel(line: string) {
  return String(line || "").replace(/\*\*/g, "")
    .replace(/^\s*(hook|accroche|titre)\s*[:\-–]\s*/i, "")
    .replace(/^\s*(body|corps|texte|l[ée]gende|contenu)\s*[:\-–]\s*/i, "")
    .replace(/^\s*(cta|appel à l'action|appel a l'action)\s*[:\-–]\s*/i, "")
    .trim();
}

function parseSocialCopilotBlocks(value: string): SocialCopilotBlock[] {
  const text = String(value || "").replace(/\r/g, "").replace(/\*\*/g, "").trim();
  if (!text) return [];

  const hookMatch = text.match(/(?:^|\n)\s*(?:HOOK|ACCROCHE|TITRE)\s*[:\-–]\s*([\s\S]*?)(?=\n\s*(?:BODY|CORPS|L[ÉE]GENDE|CONTENU|CTA|APPEL À L'ACTION|APPEL A L'ACTION)\s*[:\-–]|$)/i);
  const bodyMatch = text.match(/(?:^|\n)\s*(?:BODY|CORPS|L[ÉE]GENDE|CONTENU)\s*[:\-–]\s*([\s\S]*?)(?=\n\s*(?:CTA|APPEL À L'ACTION|APPEL A L'ACTION)\s*[:\-–]|$)/i);
  const ctaMatch = text.match(/(?:^|\n)\s*(?:CTA|APPEL À L'ACTION|APPEL A L'ACTION)\s*[:\-–]\s*([\s\S]*?)$/i);

  const blocks: SocialCopilotBlock[] = [];
  const clean = (raw: string) =>
    raw
      .split("\n")
      .map((line) => stripSocialSectionLabel(line))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

  if (hookMatch?.[1]) blocks.push({ role: "hook", text: clean(hookMatch[1]) });
  if (bodyMatch?.[1]) blocks.push({ role: "body", text: clean(bodyMatch[1]) });
  if (ctaMatch?.[1]) blocks.push({ role: "cta", text: clean(ctaMatch[1]) });

  if (blocks.length >= 2) return blocks.filter((block) => block.text.length > 0);

  const paragraphs = text
    .split(/\n{2,}/)
    .map((part) => clean(part))
    .filter(Boolean);

  if (paragraphs.length >= 3) {
    return [
      { role: "hook", text: paragraphs[0] },
      { role: "body", text: paragraphs.slice(1, -1).join("\n\n") },
      { role: "cta", text: paragraphs[paragraphs.length - 1] },
    ].filter((block) => block.text.length > 0) as SocialCopilotBlock[];
  }

  return [{ role: "body", text: clean(text) }];
}

export default function CarrouselEditor({ mobileToolsOpen, onCloseMobileTools, brief, missionId, onSnapshot }: Props) {
  const [slides, setSlides] = useState<SlideDraft[]>(() => {
    const pending = typeof window !== "undefined" ? (window as any).__LGD_EDITOR_PENDING_DRAFT__ : null;
    const stored = safeJsonParse(typeof window !== "undefined" ? window.localStorage.getItem(LS_CARROUSEL) : null);
    const parsed = pending?.mode === "carrousel" && pending?.draft
      ? pending.draft
      : isIndexedDbDraftMarker(stored)
        ? null
        : stored;

    if (parsed?.slides && Array.isArray(parsed.slides)) {
      return ensureSlide(parsed.slides);
    }

    if (parsed?.layers && Array.isArray(parsed.layers)) {
      return ensureSlide([{ id: cryptoId("slide"), layers: parsed.layers }]);
    }

    return ensureSlide(null);
  });

  const [draftUI, setDraftUI] = useState<any>(() => {
    const pending = typeof window !== "undefined" ? (window as any).__LGD_EDITOR_PENDING_DRAFT__ : null;
    const stored = safeJsonParse(typeof window !== "undefined" ? window.localStorage.getItem(LS_CARROUSEL) : null);
    const parsed = pending?.mode === "carrousel" && pending?.draft
      ? pending.draft
      : isIndexedDbDraftMarker(stored)
        ? null
        : stored;
    return parsed?.ui || undefined;
  });

  const uiRef = useRef<any>(draftUI);
  const lastUiSigRef = useRef<string>(stableSig(draftUI ?? {}));
  const lastLayersSigRef = useRef<string>("");
  const [editorRefreshKey, setEditorRefreshKey] = useState<number>(0);

  const [activeSlideId, setActiveSlideId] = useState<string>(() => {
    const saved = typeof window !== "undefined" ? window.localStorage.getItem(LS_CARROUSEL_ACTIVE_SLIDE) : null;
    return saved || "";
  });

  const activeSlideIdRef = useRef<string>("");
  useEffect(() => {
    activeSlideIdRef.current = activeSlideId;
  }, [activeSlideId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (activeSlideId) window.localStorage.setItem(LS_CARROUSEL_ACTIVE_SLIDE, activeSlideId);
  }, [activeSlideId]);

  useEffect(() => {
    if (!slides.length) return;
    if (!activeSlideId) {
      setActiveSlideId(slides[0].id);
      return;
    }
    const exists = slides.some((s) => s.id === activeSlideId);
    if (!exists) setActiveSlideId(slides[0].id);
  }, [slides, activeSlideId]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // IMPORTANT LGD : ne jamais écraser un carrousel existant avec un état vide.
    // Lors d'une bascule Post/Carrousel, le composant peut monter avec une slide
    // par défaut vide avant que l'archive ou le draft réel soit réhydraté.
    if (!hasRenderableCarrouselSlides(slides)) return;

    try {
      const existingRaw = safeJsonParse(window.localStorage.getItem(LS_CARROUSEL));
      const existing = existingRaw && !isIndexedDbDraftMarker(existingRaw) ? existingRaw : {};
      void persistEditorDraftDurable(LS_CARROUSEL, {
        ...existing,
        type: "carrousel",
        ui: uiRef.current ?? draftUI,
        slides,
      });
    } catch {
      // no-op
    }
  }, [slides, draftUI]);

  const activeSlide = useMemo(() => slides.find((s) => s.id === activeSlideId) || slides[0], [slides, activeSlideId]);
  const activeSlideLayersSig = useMemo(() => layersSignature(activeSlide?.layers ?? []), [activeSlide?.layers]);

  useEffect(() => {
    setEditorRefreshKey((v) => v + 1);
  }, [activeSlideId]);

  const updateLayersForSlide = useCallback((slideId: string, layers: LayerData[]) => {
    const nextSig = layersSignature(layers ?? []);
    lastLayersSigRef.current = nextSig;

    setSlides((prev) => {
      let changed = false;
      const next = prev.map((s) => {
        if (s.id !== slideId) return s;
        if (layersSignature(s.layers) === nextSig) return s;
        changed = true;
        return { ...s, layers: layers ?? [] };
      });
      return changed ? next : prev;
    });
  }, []);

  const updateLayers = useCallback((layers: LayerData[]) => {
    const targetId = activeSlideIdRef.current;
    if (!targetId) return;
    updateLayersForSlide(targetId, layers ?? []);
  }, [updateLayersForSlide]);

  const applyIncomingDraft = useCallback((draft: any) => {
    if (!draft || typeof draft !== "object") return;

    const incomingSlides = ensureSlide(Array.isArray(draft?.slides) ? draft.slides : null);
    const incomingUI = draft?.ui || undefined;

    setSlides(incomingSlides);
    if (incomingUI) {
      setDraftUI(incomingUI);
      uiRef.current = incomingUI;
      lastUiSigRef.current = stableSig(incomingUI ?? {});
    }

    const firstId = incomingSlides?.[0]?.id ? String(incomingSlides[0].id) : "";
    if (firstId) setActiveSlideId(firstId);
    setEditorRefreshKey((v) => v + 1);
    onSnapshot?.({ ui: incomingUI, slides: incomingSlides });
  }, [onSnapshot]);

  useEffect(() => {
    let cancelled = false;

    const pending = (window as any).__LGD_EDITOR_PENDING_DRAFT__;
    if (pending?.mode === "carrousel" && pending?.draft) {
      applyIncomingDraft(pending.draft);
    } else {
      loadEditorDraftDurable(LS_CARROUSEL).then((storedDraft) => {
        if (cancelled) return;
        if (storedDraft?.slides && Array.isArray(storedDraft.slides)) {
          applyIncomingDraft(storedDraft);
        }
      });
    }

    const onLoadDraft = (event: Event) => {
      const detail = (event as CustomEvent)?.detail || {};
      if (detail?.mode !== "carrousel") return;
      applyIncomingDraft(detail?.draft);
    };

    window.addEventListener(LGD_EDITOR_LOAD_DRAFT_EVENT, onLoadDraft as EventListener);
    return () => {
      cancelled = true;
      window.removeEventListener(LGD_EDITOR_LOAD_DRAFT_EVENT, onLoadDraft as EventListener);
    };
  }, [applyIncomingDraft]);

  useEffect(() => {
    onSnapshot?.({ ui: uiRef.current ?? draftUI, slides });
  }, [slides, draftUI, onSnapshot]);

  const handleUIChange = useCallback((ui: any) => {
    const cleaned = stripNonSerializableUI(ui ?? {});
    const sig = stableSig(cleaned ?? {});
    if (sig === lastUiSigRef.current) return;
    lastUiSigRef.current = sig;
    uiRef.current = cleaned;
    setDraftUI((prev: any) => (stableSig(prev ?? {}) === sig ? prev : cleaned));
  }, []);

  const addSlide = useCallback(() => {
    const id = cryptoId("slide");
    setSlides((prev) => [...prev, { id, layers: [] }]);
    setActiveSlideId(id);
  }, []);

  const duplicateActiveSlide = useCallback(() => {
    const id = cryptoId("slide");
    setSlides((prev) => {
      const idx = prev.findIndex((s) => s.id === activeSlide.id);
      const clone: SlideDraft = {
        id,
        layers: JSON.parse(JSON.stringify(activeSlide.layers || [])),
      };
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
    setActiveSlideId(id);
  }, [activeSlide.id, activeSlide.layers]);

  const deleteActiveSlide = useCallback(() => {
    setSlides((prev) => {
      if (prev.length <= 1) return prev;
      const idx = prev.findIndex((s) => s.id === activeSlide.id);
      const next = prev.filter((s) => s.id !== activeSlide.id);
      const fallback = next[Math.max(0, idx - 1)]?.id || next[0]?.id;
      setActiveSlideId(fallback);
      return next;
    });
  }, [activeSlide.id]);

  const textLayers = useMemo(() => {
    return (activeSlide?.layers ?? []).filter((l: any) => l?.type === "text");
  }, [activeSlide?.layers]);

  useEffect(() => {
    const families = Array.from(new Set((slides || [])
      .flatMap((slide) => (slide?.layers || []))
      .filter((layer: any) => layer?.type === "text")
      .map((layer: any) => String(layer?.style?.fontFamily ?? layer?.fontFamily ?? "").trim())
      .filter(Boolean)));

    families.forEach((family) => ensureFontStylesheetLoaded(family));
  }, [slides]);

  const defaultTargetId = useMemo(() => {
    const anyText = textLayers as any[];
    const byMain = anyText.find((l) => String(l?.id || "").includes("text-main"));
    return (byMain?.id ?? anyText[0]?.id ?? "") as string;
  }, [textLayers]);

  type StyleRole = "hook" | "body" | "cta";
  type SavedStyle = { fontFamily?: string; fontSize?: number; color?: string; fontWeight?: number | string; textAlign?: "left" | "center" | "right" };
  const defaults: Record<StyleRole, SavedStyle> = {
    hook: { fontFamily: "Montserrat", fontSize: 54, color: "#FFD166", fontWeight: 800 },
    body: { fontFamily: "Inter", fontSize: 28, color: "#FFFFFF", fontWeight: 500 },
    cta: { fontFamily: "Montserrat", fontSize: 34, color: "#FFD166", fontWeight: 800 },
  };
  const presetColors = ["#FFFFFF","#FFD166","#FFB800","#00D084","#FF6060","#222222"];
  const [customColors, setCustomColors] = useState<string[]>([]);
  const [styleAuthError, setStyleAuthError] = useState("");
  const [styleNotice, setStyleNotice] = useState("");
  const [styleDraft, setStyleDraft] = useState<Record<StyleRole, SavedStyle>>(defaults);
  const [styleOwner, setStyleOwner] = useState("");
  const [styleLoading, setStyleLoading] = useState(true);
  function typographyKey(owner = styleOwner) {
    return owner ? "lgd_carrousel_typography_v1:" + encodeURIComponent(owner) : null;
  }
  function readTypography(owner = styleOwner): Partial<Record<StyleRole, SavedStyle>> {
    try {
      const key = typographyKey(owner);
      return key ? JSON.parse(window.localStorage.getItem(key) || "{}") || {} : {};
    } catch { return {}; }
  }
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(apiBase() + "/auth/me", { headers: { ...getAuthHeaders() }, credentials: "include", cache: "no-store" });
        if (!res.ok) throw new Error("Identification impossible (" + res.status + ").");
        const data = await res.json();
        const raw = data?.email || data?.user?.email || data?.id || data?.user?.id;
        if (!raw) throw new Error("Identifiant du compte absent.");
        const owner = String(raw).trim().toLowerCase();
        if (cancelled) return;
        const saved = readTypography(owner);
        setStyleOwner(owner);
        try {
          const palette = JSON.parse(window.localStorage.getItem(typographyKey(owner) + ":palette") || "null");
          const values: unknown[] = Array.isArray(palette) ? palette : [saved.hook?.color, saved.body?.color, saved.cta?.color];
          setCustomColors(Array.from(new Set(values.filter((v): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)).map(v => v.toUpperCase()))).filter(v => !presetColors.includes(v)));
        } catch { setCustomColors([]); }
        setStyleDraft({ hook: { ...defaults.hook, ...saved.hook }, body: { ...defaults.body, ...saved.body }, cta: { ...defaults.cta, ...saved.cta } });
      } catch (e: any) { if (!cancelled) setStyleAuthError(e?.message || "Identification impossible."); }
      finally { if (!cancelled) setStyleLoading(false); }
    }
    void load();
    return () => { cancelled = true; };
  }, []);
  function changeTypography(role: StyleRole, patch: SavedStyle) {
    setStyleDraft(old => ({ ...old, [role]: { ...old[role], ...patch } }));
    setStyleNotice("");
  }
  function addCustomColor(color: string) {
    const normalized = color.toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(normalized) || presetColors.includes(normalized)) return;
    setCustomColors(old => old.includes(normalized) ? old : [...old, normalized]);
    setStyleNotice("");
  }
  function memorizeTypography() {
    try {
      const key = typographyKey();
      if (!key) throw new Error("Compte non identifié.");
      window.localStorage.setItem(key, JSON.stringify(styleDraft));
      window.localStorage.setItem(key + ":palette", JSON.stringify(customColors));
      setStyleNotice("Style graphique enregistré pour les prochaines créations.");
    } catch (e: any) { setStyleNotice(e?.message || "Mémorisation impossible."); }
  }
  function resetTypography() {
    try {
      const key = typographyKey();
      if (!key) throw new Error("Compte non identifié.");
      window.localStorage.removeItem(key);
      window.localStorage.removeItem(key + ":palette");
      setCustomColors([]);
      setStyleDraft(defaults);
      setStyleNotice("Styles réinitialisés. Les créations existantes restent intactes.");
    } catch (e: any) { setStyleNotice(e?.message || "Réinitialisation impossible."); }
  }

  const [targetLayerId, setTargetLayerId] = useState<string>("");
  useEffect(() => {
    setTargetLayerId(defaultTargetId || "");
  }, [activeSlideId, defaultTargetId]);

  const syncEditorSelection = useCallback((id: string) => {
    if (!id) return;
    const currentUI = uiRef.current ?? {};

    const currentSelectedLayerId = String(currentUI?.selectedLayerId ?? "");
    const currentSelectedId = String(currentUI?.selectedId ?? "");
    const currentSelectionId = String(currentUI?.selection?.id ?? "");
    const currentSelectedLayerIds = Array.isArray(currentUI?.selectedLayerIds)
      ? currentUI.selectedLayerIds.map((x: any) => String(x))
      : [];
    const currentSelectedIds = Array.isArray(currentUI?.selectedIds)
      ? currentUI.selectedIds.map((x: any) => String(x))
      : [];

    const alreadySelected =
      currentSelectedLayerId === String(id) &&
      currentSelectedId === String(id) &&
      currentSelectionId === String(id) &&
      currentSelectedLayerIds.length === 1 &&
      currentSelectedLayerIds[0] === String(id) &&
      currentSelectedIds.length === 1 &&
      currentSelectedIds[0] === String(id);

    if (alreadySelected) return;

    const nextUI = {
      ...currentUI,
      selectedLayerId: id,
      selectedId: id,
      selectedLayerIds: [id],
      selectedIds: [id],
      selection: {
        ...(currentUI?.selection || {}),
        id,
        ids: [id],
      },
    };

    handleUIChange(nextUI);
  }, [handleUIChange]);

  useEffect(() => {
    if (targetLayerId) syncEditorSelection(targetLayerId);
  }, [targetLayerId, syncEditorSelection]);

  const [idea, setIdea] = useState<string>("");
  const [network, setNetwork] = useState<Network>("Instagram");
  const [objective, setObjective] = useState<Objective>("Convertir");
  const [angle, setAngle] = useState<Angle>("MRR débutant");
  const [tone, setTone] = useState<string>("coach direct, clair, concret, orienté résultats, humain, envoyé depuis un Iphone");
  const [maxChars, setMaxChars] = useState<number>(0);
  const [promptLibraryOpen, setPromptLibraryOpen] = useState<boolean>(false);
  const [selectedSocialPromptCategory, setSelectedSocialPromptCategory] = useState<string>("Hooks psychologiques");
  const [socialPromptMode, setSocialPromptMode] = useState<"Simple" | "Expert">("Simple");

  const socialPromptCategories = useMemo(
    () => [
      { key: "Hooks psychologiques", label: "Hooks" },
      { key: "Psychologie & engagement", label: "Engagement" },
      { key: "Autorité / expertise", label: "Autorité" },
      { key: "Conversion douce", label: "Conversion" },
      { key: "Carrousel premium", label: "Carrousel" },
      { key: "Personas marketing", label: "Personas" },
      { key: "Stratégie contenu", label: "Stratégie" },
      { key: "Conseils expert audience", label: "Conseils" },
      { key: "Algorithmes & publication", label: "Algorithmes" },
      { key: "Astuces virales", label: "Viralité" },
      { key: "Conseils 90 jours", label: "90 jours" },
    ].filter((category) => SOCIAL_PROMPT_LIBRARY.some((item) => item.category === category.key)),
    []
  );

  const visibleSocialPromptLibrary = useMemo(() => {
    const byCategory = SOCIAL_PROMPT_LIBRARY.filter((item) => item.category === selectedSocialPromptCategory);
    if (socialPromptMode === "Expert") {
      const expertItems = byCategory.slice(6, 12);
      return (expertItems.length ? expertItems : byCategory.slice(0, 6));
    }
    return byCategory.slice(0, 6);
  }, [selectedSocialPromptCategory, socialPromptMode]);

  const recommendedSocialPrompt = useMemo(() => {
    const exact = SOCIAL_PROMPT_LIBRARY.find(
      (item) => item.network === network && item.objective === objective && item.category === selectedSocialPromptCategory
    );
    const byObjective = SOCIAL_PROMPT_LIBRARY.find(
      (item) => item.objective === objective && item.category === selectedSocialPromptCategory
    );
    return exact || byObjective || visibleSocialPromptLibrary[0] || SOCIAL_PROMPT_LIBRARY[0] || null;
  }, [network, objective, selectedSocialPromptCategory, visibleSocialPromptLibrary]);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [aiOutput, setAiOutput] = useState<string>("");
  const [aiHooks, setAiHooks] = useState<string[]>([]);
  const [lastCopilotTask, setLastCopilotTask] = useState<CopilotTask | null>(null);
  const { schedule, loading: scheduleLoading } = useSchedulePlanner();
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const userTouchedIdeaRef = useRef(false);
  const userTouchedObjectiveRef = useRef(false);
  const userTouchedAngleRef = useRef(false);
  const lastInjectedBriefSigRef = useRef<string>("");

  const [briefDismissed, setBriefDismissed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(LS_BRIEF_DISMISSED) === "1";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(LS_BRIEF_DISMISSED, briefDismissed ? "1" : "0");
    } catch {
      // ignore
    }
  }, [briefDismissed]);

  const targetLayer = useMemo(() => {
    return (activeSlide?.layers ?? []).find((l: any) => String(l?.id) === String(targetLayerId)) as any;
  }, [activeSlide?.layers, targetLayerId]);

  const applyToLayer = useCallback(
    (text: string) => {
      if (!text) return;
      const id = targetLayerId || defaultTargetId;
      const slideId = activeSlideIdRef.current || activeSlideId;
      if (!id || !slideId) return;

      const layers = (slides.find((s) => s.id === slideId)?.layers ?? activeSlide?.layers ?? []) as LayerData[];
      if (!layers.length) return;

      const next = layers.map((l: any) => {
        if (String(l?.id) !== String(id)) return l;
        if (l?.type !== "text") return l;
        const cleaned = text.split(/\r?\n/).map(stripSocialSectionLabel).join("\n").trim();
        return { ...l, text: cleaned, html: copilotTextToHtml(cleaned) };
      });

      updateLayersForSlide(slideId, next as any);
      syncEditorSelection(id);
      setEditorRefreshKey((v) => v + 1);
    },
    [slides, activeSlide?.layers, activeSlideId, targetLayerId, defaultTargetId, updateLayersForSlide, syncEditorSelection]
  );

  const injectCopilotOutputToCanvas = useCallback(
    (value: string) => {
      const blocks = parseSocialCopilotBlocks(value);
      if (!blocks.length) return;

      const slideId = activeSlideIdRef.current || activeSlideId;
      if (!slideId) return;

      const layers = (slides.find((s) => s.id === slideId)?.layers ?? activeSlide?.layers ?? []) as LayerData[];
      const canvasW = 1080;
      const canvasH = 1080;
      const blockWidth = Math.round(canvasW * 0.78);
      const x = Math.round((canvasW - blockWidth) / 2);
      const top = Math.round(canvasH * 0.12);
      const gap = 42;
      const now = Date.now();
      let y = top;
      const baseZ = layers.length + 10;

      const typography = readTypography();
      const built = blocks.map((block, index) => {
        const isHook = block.role === "hook";
        const isCta = block.role === "cta";
        const saved = typography[isHook ? "hook" : isCta ? "cta" : "body"] ?? {};
        const fontSize = saved.fontSize ?? (isHook ? 54 : isCta ? 34 : 28);
        const fontFamily = saved.fontFamily ?? (isHook ? "Montserrat" : "Inter");
        const lineHeight = isHook ? 1.04 : 1.22;
        const height = estimateSocialTextHeight({
          text: block.text,
          width: blockWidth,
          fontSize,
          fontFamily,
          lineHeight,
        });

        const layer = {
          id: `copilot-social-${now}-${index}`,
          type: "text",
          text: block.text,
          x,
          y,
          width: blockWidth,
          height,
          visible: true,
          selected: index === 0,
          zIndex: baseZ + index,
          style: {
            fontSize,
            fontFamily,
            color: isCta ? "#ffcf66" : "#ffffff",
            fontWeight: isHook || isCta ? 800 : 500,
            ...saved,
            lineHeight,
          },
        } as any;

        y += height + (isHook || isCta ? gap + 20 : gap);
        return layer;
      });

      updateLayersForSlide(slideId, [
        ...layers.map((layer: any) => ({ ...layer, selected: false })),
        ...built,
      ] as any);
      syncEditorSelection(String((built[0] as any)?.id || ""));
      setEditorRefreshKey((v) => v + 1);
    },
    [slides, activeSlide?.layers, activeSlideId, updateLayersForSlide, syncEditorSelection]
  );


  function normalizeWhitespace(value: string) {
    return String(value || "")
      .replace(/\r/g, "")
      .replace(/\t+/g, " ")
      .replace(/[ ]{2,}/g, " ")
      .trim();
  }

  function copilotTextToHtml(value: string) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\n/g, "<br/>");
  }

  function extractHashtagsOnly(value: string) {
    const matches =
      String(value || "").match(/#[A-Za-z0-9À-ÖØ-öø-ÿ_-]+/g) || [];
    const unique: string[] = [];
    for (const tag of matches) {
      if (!unique.includes(tag)) unique.push(tag);
    }
    return unique.slice(0, 5).join(" ");
  }

  function extractShortCaptionOnly(value: string) {
    const cleaned = String(value || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-•*]+\s*/, "").trim())
      .filter((line) => line && !line.startsWith("#") && !/^CTA\s*[:\-]/i.test(line));

    const result: string[] = [];
    for (const line of cleaned) {
      if (/^A\s*[:\-]/i.test(line) || /^B\s*[:\-]/i.test(line)) continue;
      result.push(line);
      if (result.length >= 4) break;
    }

    return normalizeWhitespace(result.join("\n")).slice(0, 280);
  }

  function extractCtasOnly(value: string) {
    const lines = String(value || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*[-•*]+\s*/, "").trim())
      .filter(Boolean)
      .filter((line) => !line.startsWith("#"));

    const kept: string[] = [];
    for (const line of lines) {
      if (/^A\s*[:\-]/i.test(line) || /^B\s*[:\-]/i.test(line)) continue;
      kept.push(line);
      if (kept.length >= 5) break;
    }

    return kept.join("\n");
  }

  function normalizeCopilotOutput(task: CopilotTask, value: string) {
    if (task === "hashtags") return extractHashtagsOnly(value);
    if (task === "cta") return extractCtasOnly(value);
    if (task === "caption") return String(value || "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
    return normalizeWhitespace(String(value || ""));
  }

  function buildContext() {
    const base = [
      "Tu es LGD Copilot : spécialiste du marketing digital, produits digitaux, formation, MRR (Master Resell Rights).",
      "Tu écris pour fédérer sur les réseaux sociaux et convertir vers une offre MRR / formation.",
      "Tu restes concret : bénéfices, preuve, structure claire, CTA.",
      "Français naturel, humain, impactant, crédible.",
      `Réseau: ${network}. Objectif: ${objective}. Angle: ${angle}.`,
      "Contraintes: CARROUSEL — une seule slide, texte court et lisible.",
    ].join("\n");

    const b = (brief || "").trim();
    if (!b) return base;
    return [base, "---", "Brief du coach (à respecter):", b].join("\n");
  }


  const applySocialPromptTemplate = useCallback((template: SocialPromptTemplate) => {
    userTouchedIdeaRef.current = true;
    userTouchedObjectiveRef.current = true;
    userTouchedAngleRef.current = true;
    setIdea(template.idea);
    setNetwork(template.network);
    setObjective(template.objective);
    setAngle(template.angle);
    setTone(template.tone);
    setMaxChars(template.maxChars);
    setPromptLibraryOpen(false);
  }, []);

  async function runCopilot(task: CopilotTask) {
    setAiError(null);
    setAiLoading(true);

    try {
      const slideText = extractTextFromLayers(activeSlide?.layers ?? []);
      const topic = (idea || "").trim() || slideText || "marketing digital / produits digitaux / MRR";

      const ctx = buildContext();
      let prompt = "";

      if (task === "hooks") {
        prompt = [
          ctx,
          "Génère 10 hooks ultra courts et accrocheurs pour une SLIDE de carrousel.",
          "Format STRICT : une liste numérotée 1 à 10, une seule ligne par hook. Pas d'explication.",
          `Sujet: ${topic}`,
        ].join("\n");
      } else if (task === "slideText") {
        prompt = [
          ctx,
          "Écris le texte complet d'UNE slide (titre + 2-4 lignes max).",
          "Style : lisible, punchy, humain, orienté valeur + MRR.",
          "Format STRICT :\nTITRE: ...\nTEXTE: ...",
          `Sujet: ${topic}`,
        ].join("\n");
      } else if (task === "steps") {
        prompt = [
          ctx,
          "Écris une slide '3 étapes' (format carrousel).",
          "Format STRICT :\nTITRE: ...\n1) ...\n2) ...\n3) ...\nCTA: ...",
          `Sujet: ${topic}`,
        ].join("\n");
      } else if (task === "caption") {
        prompt = [
          ctx,
          "Génère UN contenu social premium prêt à injecter dans le canvas du carrousel.",
          "Structure obligatoire : HOOK, BODY, CTA.",
          "HOOK : 1 à 3 phrases fortes qui posent l'idée centrale de la slide active.",
          "BODY : 2 à 4 courts paragraphes qui clarifient l'idée et donnent envie de lire la suite du carrousel.",
          "CTA : 1 phrase finale claire, orientée sauvegarde, commentaire, DM ou prochaine action.",
          "Ne mets aucun hashtag. Ne donne aucune explication. Ne fais pas de liste technique.",
          "Format STRICT :",
          "HOOK: <texte>",
          "BODY: <texte>",
          "CTA: <texte>",
          `Sujet: ${topic}`,
        ].join("\n");
      } else if (task === "cta") {
        prompt = [
          ctx,
          "Génère 5 CTA courts adaptés à une slide de carrousel (DM mot-clé / commentaire mot-clé / lien bio).",
          "Format STRICT : 5 lignes maximum, 1 CTA par ligne, aucun paragraphe, aucune explication, aucun hashtag.",
          `Sujet: ${topic}`,
        ].join("\n");
      } else if (task === "hashtags") {
        prompt = [
          ctx,
          "Génère exactement 5 hashtags performants et réellement utilisés actuellement pour accompagner ce carrousel.",
          "Format STRICT : une seule ligne composée uniquement de 5 hashtags séparés par des espaces.",
          "Aucun mot hors hashtag. Aucune phrase. Aucune explication.",
          `Sujet: ${topic}`,
        ].join("\n");
      } else {
        const currentText = String((targetLayer as any)?.text ?? "").trim();
        prompt = [
          ctx,
          "Réécris et améliore ce texte pour le rendre plus clair, plus humain, plus persuasif et orienté MRR.",
          "Ne renvoie QUE le texte final.",
          `TEXTE:\n${currentText || topic}`,
        ].join("\n");
      }

      const out = task === "caption"
        ? await generateSocialAiLive({
            format: "carrousel",
            network,
            goal: objective,
            objective,
            category: angle,
            tone: tone?.trim() ? tone.trim() : "direct, humain, premium, anti-blabla",
            prompt,
            context: ctx,
            subject: topic,
          })
        : await aiRewriteText({
            text: prompt,
            tone: tone?.trim() ? tone.trim() : undefined,
            max_length: maxChars > 0 ? maxChars : undefined,
          });

      if (task === "hooks") {
        const lines = out
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*\d+[\.)-]\s*/, "").trim())
          .filter(Boolean);

        setAiHooks(lines.slice(0, 10));
        setAiOutput(out);
        setLastCopilotTask(task);
      } else {
        setAiHooks([]);
        setAiOutput(normalizeCopilotOutput(task, out));
        setLastCopilotTask(task);
      }
    } catch (e: any) {
      setAiError(e?.message || "Erreur IA");
    } finally {
      setAiLoading(false);
    }
  }

  const [switchingMissionDraft, setSwitchingMissionDraft] = useState(false);
  const missionDraftPrefix = missionId ? "alex-carrousel-" + encodeURIComponent(missionId) + "-" : "";
  const isMissionDraft = !!missionDraftPrefix && slides.some((slide) => slide.id.startsWith(missionDraftPrefix));
  const missionReturnKey = LS_CARROUSEL + "_mission_return_" + encodeURIComponent(missionId || "");

  async function switchMissionDraft() {
    if (!missionId || aiLoading || switchingMissionDraft) return;
    setSwitchingMissionDraft(true);
    setAiError(null);
    try {
      const previousPointer = LS_CARROUSEL + "_last_backup";
      const targetPointer = isMissionDraft ? previousPointer : missionReturnKey;
      const sourcePointer = isMissionDraft ? missionReturnKey : previousPointer;
      const targetKey = window.localStorage.getItem(targetPointer);
      if (!targetKey) throw new Error("Aucun brouillon correspondant sauvegardé.");
      const target = await loadEditorDraftDurable(targetKey);
      if (!Array.isArray(target?.slides) || !target.slides.length) throw new Error("Brouillon introuvable.");
      const targetIsMission = target.slides.some((slide: SlideDraft) => slide.id.startsWith(missionDraftPrefix));
      if (targetIsMission === isMissionDraft) throw new Error("Le brouillon ne correspond pas à la destination.");
      const current = { type: "carrousel", ui: uiRef.current ?? draftUI, slides };
      const key = LS_CARROUSEL + "_backup_" + cryptoId("switch");
      await persistEditorDraftDurable(key, current);
      const saved = await loadEditorDraftDurable(key);
      if (!saved || stableSig(saved.slides) !== stableSig(current.slides) || stableSig(saved.ui ?? {}) !== stableSig(current.ui ?? {})) {
        throw new Error("Sauvegarde impossible : le carrousel actif est conservé.");
      }
      window.localStorage.setItem(sourcePointer, key);
      applyIncomingDraft(target);
      setAiOutput("");
      setLastCopilotTask(null);
    } catch (e: any) {
      setAiError(e?.message || "Basculement impossible.");
    } finally {
      setSwitchingMissionDraft(false);
    }
  }

  const [manualSlideCount, setManualSlideCount] = useState(0);
  const detectedItems = idea.match(/\b(\d{1,2})\s+(?:erreurs?|astuces?|conseils?|étapes?|raisons?|secrets?|idées?|règles?|points?)\b/i);
  const autonomousCount = manualSlideCount || (detectedItems ? Math.max(3, Math.min(20, Number(detectedItems[1]) + 2)) : 6);

  async function generateMissionCarrousel() {
    const linked = Boolean(missionId && brief);
    const topic = linked ? String(brief) : idea.trim();
    if (!topic || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const count = linked ? (/(?:carrousel|carousel)\s+3\s+erreurs/i.test(topic) ? 5 : 6) : autonomousCount;
      const res = await fetch(`${apiBase()}/ai/carrousel/preset`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        credentials: "include",
        body: JSON.stringify({
          mission_format: "alex_v1",
          slides_count: count,
          prompt: [topic, ...(linked ? [] : ["Création autonome : traite exclusivement le sujet fourni, sans référence au MRR, à LGD ou à une formation sauf demande explicite. Réseau : " + network + ". Objectif : " + objective + ". Si le sujet annonce une liste, consacre une slide à chaque élément, avec introduction et conclusion lorsque le nombre le permet."]), "Respecte la cible et l'offre sans nommer le persona. Une idée par slide. Accroche puis valeur puis CTA. Ton : " + tone,
            "Format obligatoire pour chaque slide : une ligne **Slide 1** (numéro croissant), puis une ligne titre sans préfixe, puis une ligne de texte de 35 mots maximum. Aucun autre Markdown. Exactement " + count + " slides."].join("\n"),
        }),
      });
      if (!res.ok) throw new Error("Génération carrousel impossible (HTTP " + res.status + ").");
      const data = await res.json();
      const items = data?.slides;
      if (!Array.isArray(items) || items.length !== count || items.some((v: any) => typeof v?.title !== "string" || !v.title.trim() || typeof v?.text !== "string" || !v.text.trim())) {
        throw new Error("Slides invalides : le brouillon précédent est conservé.");
      }
      const backup = { type: "carrousel", ui: uiRef.current ?? draftUI, slides };
      if (hasRenderableCarrouselSlides(slides)) {
        const key = LS_CARROUSEL + "_backup_" + Date.now();
        await persistEditorDraftDurable(key, backup);
        const saved = await loadEditorDraftDurable(key);
        if (!saved || stableSig(saved.slides) !== stableSig(slides)) throw new Error("Sauvegarde du brouillon impossible.");
        window.localStorage.setItem(LS_CARROUSEL + "_last_backup", key);
      }
      const typography = readTypography();
      const next = items.map((item: any, i: number) => ({
        id: (linked ? "alex-carrousel-" + encodeURIComponent(missionId || "") : "autonomous-carrousel") + "-" + Date.now() + "-" + i,
        layers: [
          { id: cryptoId("text"), type: "text", text: stripSocialSectionLabel(item.title), x: 110, y: 130, width: 860, height: 240, visible: true, zIndex: 1, style: { fontSize: 54, fontFamily: "Montserrat", color: "#ffcf66", fontWeight: 800, lineHeight: 1.1, ...typography.hook } },
          { id: cryptoId("text"), type: "text", text: item.text.split("\n").map(stripSocialSectionLabel).join("\n"), x: 110, y: 420, width: 860, height: 440, visible: true, zIndex: 2, style: { fontSize: 36, fontFamily: "Inter", color: "#ffffff", fontWeight: 500, lineHeight: 1.2, ...typography.body, ...(i === items.length - 1 ? typography.cta : {}) } },
        ],
      }));
      applyIncomingDraft({ ui: { ...uiRef.current, selectedLayerId: null, selectedId: null, selectedLayerIds: [], selectedIds: [] }, slides: next });
      setAiOutput(items.map((item: any, i: number) => "Slide " + (i + 1) + "\n" + item.title + "\n" + item.text).join("\n\n"));
      setLastCopilotTask(null);
    } catch (e: any) {
      setAiError(e?.message || "Génération carrousel impossible");
    } finally {
      setAiLoading(false);
    }
  }

  const [copilotOpen, setCopilotOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    const v = window.localStorage.getItem(LS_CARROUSEL_COPILOT_OPEN);
    if (v === "0") return false;
    if (v === "1") return true;
    return true;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(LS_CARROUSEL_COPILOT_OPEN, copilotOpen ? "1" : "0");
  }, [copilotOpen]);

  const copilotDisabled = !apiBase();

  useEffect(() => {
    const b = (brief || "").trim();
    if (!b) return;

    if (b.startsWith("Mission stratégique IA Live —")) {
      const sig = normalizeBriefSig(b);
      if (lastInjectedBriefSigRef.current === sig) return;
      lastInjectedBriefSigRef.current = sig;
      setIdea(b);
      setObjective(inferObjectiveFromBrief(b));
      setAngle(inferAngleFromBrief(b));
      setBriefDismissed(false);
      return;
    }

    const sig = normalizeBriefSig(b);

    if (!userTouchedIdeaRef.current) {
      setIdea((prev) => (prev && prev.trim().length > 0 ? prev : b));
    }

    if (!userTouchedObjectiveRef.current) {
      const inferredObj = inferObjectiveFromBrief(b);
      setObjective((prev) => (userTouchedObjectiveRef.current ? prev : inferredObj));
    }

    if (!userTouchedAngleRef.current) {
      const inferredAngle = inferAngleFromBrief(b);
      setAngle((prev) => (userTouchedAngleRef.current ? prev : inferredAngle));
    }

    if (missionId) return;
    if (copilotDisabled) return;
    if (aiLoading) return;

    if (lastInjectedBriefSigRef.current === sig) return;

    if (aiOutput && aiOutput.trim().length > 0) {
      lastInjectedBriefSigRef.current = sig;
      return;
    }

    lastInjectedBriefSigRef.current = sig;

    setTimeout(() => {
      runCopilot("slideText").catch(() => {});
    }, 0);
  }, [brief, missionId]); // eslint-disable-line react-hooks/exhaustive-deps

  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<string>("");

  const lastAuditSigRef = useRef<string>("");

  const computeSlideText = useCallback(() => {
    const layers = activeSlide?.layers ?? [];
    const parts = layers
      .filter((l: any) => l?.type === "text")
      .map((l: any) => String(l?.text ?? "").trim())
      .filter(Boolean);
    return parts.join("\n");
  }, [activeSlide?.layers]);

  const buildAuditPrompt = useCallback(() => {
    const slideText = computeSlideText();
    const ctx = [
      "Tu es LGD Audit IA : expert marketing digital, copywriting, psychologie de l'attention, conversion MRR (Master Resell Rights).",
      "Tu analyses une SEULE slide de carrousel (Instagram) : lisibilité, clarté, engagement, persuasion, cohérence MRR.",
      "Tu ne modifies pas le texte : lecture seule. Tu donnes un diagnostic + correctifs actionnables.",
      "Format STRICT:",
      "SCORE: <0-100>",
      "FORCES: - ... (3 max)",
      "FAIBLESSES: - ... (3 max)",
      "CORRECTIFS: - ... (5 max, concrets)",
      "VERSION PROPOSÉE (optionnelle): <une version améliorée très courte, si pertinent>",
      "---",
      `Slide (texte):\n${slideText || "(aucun texte détecté)"}`,
    ].join("\n");
    return ctx;
  }, [computeSlideText]);

  const runAudit = useCallback(async () => {
    setAuditError(null);
    setAuditLoading(true);

    try {
      const prompt = buildAuditPrompt();
      const sig = JSON.stringify({ prompt });
      if (sig === lastAuditSigRef.current && auditResult) {
        setAuditLoading(false);
        return;
      }
      lastAuditSigRef.current = sig;

      const out = await aiRewriteText({
        text: prompt,
        tone: "audit expert, franc, actionnable",
        max_length: 0,
      });

      setAuditResult(out);
    } catch (e: any) {
      setAuditError(e?.message || "Erreur Audit IA");
    } finally {
      setAuditLoading(false);
    }
  }, [buildAuditPrompt, auditResult]);

  const clearAudit = useCallback(() => {
    setAuditResult("");
    setAuditError(null);
    lastAuditSigRef.current = "";
  }, []);

  const plannerTitle = useMemo(() => {
    const slideTexts = slides
      .flatMap((slide) => (slide.layers || []).map((layer: any) => String(layer?.text || "").trim()).filter(Boolean));
    return clip(slideTexts[0] || idea || brief || "Carrousel intelligent LGD", 72);
  }, [slides, idea, brief]);

  const handleScheduleConfirm = useCallback(
    async ({ reseau, date_programmee, titre }: { reseau: string; date_programmee: string; titre?: string }) => {
      const safeSlides = slides.map((slide) => ({ id: slide.id, layers: slide.layers }));
      let previewImage = "";

      try {
        previewImage = await renderEditorCreationToDataUrl({
          mode: "carrousel",
          draft: {
            ui: draftUI,
            slides: safeSlides,
          },
          slideIndex: 0,
        });
      } catch (error) {
        console.error("LGD planner snapshot error (carrousel):", error);
      }

      await schedule({
        reseau,
        date_programmee,
        titre: titre || plannerTitle,
        format: "carrousel",
        slides: safeSlides,
        contenu: {
          title: titre || plannerTitle,
          type: "carrousel",
          slides: safeSlides,
          ui: draftUI,
          brief: brief || "",
          preview_image: previewImage || undefined,
          planner_preview_image: previewImage || undefined,
        },
      });
      setScheduleOpen(false);
      if (typeof window !== "undefined") window.alert("✅ Ajouté au Planner !");
    },
    [schedule, plannerTitle, slides, draftUI, brief]
  );

  return (
    <div className="w-full flex justify-center max-[639px]:block">
      <div className="mx-auto mt-20 w-full max-w-[1800px] px-6 pb-16 max-[639px]:mt-0 max-[639px]:px-0 max-[639px]:pb-24">
        <div className="rounded-3xl border border-yellow-500/25 bg-[#262626] p-8 max-[639px]:rounded-none max-[639px]:border-0 max-[639px]:bg-transparent max-[639px]:p-0">
          <div className="w-full">
            {!briefDismissed && (brief || "").trim() ? (
              <div className="mb-6 rounded-3xl border border-yellow-500/20 bg-yellow-500/10 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-yellow-200 font-semibold">Brief reçu du Coach Alex V2</div>
                    <div className="mt-1 text-sm text-yellow-100/80 whitespace-pre-wrap">{(brief || "").trim()}</div>
                    <div className="mt-2 text-[11px] text-white/55">
                      ✅ Injecté automatiquement dans le Copilot (Sujet + Objectif + Angle + 1ère génération).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBriefDismissed(true)}
                    className="shrink-0 rounded-xl border border-yellow-500/25 bg-black/30 px-3 py-2 text-xs font-semibold text-yellow-200 hover:bg-black/45"
                  >
                    Ignorer
                  </button>
                </div>
              </div>
            ) : null}

            {missionId && brief ? (
              <div className="mb-4 flex flex-wrap gap-2">
                <button disabled={aiLoading || copilotDisabled || switchingMissionDraft} onClick={() => void generateMissionCarrousel()} className="rounded-xl bg-[#ffb800] px-4 py-3 font-bold text-black disabled:opacity-50">
                  {aiLoading ? "Génération en cours…" : "Créer le carrousel complet de ma mission"}
                </button>
                <button disabled={aiLoading || switchingMissionDraft} onClick={() => void switchMissionDraft()} className="rounded-xl border border-yellow-500/30 px-4 py-3 text-yellow-100 disabled:opacity-50">
                  {switchingMissionDraft ? "Sauvegarde en cours…" : isMissionDraft ? "Restaurer le brouillon précédent" : "Revenir au carrousel de ma mission"}
                </button>
              </div>
            ) : null}
            <div className="mb-5 rounded-2xl border border-yellow-500/15 bg-black/30 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-yellow-200 font-semibold">Audit IA — Slide active</div>
                  <div className="text-white/50 text-sm">
                    Lecture seule (ne modifie rien) • Score + forces/faiblesses + correctifs actionnables (MRR).
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={runAudit}
                    disabled={auditLoading || copilotDisabled}
                    className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                  >
                    {auditLoading ? "Analyse…" : "🔎 Lancer l’audit"}
                  </button>
                  <button
                    onClick={clearAudit}
                    className="rounded-xl px-3 py-2 text-sm text-yellow-100 border border-yellow-500/20 bg-black/40 hover:bg-black/60"
                  >
                    Effacer
                  </button>
                </div>
              </div>

              {copilotDisabled ? (
                <div className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-red-200 text-sm">
                  NEXT_PUBLIC_API_URL manquant côté frontend.
                </div>
              ) : null}

              {auditError ? (
                <div className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-red-200 text-sm">
                  {auditError}
                </div>
              ) : null}

              {auditResult ? (
                <textarea
                  value={auditResult}
                  readOnly
                  rows={6}
                  className="mt-3 w-full rounded-2xl bg-black/40 border border-yellow-500/15 px-4 py-3 text-yellow-100 outline-none"
                />
              ) : (
                <div className="mt-3 text-[12px] text-white/45">
                  Texte détecté sur la slide active : {computeSlideText() ? "oui" : "non"}.
                </div>
              )}
            </div>

            <div className="mb-6 rounded-3xl border border-yellow-500/15 bg-black/30">
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="text-yellow-200 font-semibold">Copilot IA — Carrousel (Marketing digital • MRR)</div>
                  <div className="text-white/55 text-sm">Slide active uniquement • texte-only • hooks/légende/hashtags/CTA (safe)</div>
                </div>

                <button
                  onClick={() => setCopilotOpen((v) => !v)}
                  className="rounded-xl border border-yellow-500/25 bg-black/40 px-4 py-2 text-sm font-semibold text-yellow-200 hover:bg-black/55"
                >
                  {copilotOpen ? "Masquer" : "Afficher"}
                </button>
              </div>

              {copilotOpen ? (
                <div className="px-5 pb-5">
                  <div className="flex flex-wrap gap-2">

                    <button
                      type="button"
                      onClick={() => setPromptLibraryOpen((v) => !v)}
                      className="rounded-xl px-3 py-2 text-sm font-semibold border border-yellow-500/25 bg-yellow-500/10 text-yellow-200 hover:bg-yellow-500/15"
                    >
                      ✨ Performeur Réseaux™
                    </button>

                    <button
                      onClick={() => runCopilot("hooks")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      Hooks x10
                    </button>
                    <button
                      onClick={() => runCopilot("slideText")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      Texte slide
                    </button>
                    <button
                      onClick={() => runCopilot("steps")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      3 étapes
                    </button>
                    <button
                      onClick={() => runCopilot("caption")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      Légende IA
                    </button>
                    <button
                      onClick={() => runCopilot("cta")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      CTA
                    </button>
                    <button
                      onClick={() => runCopilot("hashtags")}
                      disabled={aiLoading || copilotDisabled}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      Hashtags
                    </button>
                    <button
                      onClick={() => runCopilot("rewrite")}
                      disabled={aiLoading || copilotDisabled || !targetLayerId}
                      className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                    >
                      Réécrire
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-4">

                {promptLibraryOpen ? (
                  <div className="lg:col-span-12 rounded-3xl border border-yellow-500/20 bg-black/35 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-[0.18em] text-yellow-300">✨ Performeur Réseaux™</div>
                        <div className="mt-1 text-sm text-white/60">Scénarios marketing experts, filtrés par intention, pour créer des contenus qui captent l’attention, engagent et convertissent.</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPromptLibraryOpen(false)}
                        className="rounded-xl border border-yellow-500/20 bg-black/30 px-3 py-2 text-xs font-semibold text-yellow-100 hover:bg-black/50"
                      >
                        Fermer
                      </button>
                    </div>

                    <div className="mt-4 rounded-2xl border border-yellow-500/10 bg-black/25 p-3">
                      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                        <div className="flex flex-wrap gap-2">
                          {socialPromptCategories.map((category) => {
                            const active = selectedSocialPromptCategory === category.key;
                            return (
                              <button
                                key={category.key}
                                type="button"
                                onClick={() => setSelectedSocialPromptCategory(category.key)}
                                className={`rounded-full px-3 py-2 text-xs font-extrabold transition ${
                                  active
                                    ? "bg-[#ffb800] text-black shadow-[0_0_18px_rgba(255,184,0,0.18)]"
                                    : "border border-yellow-500/20 bg-black/35 text-yellow-100 hover:bg-yellow-500/10"
                                }`}
                              >
                                {category.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="inline-flex w-fit rounded-full border border-yellow-500/20 bg-black/35 p-1">
                          {["Simple", "Expert"].map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setSocialPromptMode(mode as "Simple" | "Expert")}
                              className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                                socialPromptMode === mode ? "bg-[#ffb800] text-black" : "text-yellow-100 hover:bg-yellow-500/10"
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>

                      {recommendedSocialPrompt ? (
                        <button
                          type="button"
                          onClick={() => applySocialPromptTemplate(recommendedSocialPrompt)}
                          className="mt-4 w-full rounded-2xl border border-yellow-400/25 bg-yellow-500/10 p-4 text-left transition hover:border-yellow-300/50 hover:bg-yellow-500/15"
                        >
                          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                            <div>
                              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-yellow-300">⭐ Recommandé pour toi</div>
                              <div className="mt-1 text-base font-extrabold text-white">{recommendedSocialPrompt.title}</div>
                              <div className="mt-1 text-sm leading-6 text-white/65">{recommendedSocialPrompt.description}</div>
                            </div>
                            <span className="shrink-0 rounded-xl bg-[#ffb800] px-3 py-2 text-xs font-black text-black">Utiliser</span>
                          </div>
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {visibleSocialPromptLibrary.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applySocialPromptTemplate(item)}
                          className="group rounded-2xl border border-yellow-500/15 bg-black/45 p-4 text-left transition hover:border-yellow-400/45 hover:bg-yellow-500/10"
                        >
                          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-yellow-300">{item.category}</div>
                          <div className="mt-2 text-base font-extrabold text-white group-hover:text-yellow-100">{item.title}</div>
                          <div className="mt-2 text-sm leading-6 text-white/60">{item.description}</div>
                          <div className="mt-4 inline-flex rounded-xl bg-[#ffb800] px-3 py-2 text-xs font-bold text-black">Utiliser ce scénario</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                    <div className="lg:col-span-4">
                      <label className="block text-yellow-300 text-xs mb-2">Sujet / idée (optionnel)</label>
                      <textarea
                        rows={3}
                        value={idea}
                        onChange={(e) => {
                          userTouchedIdeaRef.current = true;
                          setIdea(e.target.value);
                        }}
                        placeholder="Ex : Les 7 erreurs du potager de balcon…"
                        className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                      />

                      {!missionId && <div className="mt-3">
                        <label className="block text-yellow-300 text-xs mb-2">Nombre de slides</label>
                        <select value={manualSlideCount} onChange={(e) => setManualSlideCount(Number(e.target.value))} className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100">
                          <option value={0}>Automatique ({autonomousCount} slides)</option>
                          {Array.from({ length: 18 }, (_, i) => i + 3).map(n => <option key={n} value={n}>{n} slides</option>)}
                        </select>
                      </div>}
                      <div className="mt-3 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-yellow-300 text-xs mb-2">Réseau</label>
                          <select
                            value={network}
                            onChange={(e) => setNetwork(e.target.value as Network)}
                            className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                          >
                            <option>Instagram</option>
                            <option>TikTok</option>
                            <option>LinkedIn</option>
                            <option>Facebook</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-yellow-300 text-xs mb-2">Objectif</label>
                          <select
                            value={objective}
                            onChange={(e) => {
                              userTouchedObjectiveRef.current = true;
                              setObjective(e.target.value as Objective);
                            }}
                            className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                          >
                            <option>Attirer</option>
                            <option>Éduquer</option>
                            <option>Convertir</option>
                            <option>Story</option>
                          </select>
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="block text-yellow-300 text-xs mb-2">Angle</label>
                        <select
                          value={angle}
                          onChange={(e) => {
                            userTouchedAngleRef.current = true;
                            setAngle(e.target.value as Angle);
                          }}
                          className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                        >
                          <option>MRR débutant</option>
                          <option>Produit digital</option>
                          <option>Objection</option>
                          <option>Storytelling</option>
                          <option>Preuve</option>
                          <option>Tutoriel</option>
                          <option>Erreur fréquente</option>
                          <option>Mindset / discipline</option>
                        </select>
                      </div>

                      <div className="mt-3">
                        <label className="block text-yellow-300 text-xs mb-2">Ton / Style (LGD)</label>
                        <input
                          value={tone}
                          onChange={(e) => setTone(e.target.value)}
                          className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                        />
                      </div>

                      <div className="mt-3">
                        <label className="block text-yellow-300 text-xs mb-2">Appliquer sur le layer texte (slide active)</label>
                        <select
                          value={targetLayerId}
                          onChange={(e) => setTargetLayerId(e.target.value)}
                          className="w-full rounded-2xl bg-black/40 border border-yellow-500/20 px-4 py-3 text-yellow-100 outline-none"
                        >
                          {textLayers.length === 0 ? <option value="">Aucun layer texte</option> : null}
                          {textLayers.map((l: any) => (
                            <option key={String(l.id)} value={String(l.id)}>
                              {String(l.id)} — “{clip(String(l.text || ""))}”
                            </option>
                          ))}
                        </select>

                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => syncEditorSelection(targetLayerId || defaultTargetId)}
                            disabled={!targetLayerId && !defaultTargetId}
                            className="rounded-xl px-3 py-2 text-xs text-yellow-100 border border-yellow-500/20 bg-black/40 hover:bg-black/60 disabled:opacity-60"
                          >
                            Sélectionner ce layer dans l’éditeur
                          </button>
                          <div className="text-[11px] text-white/45">La cible texte reste synchronisée avec la slide active.</div>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-8">
                      <div className="rounded-3xl p-4 bg-black/30 border border-yellow-500/15">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-yellow-200 font-semibold">Résultat IA</div>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              onClick={() => !missionId && idea.trim() ? void generateMissionCarrousel() : void runCopilot("caption")}
                              disabled={aiLoading || copilotDisabled}
                              className="rounded-xl px-4 py-2 text-sm font-extrabold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60 shadow-[0_0_18px_rgba(255,184,0,0.16)]"
                              title="Génère un contenu complet avec le scénario Performeur Réseaux™, le réseau, l’objectif, l’angle et le ton sélectionnés."
                            >
                              ✨ Générer Performeur
                            </button>
                            <button
                              onClick={() => injectCopilotOutputToCanvas(aiOutput)}
                              disabled={aiLoading || !aiOutput.trim()}
                              className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                            >
                              Injecter dans le canvas
                            </button>
                            <button
                              onClick={() => applyToLayer(aiOutput)}
                              disabled={aiLoading || !aiOutput || textLayers.length === 0}
                              className="rounded-xl px-3 py-2 text-sm font-semibold text-black bg-[#ffb800] hover:brightness-110 disabled:opacity-60"
                            >
                              Appliquer au layer
                            </button>
                            <button
                              onClick={() => {
                                setAiOutput("");
                                setAiHooks([]);
                                setAiError(null);
                              }}
                              className="rounded-xl px-3 py-2 text-sm text-yellow-100 border border-yellow-500/20 bg-black/40 hover:bg-black/60"
                            >
                              Effacer
                            </button>
                          </div>
                        </div>

                        {aiError ? (
                          <div className="mt-3 rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-red-200 text-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                              <div>{aiError}</div>
                              {isQuotaError(aiError) ? (
                                <button
                                  type="button"
                                  onClick={openPlans}
                                  className="shrink-0 rounded-xl border border-yellow-500/25 bg-black/35 px-3 py-2 text-xs font-semibold text-yellow-200 hover:bg-black/50"
                                >
                                  Voir les plans
                                </button>
                              ) : null}
                            </div>
                          </div>
                        ) : null}

                        {aiLoading ? (
                          <div className="mt-3 rounded-2xl border border-yellow-500/15 bg-black/25 px-4 py-8">
                            <div className="flex flex-col items-center justify-center gap-4">
                              <div className="h-8 w-8 animate-spin rounded-full border-2 border-yellow-400 border-t-transparent" />
                              <div className="text-sm text-white/70">Génération IA en cours...</div>
                              <div className="text-xs text-white/45 text-center">
                                LGD prépare une proposition premium à injecter dans ton carrousel.
                              </div>
                            </div>
                          </div>
                        ) : aiHooks.length > 0 ? (
                          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                            {aiHooks.map((h, idx) => (
                              <button
                                key={`${idx}-${h}`}
                                onClick={() => {
                                  setAiOutput(h);
                                  applyToLayer(h);
                                }}
                                className="text-left rounded-2xl border border-yellow-500/15 bg-black/40 hover:bg-black/55 px-4 py-3 text-yellow-100"
                              >
                                <div className="text-[11px] text-white/45 mb-1">Suggestion {idx + 1}</div>
                                <div className="text-sm font-semibold">{h}</div>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <>
                            <textarea
                              value={aiOutput}
                              onChange={(e) => setAiOutput(e.target.value)}
                              placeholder="Les résultats IA apparaîtront ici…"
                              rows={8}
                              className="mt-3 w-full rounded-2xl bg-black/40 border border-yellow-500/15 px-4 py-3 text-yellow-100 outline-none"
                            />
                           {aiOutput ? (
  <div className="mt-3 text-[11px] text-white/45">
    {aiOutput.startsWith("#")
      ? "Mode attendu : uniquement des hashtags."
      : aiOutput.includes("\n")
      ? "Mode attendu : uniquement des CTA, 1 par ligne."
      : "Mode attendu : uniquement une légende courte, sans CTA ni hashtags."}
  </div>
) : null}
                          </>
                        )}

                        {targetLayer ? (
                          <div className="mt-3 text-[11px] text-white/45">
                            Layer cible : <span className="text-yellow-200">{String((targetLayer as any)?.id || "")}</span>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>


            <details className="mb-4 rounded-2xl border border-yellow-500/20 bg-black/30 p-4">
              <summary className="cursor-pointer font-semibold text-yellow-200">🎨 Mon style graphique LGD</summary>
              <p className="mt-2 text-xs text-white/60">Ton identité visuelle, réutilisable dans tes prochains carrousels sur cet appareil.</p>
              <div className="mt-3 space-y-3">
                {(["hook", "body", "cta"] as StyleRole[]).map(role => {
                  const st = styleDraft[role];
                  const field = "w-full rounded-xl border border-yellow-500/25 bg-black px-3 py-2 text-yellow-100";
                  return <div key={role} className="rounded-xl border border-yellow-500/30 p-3 space-y-2">
                    <div className="font-semibold text-yellow-200">{role === "hook" ? "Titre / Hook" : role === "body" ? "Body / Contenu" : "CTA / Appel à l’action"}</div>
                    <label className="block text-xs text-white/70">Police
                      <select className={field} value={st.fontFamily} onChange={e => changeTypography(role, {fontFamily:e.target.value})}>
                        {Array.from(new Set(["Montserrat","Inter","Poppins","Arial","Roboto","Open Sans","Lato","Georgia",st.fontFamily || "Inter"])).map(font => <option key={font} value={font}>{font}</option>)}
                      </select>
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-xs text-white/70">Taille (px)<input className={field} type="number" min={25} max={160} value={st.fontSize} onChange={e => changeTypography(role,{fontSize:Math.max(25,Math.min(160,Number(e.target.value)||25))})}/></label>
                      <label className="text-xs text-white/70">Graisse<select className={field} value={st.fontWeight} onChange={e => changeTypography(role,{fontWeight:Number(e.target.value)})}>{[[400,"Normal"],[500,"Moyen"],[600,"Semi-gras"],[700,"Gras"],[800,"Extra-gras"]].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    </div>
                    <div className="text-xs text-white/70">Couleur de police</div>
                    <div className="flex flex-wrap items-center gap-2">
                      {presetColors.map(color => <button key={color} type="button" aria-label={"Couleur "+color} onClick={() => changeTypography(role,{color})} className="h-7 w-7 rounded-full border border-white/30" style={{backgroundColor:color}} />)}
                      <input aria-label="Couleur personnalisée" type="color" value={st.color || "#FFFFFF"} onChange={e => changeTypography(role,{color:e.target.value})}/>
                      <span className="text-xs text-white/70">{st.color}</span>
                      <button type="button" disabled={!st.color || presetColors.includes(st.color.toUpperCase()) || customColors.includes(st.color.toUpperCase())} onClick={() => addCustomColor(st.color || "")} className="rounded-lg border border-yellow-500/25 px-2 py-1 text-xs text-yellow-100 disabled:opacity-40">+ Ajouter à ma palette</button>
                      {customColors.map(color => <div key={color} className="inline-flex items-center gap-1"><button type="button" aria-label={"Couleur personnalisée "+color} onClick={() => changeTypography(role,{color})} className="h-7 w-7 rounded-full border border-white/30" style={{backgroundColor:color}}/><button type="button" aria-label={"Supprimer "+color} title={"Supprimer "+color} onClick={() => {setCustomColors(old => old.filter(v => v !== color));setStyleNotice("");}} className="px-1 text-xs text-white/70">×</button></div>)}
                    </div>
                    <div className="rounded-lg bg-black/40 p-2 break-words" style={{fontFamily:st.fontFamily,fontWeight:st.fontWeight,color:st.color,fontSize:st.fontSize || 28}}>Aperçu de ton style</div>
                  </div>;
                })}
              </div>
              <button type="button" disabled={styleLoading || !styleOwner} onClick={memorizeTypography} className="mt-3 w-full rounded-xl bg-[#ffb800] px-3 py-3 font-semibold text-black disabled:opacity-50">Enregistrer mon style graphique</button>
              <button type="button" disabled={styleLoading || !styleOwner} onClick={resetTypography} className="mt-2 rounded-xl border border-yellow-500/25 px-3 py-2 text-yellow-100 disabled:opacity-50">Réinitialiser mon style</button>
              {styleLoading && <p className="mt-2 text-xs text-white/60">Identification du compte…</p>}
              {styleAuthError && <p role="alert" className="mt-2 text-sm text-red-300">{styleAuthError}</p>}
              {styleNotice && <p role="status" className="mt-2 text-sm text-yellow-100">{styleNotice}</p>}
            </details>
            <EditorLayout
              key={`${activeSlideId}-${editorRefreshKey}`}
              getTextRoleStyles={() => {
                const saved = readTypography();
                return { hook: { ...defaults.hook, ...saved.hook }, body: { ...defaults.body, ...saved.body }, cta: { ...defaults.cta, ...saved.cta } };
              }}
              initialLayers={activeSlide?.layers ?? []}
              initialLayersKey={`${activeSlideId}-${editorRefreshKey}`}
              initialUI={draftUI}
              onUIChange={handleUIChange}
              onChange={updateLayers}
              mobileToolsOpen={mobileToolsOpen}
              onCloseMobileTools={onCloseMobileTools}
            />

            <SchedulePlannerModal
              open={scheduleOpen}
              loading={scheduleLoading}
              defaultTitle={plannerTitle}
              onClose={() => setScheduleOpen(false)}
              onConfirm={handleScheduleConfirm}
            />

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {slides.map((s, idx) => {
                const active = s.id === activeSlideId;
                return (
                  <button
                    key={s.id}
                    onClick={() => setActiveSlideId(s.id)}
                    className={[
                      "px-4 py-2 rounded-xl border text-sm",
                      active
                        ? "bg-[#ffb800] text-black border-[#ffb800]"
                        : "bg-black/40 text-yellow-100 border-yellow-500/20 hover:bg-black/55",
                    ].join(" ")}
                  >
                    Slide {idx + 1}
                  </button>
                );
              })}

              <button
                onClick={addSlide}
                className="px-4 py-2 rounded-xl border border-yellow-500/25 bg-yellow-500/10 text-yellow-200 hover:bg-yellow-500/15"
              >
                + Ajouter
              </button>

              <button
                onClick={duplicateActiveSlide}
                className="px-4 py-2 rounded-xl border border-yellow-500/25 bg-yellow-500/10 text-yellow-200 hover:bg-yellow-500/15"
              >
                Dupliquer
              </button>

              <button
                onClick={deleteActiveSlide}
                className="px-4 py-2 rounded-xl border border-red-500/25 bg-red-500/10 text-red-200 hover:bg-red-500/15"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
