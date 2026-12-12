/** AU02: duplicate SDK SIGNED_IN with the exact same session is not a
 * change of authority. Token renewal, sign-out, a different session, user
 * update and every unknown event remain invalidating. No token is persisted
 * or exposed. This filter never authenticates or grants permission. */
type SessionIdentity={user:{id:string};access_token:string}|null;
export function createMacro02AuthChangeFilter(){
 let previous:SessionIdentity=null,seen=false;
 return (event:string,session:SessionIdentity):boolean=>{
  const same=seen&&!!previous&&!!session&&previous.user.id===session.user.id&&previous.access_token===session.access_token;
  if(event==="INITIAL_SESSION"){
   if(!seen){seen=true;previous=session;return false;}
   const invalid=!same&&(!!previous||!!session);previous=session;return invalid;
  }
  seen=true;previous=session;
  return !(event==="SIGNED_IN"&&same);
 };
}
