export function isObject(x){return x!==null&&typeof x==="object"&&!Array.isArray(x);}

export function validOwner(value,uid){return isObject(value)&&Number.isSafeInteger(uid)&&uid>0&&value.user_id===uid;}

export function validCursor(value){return typeof value==="string"&&/^[1-9][0-9]{0,18}$/.test(value)&&(value.length<19||value<="9223372036854775807");}

export function compareCursor(a,b){return a.length===b.length?(a===b?0:a<b?-1:1):a.length<b.length?-1:1;}

export function memoryTarget(method,parts){
 if(method!=="GET"||!Array.isArray(parts))return null;
 if(parts.length===2&&parts[0]==="coach"&&parts[1]==="memory-v4")return "/coach/memory-v4";
 if(parts.length===3&&parts[0]==="coach"&&parts[1]==="conversation"&&parts[2]==="archive")return "/coach/conversation/archive";
 if(parts.length===5&&parts[0]==="coach"&&parts[1]==="conversation"&&parts[2]==="archive"&&parts[3]==="before"&&validCursor(parts[4]))return "/coach/conversation/archive/before/"+parts[4];
 return null;
}

export function validMessage(row,archived=false){
 return isObject(row)&&typeof row.id==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(row.id)&&
 ["user","assistant"].includes(row.role)&&typeof row.content==="string"&&row.content.trim().length>0&&
 Array.from(row.content).length<=40000&&!row.content.includes("\0")&&typeof row.created_at==="string"&&
 row.created_at.length>0&&row.created_at.length<=40&&(!archived||validCursor(row.seq));
}

export function validJson(value){
 let count=0;
 function walk(x,depth){
   if(++count>100000||depth>32)return false;
   if(x===null||typeof x==="boolean"||typeof x==="string")return true;
   if(typeof x==="number")return Number.isFinite(x);
   if(Array.isArray(x))return x.every(v=>walk(v,depth+1));
   if(isObject(x))return Object.keys(x).every(k=>walk(x[k],depth+1));
   return false;
 }
 return walk(value,0);
}

export function validMemory(value,uid){
 if(!validOwner(value,uid)||typeof value.profile_exists!=="boolean"||
 !isObject(value.memory)||!validJson(value.memory)||!Array.isArray(value.recent_messages)||
 value.recent_messages.length>20)return false;
 if(value.profile_exists?typeof value.revision!=="string"||!/^[a-f0-9]{64}$/.test(value.revision):value.revision!==null||Object.keys(value.memory).length!==0||value.recent_messages.length!==0)return false;
 return value.recent_messages.every(x=>validMessage(x))&&new Set(value.recent_messages.map(x=>x.id)).size===value.recent_messages.length;
}

export function validArchive(value,uid,before=null){
 if(!validOwner(value,uid)||!Array.isArray(value.items)||value.items.length>15||
 (before!==null&&!validCursor(before))||
 (value.next_before!==null&&!validCursor(value.next_before)))return false;
 if(!value.items.every(x=>validMessage(x,true)))return false;
 if(new Set(value.items.map(x=>x.id)).size!==value.items.length)return false;
 for(let i=0;i<value.items.length;i++){
   const prev=i?value.items[i-1].seq:before;
   if(prev!==null&&compareCursor(value.items[i].seq,prev)>=0)return false;
 }
 return value.next_before===null||(value.items.length===15&&value.next_before===value.items[14].seq);
}

export function validMemoryResponse(path,value,uid){
 if(path==="/coach/memory-v4")return validMemory(value,uid);
 if(path==="/coach/conversation/archive")return validArchive(value,uid);
 const prefix="/coach/conversation/archive/before/";
 if(path.startsWith(prefix))return validArchive(value,uid,path.slice(prefix.length));
 return false;
}

export function appendPage(previous,page,uid,before){
 if(!Array.isArray(previous)||previous.length>300||!validArchive(page,uid,before)||previous.length+page.items.length>300)throw Error("archive invalid");
 if(previous.length&&previous[previous.length-1].seq!==before)throw Error("cursor mismatch");
 if(!previous.length&&before!==null)throw Error("cursor mismatch");
 const ids=new Set(previous.map(x=>x.id)),seqs=new Set(previous.map(x=>x.seq));
 if(page.items.some(x=>ids.has(x.id)||seqs.has(x.seq)))throw Error("archive duplicate");
 return previous.concat(page.items);
}

export function fold(s){return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}

export function matchesMessage(row,query,role="all"){
 return (role==="all"||row.role===role)&&fold(row.content).includes(fold(query.trim()));
}

export function mayApply(captured,current,issued,latest,active){
 return active===true&&!!captured&&!!current&&captured.marker===current.marker&&
 captured.user.id===current.user.id&&captured.user.email===current.user.email&&issued===latest;
}
