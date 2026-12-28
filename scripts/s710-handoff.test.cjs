"use strict";
const assert=require("node:assert/strict"),fs=require("fs"),ts=require("typescript"),path=require("path");
const src=fs.readFileSync(path.join(__dirname,"../app/dashboard/coach-ia/inter-tools/adviceHandoff.ts"),"utf8");
const out=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function("module","exports",out)(mod,mod.exports);
const {prepareBrief,compatibleTools,writeHandoff,takeHandoff,makeSignature,HANDOFF_KEY}=mod.exports;
const project={offerDescription:"Mon premier potager sur un balcon",targetAudienceDescription:"Débutants en appartement",businessResourcesV3:{priceEUR:19,dailyMinutes:183,maturity:"PRIVATE_MATURITY",emailAudience:{email:"private@example.invalid"}},customObjective:"PRIVATE_REVENUE",business_memory_v4:{deliverables:{a:{content:"PRIVATE_DOCUMENT"}}}};
const choices={canva:["carousel","visual","ebook"],systemeio:["funnel","sales_page","email_sequence"],stan:["product_page","storefront"]};
(async()=>{
 for(const [tool,goals] of Object.entries(choices))for(const goal of goals){
   const b=prepareBrief(project,tool,goal);assert(b.length>0&&b.length<=600);
   assert.match(b,/potager sur un balcon/);assert.match(b,/Débutants en appartement/);assert.match(b,/19 €/);
   assert(!/183|PRIVATE_|private@example/.test(b));
 }
 assert.match(prepareBrief(project,"canva","carousel"),/7 diapositives/);
 assert(!prepareBrief({offerDescription:"x"},"canva","carousel").includes("Prix"));
 assert(!prepareBrief({...project,businessResourcesV3:{priceEUR:"19"}},"canva","carousel").includes("Prix"));
 assert.equal(prepareBrief(project,"canva","constructor"),"");
 assert.equal(prepareBrief(project,"__proto__","constructor"),"");
 assert.deepEqual(compatibleTools("sales"),["systemeio","stan","internal"]);
 assert.deepEqual(compatibleTools("promotion"),["canva","internal"]);
 assert.deepEqual(compatibleTools("email"),["systemeio","internal"]);
 const signature=await makeSignature("example");assert.match(signature,/^[a-f0-9]{64}$/);
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const value={signature,ownerKey:"user:42",intent:"promotion",preferred_tool:"canva"};
 const search="?advice=1&intent=promotion&preferred_tool=canva&handoff=nonce";
 writeHandoff(storage,value,1000,"nonce");assert(!values.get(HANDOFF_KEY).includes(project.offerDescription));assert(takeHandoff(storage,search,1001));assert.equal(takeHandoff(storage,search,1002),null);
 writeHandoff(storage,value,1000,"nonce");assert.equal(takeHandoff(storage,search,121000),null);
 writeHandoff(storage,value,1000,"nonce");assert.equal(takeHandoff(storage,search.replace("canva","stan"),1001),null);
 writeHandoff(storage,value,1000,"other");assert.equal(takeHandoff(storage,search,1001),null);assert(values.has(HANDOFF_KEY));
 console.log("PASS all 8 goal briefs; privacy and missing-fact boundaries; compatible options; cryptographic one-use handoff, expiry, tamper rejection");
})().catch(e=>{console.error(e);process.exit(1)});
