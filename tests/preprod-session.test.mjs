import test from "node:test";
import assert from "node:assert/strict";
import * as api from "../app/lib/preprod-bridge/session-core.mjs";
function suite(api,check){
 const {validUser,parseSession,sameSession,scopedKey,validQuota,quotaView,canApply,refreshDeadline,expectedLevel,statusAt}=api;
 const a={marker:"a".repeat(64),user:{id:1,email:"lgd-r2-"+"1".repeat(32)+"@example.invalid",is_admin:false,is_active:true}};
 const b={marker:"b".repeat(64),user:{...a.user,id:2,email:"lgd-r2-"+"2".repeat(32)+"@example.invalid"}};
 const at=Date.parse("2026-12-14T23:59:00Z");
 const q={user_id:1,base_plan:"pro",effective_plan:"pro",next_plan:"ultime",subscription_inactive:false,access_reason:"active",generation_available:true,monthly_limit:1000000,monthly_used:100000,monthly_remaining:900000,daily_limit:33333,daily_used:0,daily_remaining:33333,available:33333,level:"active",limiting_scope:"daily",daily_key:"2026-12-14",daily_reset_at:"2026-12-15T00:00:00Z",monthly_reset_at:"2027-01-01T00:00:00Z",trial_ends_at:null};
 const cases=[
 ["synthetic identity only",()=>validUser(a.user)&&!validUser({...a.user,is_admin:true})&&!validUser({...a.user,email:"real@example.com"})],
 ["canonical marker only",()=>!!parseSession(JSON.stringify(a))&&!parseSession(JSON.stringify({...a,marker:"JWT"}))&&!parseSession("{")],
 ["account A/B distinct local keys",()=>scopedKey(a,"lgd_history")!==scopedKey(b,"lgd_history")&&scopedKey(a,"lgd_history")!== "lgd_history"],
 ["same owner reconnect retains local key",()=>scopedKey(a,"lgd_history")===scopedKey({...a,marker:b.marker},"lgd_history")&&!sameSession(a,{...a,marker:b.marker})],
 ["anonymous scope denied",()=>scopedKey(null,"lgd_history")===null],
 ["late response A rejected in B",()=>!canApply(a,b,1,1)],
 ["out of order response rejected",()=>!canApply(a,a,1,2)&&canApply(a,a,2,2)],
 ["active response",()=>validQuota(q,1)],
 ["exact bands and initial trial exception",()=>{
   const base={...q,daily_used:1,limiting_scope:"daily"};
   return [0,1,5000,5001,20000,20001].map(available=>expectedLevel({...base,available})).join(",")==="standby,eco,eco,vigilance,vigilance,active"&&expectedLevel({...q,available:20000,daily_used:0,monthly_remaining:150000})==="active";
 }],
 ["old day response rejected at UTC midnight",()=>statusAt(q,at)&&!statusAt(q,Date.parse("2026-12-15T00:00:00Z"))],
 ["old trial-active response rejected at end",()=>!statusAt({...q,trial_ends_at:"2026-12-14T23:59:00Z"},at)],
 ["expired trial response remains readable",()=>statusAt({...q,access_reason:"trial_expired",trial_ends_at:"2026-12-14T23:00:00Z"},at)],
 ["vigilance response",()=>validQuota({...q,daily_used:18333,daily_remaining:15000,available:15000,level:"vigilance"},1)],
 ["eco response",()=>validQuota({...q,daily_used:30333,daily_remaining:3000,available:3000,level:"eco"},1)],
 ["daily standby with monthly balance",()=>{const s={...q,daily_used:33333,daily_remaining:0,available:0,level:"standby",generation_available:false};return validQuota(s,1)&&quotaView(s).available===0&&quotaView(s).remaining===900000;}],
 ["monthly standby",()=>validQuota({...q,monthly_used:1000000,monthly_remaining:0,available:0,level:"standby",limiting_scope:"monthly",generation_available:false},1)],
 ["expired trial preserves usage, zero rights",()=>{const s={...q,base_plan:"azur",effective_plan:"azur",next_plan:null,access_reason:"trial_expired",subscription_inactive:true,generation_available:false,monthly_limit:0,monthly_remaining:0,daily_limit:0,daily_remaining:0,available:0,level:"standby",limiting_scope:"subscription",trial_ends_at:"2026-12-14T23:00:00Z"};return validQuota(s,1)&&quotaView(s).planKey==="none"&&quotaView(s).used===100000;}],
 ["reactivated pro response",()=>validQuota(q,1)&&quotaView(q).planKey==="pro"],
 ["wrong owner or malformed response denied",()=>!validQuota(q,2)&&!validQuota(null,1)&&!validQuota({...q,available:"33333"},1)],
 ["inconsistent available denied",()=>!validQuota({...q,available:900000},1)],
 ["contradictory inactive denied",()=>!validQuota({...q,subscription_inactive:true},1)&&!validQuota({...q,level:"standby"},1)],
 ["daily reset deadline",()=>refreshDeadline(q,at)===Date.parse(q.daily_reset_at)],
 ["monthly reset and expiry earliest deadline",()=>refreshDeadline({...q,monthly_reset_at:"2026-12-14T23:59:10Z",trial_ends_at:"2026-12-14T23:59:20Z"},at)===at+10000],
 ["freshness bounded even after old monthly timestamp",()=>refreshDeadline({...q,daily_reset_at:"2026-12-16T00:00:00Z",monthly_reset_at:"2026-12-01T00:00:00Z"},at)===at+65000]
 ];for(const [name,fn] of cases)check(name,fn);
}
suite(api,(name,fn)=>test(name,()=>assert.equal(fn(),true)));
