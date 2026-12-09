'use strict';
// Execute the actual useAuth effect through deterministic React ports. This
// is a race contract, not a browser or server authorization certification.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('hooks/useAuth.ts','utf8');
const exposed=source+'\nexport {useAuthState as exerciseAuthState};\n';
const code=ts.transpileModule(exposed,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const turn=()=>new Promise(resolve=>setImmediate(resolve));
const A={id:'synthetic-a'},B={id:'synthetic-b'},session=user=>({user});
function fixture(){
 let emit,resolveRead,rejectRead,dispose,readCalls=0,subscriptions=0,removed=0,index=0;
 const values=[],writes=[];
 const read=new Promise((resolve,reject)=>{resolveRead=resolve;rejectRead=reject;});
 const react={createContext:()=>({}),createElement:()=>null,useContext:()=>null,useCallback:f=>f,useMemo:f=>f(),useState:initial=>{const i=index++;values[i]=initial;return [initial,v=>{values[i]=v;writes.push([i,v]);}];},useEffect:fn=>{dispose=fn();}};
 const auth={getSession:()=>{readCalls++;return read;},onAuthStateChange:fn=>{emit=fn;subscriptions++;return {data:{subscription:{unsubscribe:()=>removed++}}};},getUser:()=>{throw Error('remote auth forbidden in bootstrap');}};
 const module={exports:{}};
 new Function('module','exports','require',code)(module,module.exports,n=>n==='react'?react:n==='@/lib/supabase/client'?{supabase:{auth}}:n==='@/lib/supabase/auth'?{signIn:async()=>({}),signUp:async()=>({}),signOut:async()=>({})}:require(n));
 module.exports.exerciseAuthState();
 assert.equal(readCalls,1);assert.equal(subscriptions,1);
 return {values,writes,emit:(event,user)=>emit(event,user?session(user):null),resolve:(user,error=null)=>resolveRead({data:{session:user?session(user):null},error}),reject:()=>rejectRead(Error('storage unavailable')),close:()=>{dispose();assert.equal(removed,1);}};
}
(async()=>{
 let f=fixture();f.resolve(A);await turn();assert.deepEqual(f.values.slice(0,2),[A,false]);f.emit('INITIAL_SESSION',A);assert.equal(f.values[0],A);f.close();
 f=fixture();f.emit('SIGNED_IN',B);f.resolve(A);await turn();f.emit('INITIAL_SESSION',A);assert.deepEqual(f.values.slice(0,2),[B,false]);f.close();
 f=fixture();f.emit('SIGNED_OUT',null);f.resolve(A);await turn();f.emit('INITIAL_SESSION',A);assert.deepEqual(f.values.slice(0,2),[null,false]);f.close();
 f=fixture();f.emit('INITIAL_SESSION',B);f.resolve(A);await turn();assert.equal(f.values[0],B);f.close();
 f=fixture();f.resolve(null);await turn();assert.equal(f.values[1],true);f.emit('INITIAL_SESSION',null);assert.deepEqual(f.values.slice(0,2),[null,false]);f.close();
 f=fixture();f.resolve(A,Error('bad storage'));await turn();assert.equal(f.values[1],true);f.emit('INITIAL_SESSION',B);assert.deepEqual(f.values.slice(0,2),[B,false]);f.close();
 f=fixture();f.reject();await turn();assert.equal(f.values[1],true);f.emit('INITIAL_SESSION',A);assert.equal(f.values[0],A);f.close();
 f=fixture();f.close();f.resolve(A);await turn();f.emit('SIGNED_IN',B);assert.equal(f.writes.length,0);
 console.log('XVIII_AUTH_BOOTSTRAP_RACE_CONTRACTS_PASS=8');
})().catch(e=>{console.error(e);process.exitCode=1;});
