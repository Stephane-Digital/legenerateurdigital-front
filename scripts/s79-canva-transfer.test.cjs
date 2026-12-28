/* Targeted contract test against the actual TypeScript handler, without network. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../app/dashboard/coach-ia/inter-tools/page.tsx'),'utf8');
const ast=ts.createSourceFile('page.tsx',src,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let fn;
function visit(node){if(ts.isFunctionDeclaration(node)&&node.name?.text==='copyPrompt')fn=node;ts.forEachChild(node,visit);}
visit(ast);assert(fn);
const code=ts.transpileModule(fn.getText(ast),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function harness(opts={}){
 const log=[];let task,error,notice,data={scope:'s',offer:'o'},current={id:'id',tool:'canva',prompt:'private synthetic prompt',prompt_available:true};
 if(opts.tool)current.tool=opts.tool;
 let valid=true;const lock={current:false};
 const latest={...data,records:[{...current,...opts.fresh}]};if(opts.scope)latest.scope=opts.scope;
 const request=async()=>{log.push('verify');return latest;};
 const nav={clipboard:{writeText:async(value)=>{log.push('copy');assert.equal(value,current.prompt);if(opts.copyError)throw Error('refused'); if(opts.sessionAfterCopy)valid=false;}}};
 const tab={closed:false,opener:{},location:{replace:(url)=>{log.push('navigate');assert.equal(tab.opener,null);assert.equal(url,'https://www.canva.com/ai/');}},close:()=>log.push('close')};
 const win={open:(url,target)=>{log.push('open');assert.equal(url,'about:blank');assert.equal(target,'_blank');return opts.block?null:tab;}};
 const runner=action=>{task=action().catch(e=>{error=e.message;});return task;};
 const handler=new Function('data','current','lock','validSession','request','setData','navigator','window','urls','run','setNotice','setCanvaFallback',code+';return copyPrompt;')(data,current,lock,()=>valid,request,()=>log.push('refresh'),nav,win,{canva:'https://www.canva.com/ai/'},runner,v=>notice=v,v=>{if(v)log.push('fallback');});
 return {click:async(open=true)=>{handler(open);await task;return {log,error,notice}}};
}
(async()=>{
 let r=await harness().click();assert.deepEqual(r.log,['verify','copy','open','navigate']);assert.match(r.notice,/colle-le/);
 r=await harness({block:true}).click();assert.deepEqual(r.log,['verify','copy','open','fallback']);assert.match(r.notice,/bloqué/);
 r=await harness({copyError:true}).click();assert.deepEqual(r.log,['verify','copy']);assert.match(r.error,/refusé/);
 for(const opts of [{fresh:{prompt:'changed'}},{fresh:{prompt_available:false}},{scope:'new'}]){
  r=await harness(opts).click();assert.deepEqual(r.log,['verify','refresh']);assert.match(r.error,/modifiés/);
 }
 r=await harness({sessionAfterCopy:true}).click();assert.deepEqual(r.log,['verify','copy']);assert.match(r.error,/Session modifiée/);
 r=await harness({tool:'stan'}).click();assert.deepEqual(r.log,[]);
 r=await harness({tool:'stan'}).click(false);assert.deepEqual(r.log,['verify','copy']);assert.match(r.notice,/Prompt copié/);
 assert.match(src,/prompt_version!==2/);
 console.log('PASS actual handler: verify -> copy -> opener severed -> Canva AI; popup blocked fallback; refused clipboard; stale scope/source; switched session; other tools preserved; legacy prompt notice');
})().catch(e=>{console.error(e);process.exit(1)});
