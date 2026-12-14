// TEST branch only. Shared by middleware, Node route handlers and offline tests.
// No secrets are read at module initialization; never import into client components.
import {memoryTarget} from "./alex-memory-core.mjs";
export const HOST="legenerateurdigital-fron-git-121100-stephanes-projects-4f681166.vercel.app";
export const ORIGIN="https://"+HOST;
export const BACKEND="https://lgd-trial-shield-backend-test.onrender.com";
export const BRANCH="test/ter-4-2-a-trial-expiration";
export const GATE="__Host-lgd-test-gate";
export const SESSION="__Host-lgd-test-session";
export const GATE_TTL=7200;
export const SESSION_TTL=3600;
export const MAX_FILE=3*1024*1024;
export const MAX_BODY=MAX_FILE+65536;
const enc=new TextEncoder(), dec=new TextDecoder();
const hex=/^[a-f0-9]{64}$/;
export const synthetic=/^lgd-r2-[a-f0-9]{32}@example\.invalid$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const jwt=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const now=()=>Math.floor(Date.now()/1000);
const bytesToHex=b=>Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
const unhex=s=>Uint8Array.from(s.match(/../g)||[],v=>parseInt(v,16));
export const random=()=>bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
export function config(env,host){
  const gate=env.LGD_TEST_BRIDGE_OPERATOR_SECRET||"", access=env.LGD_TEST_BRIDGE_ACCESS_KEY||"";
  if(env.VERCEL_ENV!=="preview"||env.VERCEL_GIT_COMMIT_REF!==BRANCH||host!==HOST||
     env.LGD_TEST_BRIDGE_MODE!=="isolated-v1"||!hex.test(gate)||
     !/^[A-Za-z0-9_-]{48,256}$/.test(access)||gate===access)return null;
  return {gate,access};
}
export function sameOrigin(headers,method){
  const origin=headers.get("origin"), site=headers.get("sec-fetch-site");
  return (!site||site==="same-origin"||site==="none")&&
    (method==="GET"||method==="HEAD"?(!origin||origin===ORIGIN):origin===ORIGIN);
}
export function equal(a,b){
  if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;
  let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
async function key(secret,purpose){
  const digest=await crypto.subtle.digest("SHA-256",enc.encode("LGD TEST D2:"+purpose+":"+secret));
  return crypto.subtle.importKey("raw",digest,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(secret,purpose,value){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const body=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode(ORIGIN+":"+purpose)},await key(secret,purpose),enc.encode(JSON.stringify(value)));
  // compact base64url, no JWT or key in plaintext cookie
  const b64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  return bytesToHex(iv)+"."+b64(new Uint8Array(body));
}
async function open(secret,purpose,token){
  if(typeof token!=="string"||token.length>3800||!/^([a-f0-9]{24})\.([A-Za-z0-9_-]+)$/.test(token))return null;
  try{
    const [iv,data]=token.split(".");
    const raw=Uint8Array.from(atob(data.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
    const decoded=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unhex(iv),additionalData:enc.encode(ORIGIN+":"+purpose)},await key(secret,purpose),raw)));
    if(!Number.isInteger(decoded.exp)||decoded.exp<=now())return null;
    return decoded;
  }catch{return null;}
}
export async function makeGate(secret){
  const nonce=random();
  return seal(secret,"gate",{nonce,exp:now()+GATE_TTL});
}
export async function readGate(secret,cookie){
  const g=await open(secret,"gate",cookie);
  return g&&hex.test(g.nonce)&&g.exp<=now()+GATE_TTL?g:null;
}
export async function makeSession(secret,gate,token,email,userId){
  if(typeof token!=="string"||token.length>1800||!jwt.test(token)||!synthetic.test(email)||!Number.isSafeInteger(userId)||userId<=0)throw Error("invalid identity");
  const marker=random();
  const cookie=await seal(secret,"session",{nonce:gate.nonce,marker,token,email,userId,exp:Math.min(gate.exp,now()+SESSION_TTL)});
  if(cookie.length>3800)throw Error("session too large");
  return {marker,cookie};
}
export async function readSession(secret,gate,cookie,authorization){
  const s=await open(secret,"session",cookie);
  if(!s||s.nonce!==gate.nonce||s.exp>gate.exp||!hex.test(s.marker)||!synthetic.test(s.email)||!Number.isSafeInteger(s.userId)||s.userId<=0||!jwt.test(s.token))return null;
  return equal(authorization||"","Bearer "+s.marker)?s:null;
}
export function target(method,parts){
  if(!Array.isArray(parts)||parts.some(p=>typeof p!=="string"||!p||p.includes("/")||p.includes("\\")||p.includes("%")))return null;
  const path=parts.join("/");
  const fixed={
    "POST auth/login":"/auth/login","POST auth/logout":"/auth/logout",
    "GET auth/me":"/auth/me","GET auth/subscription":"/auth/subscription",
    "GET ai-quota/status":"/ai-quota/status","GET ai-quota/global":"/ai-quota/global",
    "GET ai-quota":"/ai-quota/","GET business-assets":"/business-assets",
    "POST business-assets":"/business-assets"
  };
  if(Object.prototype.hasOwnProperty.call(fixed,method+" "+path))return fixed[method+" "+path];
  const memory=memoryTarget(method,parts);
  if(memory)return memory;
  if(parts[0]!=="business-assets"||!uuid.test(parts[1]||""))return null;
  if(parts.length===2&&method==="DELETE")return "/"+path;
  if(parts.length===3&&((method==="GET"&&parts[2]==="download")||(method==="POST"&&parts[2]==="extract")))return "/"+path;
  return null;
}
export async function boundedBody(request,max){
  const length=request.headers.get("content-length");
  if(length!==null&&(!/^\d{1,10}$/.test(length)||Number(length)>max))throw Error("size");
  if(!request.body)return new Uint8Array();
  const reader=request.body.getReader(), chunks=[];
  let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>max){await reader.cancel();throw Error("size");}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  if(length!==null&&Number(length)!==total)throw Error("size");
  const out=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength;}
  return out;
}
