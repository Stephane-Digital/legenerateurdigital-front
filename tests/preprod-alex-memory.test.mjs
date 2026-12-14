import test from "node:test";
import assert from "node:assert/strict";
import * as api from "../app/lib/preprod-bridge/alex-memory-core.mjs";
function suite(api,check){
 const {validCursor,compareCursor,memoryTarget,validMemory,validArchive,validMemoryResponse,appendPage,matchesMessage,mayApply}=api;
 const uid=17, row=(seq,id="m"+seq)=>({seq:String(seq),id,role:"assistant",content:"Ébauche du projet",created_at:"2026-12-14T12:00:00Z"});
 const page={user_id:uid,items:Array.from({length:15},(_,i)=>row(50-i)),next_before:"36"};
 const memory={user_id:uid,profile_exists:true,revision:"a".repeat(64),memory:{deliverables:{x:{text:"test"}}},recent_messages:[row(1)]};
 const a={marker:"a",user:{id:uid,email:"a@example.invalid"}}, b={marker:"b",user:{id:18,email:"b@example.invalid"}};
 const cases=[
 ["only three exact GET routes",()=>memoryTarget("GET",["coach","memory-v4"])==="/coach/memory-v4"&&memoryTarget("GET",["coach","conversation","archive"])==="/coach/conversation/archive"&&memoryTarget("GET",["coach","conversation","archive","before","36"])==="/coach/conversation/archive/before/36"],
 ["no mutations",()=>["POST","PUT","PATCH","DELETE","HEAD"].every(m=>memoryTarget(m,["coach","memory-v4"])===null)],
 ["no chat, recovery, arbitrary profile or traversal",()=>["coach/chat","coach/conversation/clear","coach-profile/business-memory-recover","coach/conversation/archive/before/../","coach/conversation/archive/before/1?user_id=2"].every(p=>memoryTarget("GET",p.split("/"))===null)],
 ["cursor exact positive int64",()=>validCursor("1")&&validCursor("9223372036854775807")&&["0","01","-1","1.2","9223372036854775808","1e3","١",1].every(x=>!validCursor(x))],
 ["cursor no numeric rounding",()=>compareCursor("9223372036854775806","9223372036854775807")===-1&&compareCursor("99","100")===-1],
 ["memory owner A only",()=>validMemory(memory,uid)&&!validMemory(memory,18)],
 ["empty profile honest",()=>validMemory({user_id:uid,profile_exists:false,revision:null,memory:{},recent_messages:[]},uid)&&!validMemory({...memory,profile_exists:false},uid)],
 ["invalid revision and structure",()=>!validMemory({...memory,revision:"old"},uid)&&!validMemory({...memory,memory:[]},uid)],
 ["nonfinite data rejected",()=>!validMemory({...memory,memory:{x:Infinity}},uid)],
 ["duplicate recent ID rejected",()=>!validMemory({...memory,recent_messages:[row(1),row(1)]},uid)],
 ["recent role and content rejected",()=>!validMemory({...memory,recent_messages:[{...row(1),role:"system"}]},uid)&&!validMemory({...memory,recent_messages:[{...row(1),content:"\0"}]},uid)],
 ["archive owner and page size",()=>validArchive(page,uid)&&!validArchive(page,18)&&!validArchive({...page,items:page.items.concat(row(35))},uid)],
 ["empty archive permitted",()=>validArchive({user_id:uid,items:[],next_before:null},uid)],
 ["archive cursor matches last item",()=>!validArchive({...page,next_before:"35"},uid)&&!validArchive({...page,items:[row(1)],next_before:"1"},uid)],
 ["strict descending order",()=>!validArchive({...page,items:page.items.slice().reverse()},uid)],
 ["previous cursor is exclusive",()=>!validArchive(page,uid,"50")&&validArchive(page,uid,"51")],
 ["valid continuation",()=>appendPage(page.items,{user_id:uid,items:[row(35),row(34)],next_before:null},uid,"36").length===17],
 ["duplicate across pages refused",()=>{try{appendPage(page.items,{user_id:uid,items:[row(35,page.items[0].id)],next_before:null},uid,"36");return false;}catch{return true;}}],
 ["mismatched cursor refused",()=>{try{appendPage(page.items,{user_id:uid,items:[row(34)],next_before:null},uid,"35");return false;}catch{return true;}}],
 ["response dispatch validates owner",()=>validMemoryResponse("/coach/memory-v4",memory,uid)&&!validMemoryResponse("/coach/memory-v4",memory,18)&&!validMemoryResponse("/coach/chat",memory,uid)],
 ["search case and accents",()=>matchesMessage(row(1),"EBAUCHE")&&!matchesMessage(row(1),"absent")],
 ["role filter",()=>matchesMessage(row(1),"projet","assistant")&&!matchesMessage(row(1),"projet","user")],
 ["stale account response rejected",()=>!mayApply(a,b,1,1,true)],
 ["same account new session rejected",()=>!mayApply(a,{...a,marker:"new"},1,1,true)],
 ["out of order or hidden response rejected",()=>mayApply(a,a,2,2,true)&&!mayApply(a,a,1,2,true)&&!mayApply(a,a,2,2,false)]
 ];for(const [name,fn] of cases)check(name,fn);
}
suite(api,(name,fn)=>test(name,()=>assert.equal(fn(),true)));
