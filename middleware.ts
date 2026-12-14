// Branch-only TEST perimeter. Do not merge this middleware into main.
import {NextRequest,NextResponse} from "next/server";
import {config as settings,readGate,GATE,ORIGIN} from "./app/lib/preprod-bridge/security.mjs";
const pages=new Set(["/auth/login","/dashboard","/dashboard/business-assets","/dashboard/business-memory"]);
function secure(res:NextResponse){
  res.headers.set("Cache-Control","private, no-store");
  res.headers.set("X-Robots-Tag","noindex, nofollow");
  res.headers.set("Referrer-Policy","no-referrer");
  res.headers.set("X-Content-Type-Options","nosniff");
  res.headers.set("Content-Security-Policy","default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  return res;
}
export async function middleware(req:NextRequest){
  const path=req.nextUrl.pathname;
  // Assets contain no runtime secrets; all dynamic routes below fail closed.
  if(path.startsWith("/_next/static/")||path.startsWith("/images/")||path==="/favicon.ico")return NextResponse.next();
  const conf=settings(process.env,req.headers.get("host"));
  if(!conf)return secure(new NextResponse("LGD TEST : passerelle désactivée.",{status:503}));
  if(path==="/test-access"||path.startsWith("/api/test-bridge/"))return secure(NextResponse.next());
  if(!["GET","HEAD"].includes(req.method))return secure(new NextResponse("Route TEST refusée.",{status:404}));
  if(path!=="/"&&!pages.has(path))return secure(new NextResponse("Module non autorisé dans ce diagnostic TEST.",{status:404}));
  if(!await readGate(conf.gate,req.cookies.get(GATE)?.value))return secure(NextResponse.redirect(ORIGIN+"/test-access"));
  if(path==="/")return secure(NextResponse.redirect(ORIGIN+"/auth/login"));
  // Avoid old B6 ticket flow and arbitrary dashboard query features.
  if(req.nextUrl.searchParams.has("b6"))return secure(new NextResponse("Ancien diagnostic désactivé.",{status:404}));
  return secure(NextResponse.next());
}
export const config={matcher:["/:path*"]};
