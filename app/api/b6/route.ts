import { NextRequest, NextResponse } from "next/server";

const host = "legenerateurdigital-fron-git-121100-stephanes-projects-4f681166.vercel.app";
const origin = "https://" + host;
const cookie = "__Host-lgd-b6";
const steps = ["exchange","activate","login","dashboard","expire"];
const key = /^[0-9a-f]{64}$/;
function reply(data: object, status = 200) {
  return NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex"}});
}

export async function POST(req: NextRequest) {
  if (process.env.VERCEL_ENV !== "preview" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "test/ter-4-2-a-trial-expiration" ||
      req.headers.get("host") !== host || req.headers.get("origin") !== origin ||
      req.headers.get("content-type") !== "application/json" || req.nextUrl.search)
    return reply({detail:"Prévisualisation B.6 non autorisée."},403);
  const size=Number(req.headers.get("content-length"));
  if (!Number.isInteger(size) || size<=0 || size>4096) return reply({},413);
  try {
    const {op,code,password,proof}=await req.json();
    const ticket=op==="exchange"?code:req.cookies.get(cookie)?.value;
    if (!steps.includes(op) || typeof ticket!=="string" || !key.test(ticket))
      return reply({detail:"Code ou session invalide. Repars de Render."},401);
    const payload: Record<string,string>={op};
    if (op==="activate" || op==="login") {
      if(typeof password!=="string" || password.length<6 || Buffer.byteLength(password)>72)
        return reply({detail:"Mot de passe temporaire de 6 caractères à 72 octets."},400);
      payload.password=password;
    }
    if(op==="activate"){
      if(typeof proof!=="string" || !proof || proof.length>2048) return reply({},400);
      payload.proof=proof;
    }
    const r=await fetch("https://lgd-trial-shield-backend-test.onrender.com/b6/step",{
      method:"POST",headers:{Origin:origin,Authorization:"Bearer "+ticket,"Content-Type":"application/json"},
      body:JSON.stringify(payload),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)
    });
    const data=await r.json();
    if(!r.ok) return reply({detail:typeof data.detail==="string"?data.detail:"Contrôle refusé."},r.status);
    const {session,...result}=data;
    const res=reply(result);
    if(op==="exchange" || op==="expire"){
      if(op==="exchange" && (typeof session!=="string" || !key.test(session))) return reply({},502);
      res.cookies.set(cookie,op==="exchange"?session:"",{httpOnly:true,secure:true,sameSite:"strict",path:"/",maxAge:op==="exchange"?300:0});
    }
    return res;
  } catch {
    return reply({detail:"Serveur de test indisponible. Repars de Render."},503);
  }
}
