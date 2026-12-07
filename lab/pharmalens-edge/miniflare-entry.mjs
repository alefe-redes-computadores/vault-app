// Only this test entry points to local PostgREST. Never include it in a deployment.
import { createWorker } from './worker.mjs';
import { storageAdapter, r2Storage } from './storage.mjs';
export default {
  fetch(request,env) {
    return createWorker({
      authority: async(authorization,args)=>{
        const response=await fetch(env.TEST_POSTGREST,{
          method:'POST', headers:{authorization,'content-type':'application/json','x-vault-edge-proof':'synthetic-lab-proof'},
          body:JSON.stringify({p_input:args}),
        });
        if(!response.ok)throw Error('lab authority transport failed');
        return response.json();
      },
      storage:storageAdapter({r2:r2Storage(env.PRIVATE_R2)}),
      limiter:async()=>true,
      cache:globalThis.caches?.default,
    })(request,{catalog:true,write:true,origins:['http://localhost','https://localhost']});
  }
};
