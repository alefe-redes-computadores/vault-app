/** A local, account-epoch-scoped serial queue. It does not grant write
 * permission. The repository must still validate the person and guard inside
 * its durable transaction. Failed requests cannot poison subsequent choices.
 */
export function createPersonSelectionLease(){
 let tail=Promise.resolve(),revision=0,pending=0;
 const stale=()=>Error("Conta ou seleção alterada. Confira a pessoa novamente.");
 return {
  idle(){return pending===0;},
  bootstrap(isCurrent:()=>boolean){
   const captured=revision;
   return ()=>isCurrent()&&pending===0&&revision===captured;
  },
  enqueue<T>(isCurrent:()=>boolean,work:(guard:()=>void,isLatest:()=>boolean)=>Promise<T>):Promise<T>{
   if(!isCurrent())return Promise.reject(stale());
   const requested=++revision;pending++;
   const guard=()=>{if(!isCurrent())throw stale();};
   const isLatest=()=>isCurrent()&&requested===revision;
   const result=tail.then(async()=>{guard();return work(guard,isLatest);});
   const settled=result.finally(()=>{pending--;});
   tail=settled.then(()=>{},()=>{});
   return settled;
  },
 };
}
