export function validUser(u){return !!u&&Number.isSafeInteger(u.id)&&u.id>0&&typeof u.email==="string"&&/^lgd-r2-[a-f0-9]{32}@example\.invalid$/.test(u.email)&&u.is_admin===false&&u.is_active===true;}

export function parseSession(raw){try{const x=JSON.parse(raw||"null");return x&&typeof x.marker==="string"&&/^[a-f0-9]{64}$/.test(x.marker)&&validUser(x.user)?x:null;}catch{return null;}}

export function sameSession(a,b){return !!a&&!!b&&a.marker===b.marker&&a.user.id===b.user.id&&a.user.email===b.user.email;}

export function scopedKey(session,key){return session&&validUser(session.user)&&typeof key==="string"&&/^lgd_[a-z0-9_]+$/.test(key)?"lgd-test-d3:"+session.user.id+":"+key:null;}

export function validQuota(s,uid){
 if(!s||!Number.isSafeInteger(uid)||uid<1||s.user_id!==uid)return false;
 const ints=["monthly_limit","monthly_used","monthly_remaining","daily_limit","daily_used","daily_remaining","available"];
 if(ints.some(k=>!Number.isSafeInteger(s[k])||s[k]<0))return false;
 if(!["active","vigilance","eco","standby"].includes(s.level)||!["daily","monthly","subscription"].includes(s.limiting_scope))return false;
 if(!["azur","essentiel","pro","ultime","canceled"].includes(s.base_plan)||!["azur","essentiel","pro","ultime","canceled"].includes(s.effective_plan))return false;
 if(![null,"essentiel","pro","ultime"].includes(s.next_plan)||typeof s.subscription_inactive!=="boolean")return false;
 if(!["active","trial_expired","trial_unverified","subscription_inactive"].includes(s.access_reason))return false;
 if(s.subscription_inactive!==(s.access_reason!=="active")||s.generation_available!==(s.available>0))return false;
 if(s.monthly_remaining!==Math.max(0,s.monthly_limit-s.monthly_used)||s.daily_remaining!==Math.max(0,s.daily_limit-s.daily_used)||s.available!==Math.min(s.monthly_remaining,s.daily_remaining))return false;
 if(s.subscription_inactive){if(s.limiting_scope!=="subscription"||s.monthly_limit!==0||s.daily_limit!==0||s.level!=="standby")return false;}
 else if(s.limiting_scope!==(s.monthly_remaining<=s.daily_remaining?"monthly":"daily"))return false;
 if(s.level!==expectedLevel(s))return false;
 if(typeof s.daily_key!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s.daily_key)||typeof s.daily_reset_at!=="string"||!Number.isFinite(Date.parse(s.daily_reset_at)))return false;
 if(s.monthly_reset_at!==null&&(typeof s.monthly_reset_at!=="string"||!Number.isFinite(Date.parse(s.monthly_reset_at))))return false;
 if(s.trial_ends_at!==null&&(typeof s.trial_ends_at!=="string"||!Number.isFinite(Date.parse(s.trial_ends_at))))return false;
 return true;
}

export function quotaView(s){return {remaining:s.monthly_remaining,available:s.available,dailyRemaining:s.daily_remaining,used:s.monthly_used,limit:s.monthly_limit,dailyLimit:s.daily_limit,planKey:s.subscription_inactive?"none":s.effective_plan};}

export function canApply(captured,current,issued,latest){return sameSession(captured,current)&&issued===latest;}

export function refreshDeadline(s,receivedAt){const times=[receivedAt+65000];for(const k of ["daily_reset_at","monthly_reset_at","trial_ends_at"]){const t=Date.parse(s[k]||"");if(Number.isFinite(t)&&t>receivedAt)times.push(t);}return Math.min(...times);}

export function expectedLevel(s){
 const band=n=>n<=0?"standby":n<=5000?"eco":n<=20000?"vigilance":"active";
 return s.available>0&&s.daily_used===0&&s.limiting_scope==="daily"?band(s.monthly_remaining):band(s.available);
}

export function statusAt(s,now){
 return !!s&&Number.isFinite(now)&&s.daily_key===new Date(now).toISOString().slice(0,10)&&Date.parse(s.daily_reset_at)>now&&
 !(s.access_reason==="active"&&s.trial_ends_at!==null&&Date.parse(s.trial_ends_at)<=now);
}
