import {NextRequest,NextResponse} from "next/server";
import {config,sameOrigin,equal,makeGate,boundedBody,GATE,SESSION,GATE_TTL,ORIGIN} from "../lib/preprod-bridge/security.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const cookieOptions={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const html=(message="",status=200)=>new NextResponse(`<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LGD TEST</title><style>body{background:#090909;color:#f5dc9b;font:16px system-ui;margin:0;padding:24px}main{max-width:440px;margin:12vh auto;border:1px solid #816729;border-radius:20px;padding:24px}input,button{box-sizing:border-box;width:100%;padding:14px;margin:12px 0;border-radius:10px;font:inherit}input{background:#171717;color:white;border:1px solid #816729}button{background:#f5c64c;color:black;border:0;font-weight:bold}p{line-height:1.6}</style><main><h1>LGD · Préproduction</h1><p>Accès réservé au diagnostic. Utiliser uniquement des comptes fictifs.</p><form method="post" action="/test-access"><label for="code">Code opérateur TEST</label><input id="code" name="code" type="password" maxlength="64" required autocomplete="off"><button>Accéder à la connexion LGD</button></form><p role="status">${message}</p></main></html>`,{status,headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
export async function GET(req:NextRequest){
  if(!config(process.env,req.headers.get("host"))||req.nextUrl.search)return html("Passerelle désactivée.",503);
  return html();
}
export async function POST(req:NextRequest){
  const conf=config(process.env,req.headers.get("host"));
  if(!conf||!sameOrigin(req.headers,"POST")||req.nextUrl.search)return html("Accès refusé.",403);
  try{
    if(req.headers.get("content-type")!=="application/x-www-form-urlencoded")return html("Accès refusé.",400);
    const body=new URLSearchParams(new TextDecoder().decode(await boundedBody(req,256)));
    if(body.getAll("code").length!==1||!equal(body.get("code"),conf.gate))return html("Code incorrect.",403);
    const res=NextResponse.redirect(ORIGIN+"/auth/login",303);
    Object.entries(headers).forEach(([k,v])=>res.headers.set(k,v));
    res.cookies.set(GATE,await makeGate(conf.gate),{...cookieOptions,maxAge:GATE_TTL});
    res.cookies.set(SESSION,"",{...cookieOptions,maxAge:0});
    return res;
  }catch{return html("Accès refusé.",400);}
}
