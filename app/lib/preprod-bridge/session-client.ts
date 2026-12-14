"use client";
import {useMemo,useSyncExternalStore} from "react";
import {parseSession,validUser,sameSession,scopedKey} from "./session-core.mjs";
const KEY="lgd-test-d3-session";
const EVENT="lgd:test-session";
export type TestUser={id:number;email:string;is_active:boolean;is_admin:boolean;full_name?:string;plan?:string};
export type TestSession={marker:string;user:TestUser};
function raw(){try{return typeof window==="undefined"?"":localStorage.getItem(KEY)||"";}catch{return "";}}
export function currentSession():TestSession|null{return parseSession(raw());}
export function sameCurrent(session:TestSession|null){return sameSession(session,currentSession());}
function notify(){window.dispatchEvent(new Event(EVENT));}
export function saveSession(session:TestSession){
 if(!parseSession(JSON.stringify(session)))throw Error("Identité TEST refusée.");
 localStorage.setItem(KEY,JSON.stringify(session));notify();
}
export function clearSession(expected?:TestSession|null){
 if(expected!==undefined&&!sameCurrent(expected))return;
 localStorage.removeItem(KEY);notify();
}
export function refreshUser(expected:TestSession,user:TestUser){
 if(!sameCurrent(expected)||!validUser(user)||user.id!==expected.user.id||user.email!==expected.user.email)return false;
 // Identity remains atomic; do not generate a refresh event if the stored snapshot is unchanged.
 if(JSON.stringify(user)!==JSON.stringify(currentSession()?.user))saveSession({marker:expected.marker,user});
 return true;
}
export function subscribeSession(listener:()=>void){
 const storage=(e:StorageEvent)=>{if(e.key===KEY||e.key===null)listener();};
 window.addEventListener(EVENT,listener);window.addEventListener("storage",storage);
 window.addEventListener("focus",listener);window.addEventListener("pageshow",listener);
 document.addEventListener("visibilitychange",listener);
 return ()=>{window.removeEventListener(EVENT,listener);window.removeEventListener("storage",storage);window.removeEventListener("focus",listener);window.removeEventListener("pageshow",listener);document.removeEventListener("visibilitychange",listener);};
}
export function useTestSession(){const snapshot=useSyncExternalStore(subscribeSession,raw,()=>"");return useMemo(()=>parseSession(snapshot) as TestSession|null,[snapshot]);}
export function readScoped(key:string,temporary=false){
 const name=scopedKey(currentSession(),key);if(!name)return null;
 try{return (temporary?sessionStorage:localStorage).getItem(name);}catch{return null;}
}
export function writeScoped(key:string,value:string,temporary=false){
 const name=scopedKey(currentSession(),key);if(!name)return;
 try{(temporary?sessionStorage:localStorage).setItem(name,value);}catch{}
}
