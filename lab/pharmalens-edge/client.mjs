import { MAX_BYTES, boundedBytes } from './content.mjs';

/** Transport for the caller's existing offline queue. It does not own a session or persist tokens. */
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const successStates = Object.freeze({
  reserve: ['reserved','active'], upload: ['staged'], finalize: ['active'], erase: ['deleted'],
});
export function edgeAttachmentClient({ endpoint, getAccessToken, fetcher=fetch }) {
  const base=new URL(endpoint);
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)
    throw Error('invalid Edge endpoint');
  const call=async (id,operation,method,body,contentType,expectedToken)=>{
    if (!uuid.test(id)) throw Error('invalid operation id');
    try {
      const token=await getAccessToken();
      if(!token || (expectedToken && token!==expectedToken)) return {state:'needs_session'};
      const response=await fetcher(new URL('/v1/attachments/'+id+'/'+operation,base),{
        method, body, redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10_000),
        headers:{authorization:'Bearer '+token,...(contentType?{'content-type':contentType}:{})},
      });
      // Credential change takes precedence over any transport result, including a malformed ACK.
      if(await getAccessToken()!==token) {
        try { await response.body?.cancel(); } catch { /* no response from old session is used */ }
        return {state:'needs_session'};
      }
      if(response.ok){
        // Do not acknowledge a different intention, an unexpected phase, or a malformed 2xx.
        // A changed credential cannot complete a request belonging to the earlier session.
        let result;
        if(operation==='download'){
          if(response.headers.get('content-type')!=='image/png') return {state:'retry'};
          const bytes=await boundedBytes(response.body,MAX_BYTES);
          result={state:'active',file:new Blob([bytes],{type:'image/png'})};
        }else{
          if(!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??'')) return {state:'retry'};
          const data=JSON.parse(new TextDecoder().decode(await boundedBytes(response.body,4096)));
          if(!data||data.id!==id||!successStates[operation]?.includes(data.state)) return {state:'retry'};
          result={id,state:data.state,...(typeof data.expiresAt==='string'?{expiresAt:data.expiresAt}:{})};
        }
        if(await getAccessToken()!==token) return {state:'needs_session'};
        return result;
      }
      if(response.status===429||response.status>=500) return {state:'retry'};
      if(response.status===401) return {state:'needs_session'};
      return {state:'blocked',status:response.status};
    } catch { return {state:'retry'}; }
  };
  return {
    async resume({id,person,sha256,size,body}) {
      let token;
      try { token=await getAccessToken(); } catch { return {state:'retry'}; }
      if(!token) return {state:'needs_session'};
      const reserved=await call(id,'reserve','POST',JSON.stringify({person,sha256,size,mime:'image/png'}),'application/json',token);
      if(reserved.state==='active'||reserved.state!=='reserved') return reserved;
      const staged=await call(id,'upload','PUT',body,'image/png',token);
      // Concurrent completion after reserve is reconciled via the idempotent finalization.
      if(staged.state!=='staged'&&!(staged.state==='blocked'&&staged.status===409)) return staged;
      return call(id,'finalize','POST',undefined,undefined,token);
    },
    read:id=>call(id,'download','GET'),
    erase:id=>call(id,'erase','POST'),
  };
}
