/** Transport for the caller's existing offline queue. It does not own a session or persist tokens. */
export function edgeAttachmentClient({ endpoint, getAccessToken, fetcher=fetch }) {
  const base=new URL(endpoint);
  if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)
    throw Error('invalid Edge endpoint');
  const call=async (id,operation,method,body,contentType,expectedToken)=>{
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) throw Error('invalid operation id');
    try {
      const token=await getAccessToken();
      if(!token || (expectedToken && token!==expectedToken)) return {state:'needs_session'};
      const response=await fetcher(new URL('/v1/attachments/'+id+'/'+operation,base),{
        method, body, redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10_000),
        headers:{authorization:'Bearer '+token,...(contentType?{'content-type':contentType}:{})},
      });
      if(response.ok){
        if(operation==='download') return {state:'active',file:await response.blob()};
        return await response.json();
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
