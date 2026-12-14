import {NextRequest,NextResponse} from "next/server";
import {config,sameOrigin,readGate,makeSession,readSession,target,boundedBody,synthetic,GATE,SESSION,SESSION_TTL,MAX_FILE,MAX_BODY,BACKEND,ORIGIN} from "../../../lib/preprod-bridge/security.mjs";
import {validMemoryResponse} from "../../../lib/preprod-bridge/alex-memory-core.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=60;
const cookieOptions={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers});
const fail=(status:number,detail="Opération TEST refusée.")=>reply({detail},status);
type Context={params:Promise<{path:string[]}>};
async function bridge(req:NextRequest,ctx:Context){
  const conf=config(process.env,req.headers.get("host"));
  if(!conf)return fail(503,"Passerelle TEST désactivée.");
  if(req.nextUrl.search||!sameOrigin(req.headers,req.method))return fail(403);
  const path=target(req.method,(await ctx.params).path);
  if(!path)return fail(404);
  const gate=await readGate(conf.gate,req.cookies.get(GATE)?.value);
  if(!gate)return fail(401,"Accès opérateur expiré. Revenir sur /test-access.");
  const login=path==="/auth/login";
  const session=login?null:await readSession(conf.gate,gate,req.cookies.get(SESSION)?.value,req.headers.get("authorization"));
  if(!login&&!session)return fail(401,"Session TEST expirée. Reconnectez-vous.");
  if(path==="/auth/logout"){
    const res=reply({message:"Déconnexion TEST"});
    res.cookies.set(SESSION,"",{...cookieOptions,maxAge:0});
    return res;
  }
  const upstreamHeaders=new Headers({"X-LGD-Preprod-Key":conf.access,"Origin":ORIGIN,"Accept":"application/json"});
  if(session)upstreamHeaders.set("Authorization","Bearer "+session.token);
  let body:Uint8Array|undefined;
  let email="";
  try{
    if(login){
      if(req.headers.get("content-type")!=="application/json")return fail(400);
      const value=JSON.parse(new TextDecoder().decode(await boundedBody(req,4096)));
      email=typeof value.email==="string"?value.email.trim().toLowerCase():"";
      if(!synthetic.test(email)||typeof value.password!=="string"||!value.password||new TextEncoder().encode(value.password).length>72)return fail(403);
      body=new TextEncoder().encode(JSON.stringify({email,password:value.password}));
      upstreamHeaders.set("Content-Type","application/json");
    }else if(path==="/business-assets"&&req.method==="POST"){
      const type=req.headers.get("content-type")||"";
      if(!/^multipart\/form-data; boundary=[A-Za-z0-9'()+_,.\/:=?-]{1,70}$/.test(type))return fail(400);
      body=await boundedBody(req,MAX_BODY);
      if(!body.length)return fail(400);
      upstreamHeaders.set("Content-Type",type);
    }else if(req.method!=="GET"){
      if((await boundedBody(req,64)).length)return fail(400);
      if(req.method==="POST")body=new Uint8Array();
    }
  }catch{return fail(400,"Données TEST invalides ou trop volumineuses.");}
  try{
    const upstream=await fetch(BACKEND+path,{method:req.method,headers:upstreamHeaders,body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(50000)});
    if(!upstream.ok){await upstream.body?.cancel();return fail(upstream.status>=400&&upstream.status<=499?upstream.status:503);}
    if(path.endsWith("/download")){
      const bytes=await boundedBody(upstream,MAX_BODY);
      return new NextResponse(bytes,{status:200,headers:{...headers,"Content-Type":"application/octet-stream","Content-Disposition":"attachment"}});
    }
    const result=JSON.parse(new TextDecoder().decode(await boundedBody(upstream,MAX_BODY)));
    if(login){
      if(result.user?.email!==email||result.user?.is_admin!==false||result.user?.is_active!==true)return fail(403);
      const signed=await makeSession(conf.gate,gate,result.access_token,email,result.user.id);
      const res=reply({access_token:signed.marker,token:signed.marker,user:result.user});
      res.cookies.set(SESSION,signed.cookie,{...cookieOptions,maxAge:SESSION_TTL});
      return res;
    }
    if((path==="/auth/me"||path==="/auth/subscription")&&(result.id!==session?.userId||result.email!==session?.email||result.is_admin!==false||result.is_active!==true))return fail(403);
    if(path.startsWith("/ai-quota/")&&result.user_id!==session?.userId)return fail(403);
    if(path.startsWith("/coach/")&&!validMemoryResponse(path,result,session?.userId))return fail(403,"Mémoire TEST non confirmée.");
    if(path==="/business-assets"&&req.method==="GET")result.max_file_bytes=Math.min(MAX_FILE,result.max_file_bytes);
    return reply(result,upstream.status);
  }catch{return fail(503,"Render TEST indisponible ou réponse hors limites.");}
}
export const GET=bridge;
export const POST=bridge;
export const DELETE=bridge;
