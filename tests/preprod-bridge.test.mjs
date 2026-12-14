import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import * as s from "../app/lib/preprod-bridge/security.mjs";
globalThis.crypto??=webcrypto;
const env={VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:s.BRANCH,LGD_TEST_BRIDGE_MODE:"isolated-v1",LGD_TEST_BRIDGE_OPERATOR_SECRET:"a".repeat(64),LGD_TEST_BRIDGE_ACCESS_KEY:"b".repeat(64)};
test("fails closed outside exact preview/host or without distinct valid secrets",()=>{
  assert.ok(s.config(env,s.HOST));
  for(const patch of [{VERCEL_ENV:"production"},{VERCEL_GIT_COMMIT_REF:"main"},{LGD_TEST_BRIDGE_MODE:"off"},{LGD_TEST_BRIDGE_ACCESS_KEY:"a".repeat(64)},{LGD_TEST_BRIDGE_OPERATOR_SECRET:"short"}])assert.equal(s.config({...env,...patch},s.HOST),null);
  assert.equal(s.config(env,"other.vercel.app"),null);
  assert.equal(s.config({},s.HOST),null);
});
test("method/path allowlist, no admin or redirect path",()=>{
  for(const [m,p] of [["POST","auth/login"],["GET","auth/me"],["GET","ai-quota/status"],["GET","ai-quota/global"],["POST","business-assets"],["GET","business-assets"]])assert.equal(s.target(m,p.split("/")),"/"+p);
  const id="a1234567-1234-1234-1234-123456789abc";
  assert.equal(s.target("GET",["business-assets",id,"download"]),"/business-assets/"+id+"/download");
  assert.equal(s.target("POST",["business-assets",id,"extract"]),"/business-assets/"+id+"/extract");
  assert.equal(s.target("DELETE",["business-assets",id]),"/business-assets/"+id);
  for(const [m,p] of [["POST","auth/register"],["POST","admin/trial-shield/access"],["POST","_test/b73c3d/create"],["GET","https://prod"],["POST","coach/chat"],["GET","business-assets/../download"],["GET","business-assets/%2f/download"],["PUT","business-assets"],["GET","constructor"]])assert.equal(s.target(m,p.split("/")),null);
});
test("origin and CSRF checks",()=>{
  assert.equal(s.sameOrigin(new Headers({origin:s.ORIGIN}),"POST"),true);
  assert.equal(s.sameOrigin(new Headers(),"POST"),false);
  assert.equal(s.sameOrigin(new Headers({origin:"https://other.invalid"}),"GET"),false);
  assert.equal(s.sameOrigin(new Headers({"sec-fetch-site":"cross-site"}),"GET"),false);
});
test("encrypted session, tamper, gate binding, marker binding and expiry",async()=>{
  const secret=env.LGD_TEST_BRIDGE_OPERATOR_SECRET, gCookie=await s.makeGate(secret), gate=await s.readGate(secret,gCookie);
  assert.ok(gate);
  assert.equal(await s.readGate("c".repeat(64),gCookie),null);
  assert.equal(await s.readGate(secret,gCookie.slice(0,30)+"!"+gCookie.slice(31)),null);
  const email="lgd-r2-"+"1".repeat(32)+"@example.invalid",jwt="header.payload.signature";
  const session=await s.makeSession(secret,gate,jwt,email,1);
  assert.ok(!session.cookie.includes(jwt)&&!session.marker.includes(jwt));
  assert.equal((await s.readSession(secret,gate,session.cookie,"Bearer "+session.marker)).token,jwt);
  assert.equal(await s.readSession(secret,gate,session.cookie,"Bearer "+jwt),null);
  assert.equal(await s.readSession(secret,{...gate,nonce:s.random()},session.cookie,"Bearer "+session.marker),null);
  assert.equal(await s.readSession(secret,{...gate,exp:0},session.cookie,"Bearer "+session.marker),null);
  assert.equal((await s.readSession(secret,gate,session.cookie,"Bearer "+session.marker)).userId,1);
  await assert.rejects(s.makeSession(secret,gate,jwt,"real@example.com",1));
  await assert.rejects(s.makeSession(secret,gate,jwt,email,0));
});
test("body bounds even without content length",async()=>{
  assert.equal((await s.boundedBody(new Request("https://example.invalid",{method:"POST",body:"abc"}),3)).length,3);
  await assert.rejects(s.boundedBody(new Request("https://example.invalid",{method:"POST",body:"abcd"}),3));
  await assert.rejects(s.boundedBody(new Request("https://example.invalid",{method:"POST",body:"abc",headers:{"content-length":"2"}}),3));
});

test("Alex memory only through exact read routes",()=>{
  for(const path of ["coach/memory-v4","coach/conversation/archive","coach/conversation/archive/before/9223372036854775807"]){
    assert.equal(s.target("GET",path.split("/")),"/"+path);
    for(const method of ["POST","PUT","PATCH","DELETE"])assert.equal(s.target(method,path.split("/")),null);
  }
  for(const path of ["coach/chat","coach/conversation/archive/before/9223372036854775808","coach/conversation/archive/before/0","coach/conversation/archive/before/1%2f","coach/memory-v4/extra"])assert.equal(s.target("GET",path.split("/")),null);
});
