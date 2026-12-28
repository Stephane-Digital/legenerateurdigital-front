/** S7.10 BIS: ephemeral, one-use navigation intent. Never store raw project text or session tokens. */
export const HANDOFF_KEY = "lgd:alex:intertools:handoff:v1";
const TTL = 120_000;
const templates: Record<string, Record<string, string>> = {
  canva: {
    carousel: "Prépare un carrousel Instagram de 7 diapositives (1080 × 1350) : accroche, problème, bénéfices confirmés et appel à l’action. Style clair et adapté à la cible.",
    visual: "Prépare un visuel promotionnel lisible sur mobile, avec une accroche, les bénéfices confirmés de l’offre et un appel à l’action.",
    ebook: "Propose une mise en page d’ebook lisible et cohérente, en conservant le contenu validé. Prépare une couverture et une hiérarchie visuelle adaptée à la cible.",
  },
  systemeio: {
    funnel: "Prépare un brouillon de tunnel de vente : parcours, pages, sections, appel à l’action et contrôles avant publication. Ne configure ni paiement ni envoi.",
    sales_page: "Prépare un brouillon de page de vente adaptée à la cible : accroche, problème, offre et appel à l’action. N’invente ni preuve ni garantie.",
    email_sequence: "Prépare une séquence email adaptée à la cible et à l’offre. Prévois les objets, les messages et les appels à l’action, sans envoi automatique.",
  },
  stan: {
    product_page: "Prépare une fiche produit claire : titre, description, contenu confirmé, prix connu et appel à l’action. N’invente ni livraison ni garantie.",
    storefront: "Prépare un brouillon de vitrine pour l’offre : structure, présentation, visuels et appel à l’action. Ne publie rien automatiquement.",
  },
};
function fact(value: unknown, limit: number): string {
  if(typeof value !== "string") return "";
  const clean=value.replace(/[\u0000-\u001f\u007f]+/g," ").trim();
  // Leave overlong fields to the existing structured prompt, rather than truncating a claim.
  return clean.length <= limit ? clean : "";
}
export function prepareBrief(project: Record<string,unknown>, tool: string|null, goal: string|null): string {
  if(!tool||!goal||!Object.prototype.hasOwnProperty.call(templates,tool)||!Object.prototype.hasOwnProperty.call(templates[tool],goal))return "";
  const parts=[templates[tool][goal]];
  const offer=fact(project.offerDescription,220), audience=fact(project.targetAudienceDescription,130);
  if(offer)parts.push("Offre déclarée : "+offer+".");
  if(audience)parts.push("Cible déclarée : "+audience+".");
  const resources=project.businessResourcesV3;
  const price=resources&&typeof resources==="object"&&!Array.isArray(resources)?(resources as Record<string,unknown>).priceEUR:undefined;
  if(typeof price==="number"&&Number.isFinite(price)&&price>=0&&price<=100000000)
    parts.push("Prix confirmé : "+new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2}).format(price)+" €.");
  // No time budget, maturity, financial objectives, raw notes, excerpts or unapproved deliverables.
  return parts.join("\n").slice(0,600);
}
export function compatibleTools(stage: unknown): string[] {
  switch(stage){
    case "product":case "promotion":return ["canva","internal"];
    case "sales":return ["systemeio","stan","internal"];
    case "email":return ["systemeio","internal"];
    case "planning":case "market":return ["internal"];
    default:return [];
  }
}
export async function makeSignature(value: string): Promise<string> {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
}
export type Handoff = {nonce:string;signature:string;ownerKey:string;expires:number;intent:string;preferred_tool:string};
export function writeHandoff(storage: Pick<Storage,"setItem">, value: Omit<Handoff,"nonce"|"expires">, now=Date.now(), nonce=crypto.randomUUID()): string {
  storage.setItem(HANDOFF_KEY,JSON.stringify({...value,nonce,expires:now+TTL}));
  return nonce;
}
export function takeHandoff(storage: Pick<Storage,"getItem"|"removeItem">, search: string, now=Date.now()): Handoff|null {
  const q=new URLSearchParams(search), nonce=q.get("handoff");
  if(!nonce)return null;
  try {
    const raw=storage.getItem(HANDOFF_KEY);
    if(!raw)return null;
    const value=JSON.parse(raw) as Handoff;
    if(value.nonce!==nonce)return null; // Another tab's newer handoff is not ours to consume.
    storage.removeItem(HANDOFF_KEY);
    if(q.get("advice")!=="1"||q.get("intent")!==value.intent||q.get("preferred_tool")!==value.preferred_tool||
       !/^[a-f0-9]{64}$/.test(value.signature)||!/^user:[1-9][0-9]*$/.test(value.ownerKey)||
       !Number.isSafeInteger(value.expires)||now>=value.expires||value.expires>now+TTL)return null;
    return value;
  }catch{return null;}
}
