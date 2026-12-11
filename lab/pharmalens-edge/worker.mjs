import { sweep, sweepAuthority } from './sweeper.mjs';
import { runtimePolicy } from './runtime-policy.mjs';
import { MAX_BYTES, boundedBytes, digest, validatePng } from './content.mjs';
import { publishedCatalog } from './catalog.mjs';
import { r2Storage, storageAdapter, supabaseStorage } from './storage.mjs';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const sha = /^[0-9a-f]{64}$/;
const jwt = /^Bearer [A-Za-z0-9_.-]{20,4096}$/;
const png = 'image/png';
const noStore = { 'cache-control':'private, no-store', 'x-content-type-options':'nosniff' };
const json = (status, body, headers={}) => Response.json(body,{status,headers:{...noStore,...headers}});

function authorityClient(env, trace) {
  const origin=new URL(env.SUPABASE_URL);
  if (origin.protocol!=='https:' || origin.username || origin.password || !env.SUPABASE_ANON_KEY ||
      !env.EDGE_AUTHORITY_PROOF) throw Error('authority binding unavailable');
  return async (authorization, args) => {
    trace.stage='rpc_start';
    let response;
    try { response=await fetch(new URL('/rest/v1/rpc/vault_edge_lab_authority',origin),{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(8_000),
      headers:{authorization,apikey:env.SUPABASE_ANON_KEY,'content-type':'application/json',
        'x-vault-edge-proof':env.EDGE_AUTHORITY_PROOF},
      body:JSON.stringify({p_input:args}),
    }); } catch(e) {trace.stage='rpc_fetch_failed';trace.kind=['AbortError','TimeoutError','TypeError','Error'].includes(e?.name)?e.name:'other';throw e;}
    trace.stage='rpc_http';trace.status=response.status;
    if (!response.ok) throw Error('authority unavailable');
    const data=await response.json();trace.stage='rpc_result';trace.code=Number.isInteger(data?.status)?data.status:0;return data;
  };
}
async function validate(bytes, meta) {
  if (bytes.length!==meta.size || await digest(bytes)!==meta.sha256) throw Error('content mismatch');
  await validatePng(bytes);
}
function cors(response, origin) {
  if(!origin) return response;
  const headers=new Headers(response.headers);
  headers.set('access-control-allow-origin',origin);
  headers.append('vary','Origin');
  return new Response(response.body,{status:response.status,headers});
}

export function createWorker({ authority, storage, limiter, cache, clock=Date.now }) {
  return async (request, config={}) => {
    const url=new URL(request.url), method=request.method, path=url.pathname;
    const origin=request.headers.get('origin');
    const allowed=origin && (config.origins??[]).includes(origin);
    const reply=(status,body)=>cors(json(status,body),allowed?origin:null);
    if (origin && !allowed) return json(403,{error:'origin'});
    if (url.search || url.hash) return reply(400,{error:'canonical_url_required'});
    const publicRoute=/^\/v1\/catalog\/([a-z0-9-]{1,32})$/.exec(path);
    const attachment=/^\/v1\/attachments\/([0-9a-f-]{36})\/(reserve|upload|finalize|download|erase|reconcile)$/.exec(path);
    if (!publicRoute && (!attachment||!uuid.test(attachment[1]))) return reply(404,{error:'not_found'});
    if(method==='OPTIONS' && attachment && allowed)
      return cors(new Response(null,{status:204,headers:{...noStore,'access-control-allow-methods':'GET, POST, PUT',
        'access-control-allow-headers':'authorization, content-type', 'access-control-max-age':'0'}}),origin);
    try {
      // Cloudflare overwrites this header at ingress. A direct lab host injects its own limiter.
      if (!await limiter(publicRoute?'catalog':'attachment',request)) return reply(429,{error:'rate_limit'});
      if (publicRoute) {
        if (!['GET','HEAD'].includes(method)) return reply(405,{error:'method'});
        if (request.headers.has('authorization')||request.headers.has('cookie')||request.headers.has('range'))
          return reply(400,{error:'anonymous_canonical_request_required'});
        const body=config.catalog===true?publishedCatalog(publicRoute[1]):null;
        if(!body) return reply(404,{error:'not_found'});
        const headers={'content-type':'application/json; charset=utf-8','cache-control':'public,max-age=30,s-maxage=30',
          'x-content-type-options':'nosniff'};
        if(cache && method==='GET') {
          const key=new Request(url.origin+path);
          try {
            const hit=await cache.match(key);
            const expected=new TextEncoder().encode(body);
            const cached=hit?.ok && !hit.headers.has('set-cookie') &&
              new TextDecoder().decode(await boundedBytes(hit.body,expected.length))===body;
            if(!cached) await cache.put(key,new Response(body,{headers}));
          } catch { /* canonical bundled bytes remain available if cache does not */ }
        }
        return cors(new Response(method==='HEAD'?null:body,{headers}),allowed?origin:null);
      }
      const token=request.headers.get('authorization')??'';
      if(!jwt.test(token)) return reply(401,{error:'session_required'});
      const [,id,op]=attachment;
      const verbs={reserve:'POST',upload:'PUT',finalize:'POST',download:'GET',erase:'POST',reconcile:'POST'};
      if(method!==verbs[op]) return reply(405,{error:'method'});
      const auth=(action,extra={})=>authority(token,{op:action,id,...extra});
      if(op==='reserve') {
        if(config.write!==true) return reply(503,{error:'writes_off'});
        let body;
        try { body=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,1024))); }
        catch { return reply(400,{error:'bad_intent'}); }
        if(!body||!uuid.test(body.person??'')||!Number.isSafeInteger(body.size)||body.size<1||body.size>MAX_BYTES||
            !sha.test(body.sha256??'')||body.mime!==png) return reply(400,{error:'bad_intent'});
        const result=await auth('reserve',{person:body.person,size:body.size,sha256:body.sha256,mime:png});
        if(!result?.ok) return reply(result?.status??403,{error:'denied'});
        return reply(200,{id,state:result.state,expiresAt:result.expiresAt});
      }
      if((op==='upload'||op==='finalize')&&config.write!==true) return reply(503,{error:'writes_off'});
      if(op==='erase') {
        const erased=await auth('erase');
        return erased?.ok?reply(202,{id,state:'deleted'}):reply(erased?.status??403,{error:'denied'});
      }
      const meta=await auth(op);
      if(!meta?.ok) return reply(meta?.status??404,{error:'denied'});
      if(!uuid.test(meta.key??'')||!sha.test(meta.sha256??'')||
          !Number.isSafeInteger(meta.size)||meta.size<1||meta.size>MAX_BYTES) throw Error('bad authority result');
      const store=storage(meta.provider);
      const staging='staging/'+meta.key, final='final/'+meta.key;
      if(op==='download') {
        const data=await boundedBytes(await store.get(final),meta.size);
        if(data.length!==meta.size||await digest(data)!==meta.sha256) throw Error('object mismatch');
        const fresh=await auth('download_check',{key:meta.key});
        if(!fresh?.ok) return reply(404,{error:'denied'});
        return cors(new Response(data,{headers:{...noStore,'content-type':png,
          'content-disposition':'attachment; filename="attachment.png"'}}),allowed?origin:null);
      }
      if(op==='reconcile') {
        await store.remove(staging);
        if(meta.state==='deleted') await store.remove(final);
        if(await store.exists(staging)||(meta.state==='deleted' && await store.exists(final))) return reply(503,{error:'cleanup_pending'});
        const ack=await auth('cleanup_ack',{key:meta.key});
        return ack?.ok?reply(200,{id,state:ack.state}):reply(503,{error:'cleanup_pending'});
      }
      if(op==='finalize'&&meta.state==='active') return reply(200,{id,state:'active'});
      if(!(Date.parse(meta.expiresAt)>clock())) return reply(410,{error:'expired'});
      if(op==='upload') {
        if(request.headers.get('content-type')!==png) return reply(415,{error:'unsupported'});
        let bytes;
        try { bytes=await boundedBytes(request.body,meta.size);await validate(bytes,meta); }
        catch { return reply(422,{error:'invalid_content'}); }
        const fresh=await auth('upload_check',{key:meta.key});
        if(!fresh?.ok) return reply(404,{error:'denied'});
        if(!await store.create(staging,bytes)) await validate(await boundedBytes(await store.get(staging),meta.size),meta);
        return reply(200,{id,state:'staged'});
      }
      const already=await store.get(final);
      const source=already??await store.get(staging);
      if(!source) return reply(409,{error:'upload_required'});
      const bytes=await boundedBytes(source,meta.size);
      await validate(bytes,meta);
      if(!already && !await store.create(final,bytes))
        await validate(await boundedBytes(await store.get(final),meta.size),meta);
      const finish=await auth('commit',{key:meta.key});
      if(!finish?.ok) return reply(finish?.status??409,{error:'denied'});
      // An interrupted staging cleanup cannot undo committed metadata.
      try { await store.remove(staging); } catch { /* laboratory reconciliation handles the retained object */ }
      return reply(200,{id,state:'active'});
    } catch {
      return reply(503,{error:'temporarily_unavailable'});
    }
  };
}

function envStorage(env) {
  return storageAdapter({r2:r2Storage(env.PRIVATE_R2),
    supabase:env.PRIVATE_STORAGE_TOKEN?supabaseStorage({
      url:env.SUPABASE_URL,bucket:env.PRIVATE_STORAGE_BUCKET,
      token:env.PRIVATE_STORAGE_TOKEN,apiKey:env.SUPABASE_ANON_KEY,
    }):undefined});
}

export default {
  async fetch(request,env) {
    try {
      const policy=runtimePolicy(env);
      const trace={stage:'ingress'};
      const handle=createWorker({
        authority:authorityClient(env, trace),
        cache:globalThis.caches?.default,
        storage:envStorage(env),
        limiter:async (route,req)=>{
          const ip=req.headers.get('CF-Connecting-IP');
          trace.stage='limiter';
          if(!ip||!env.EDGE_RATE_LIMIT){trace.stage='limiter_missing';return false;}
          try{const result=await env.EDGE_RATE_LIMIT.limit({key:route+':'+ip});trace.stage='limiter_result';return result.success;}catch(e){trace.stage='limiter_exception';throw e;}
        },
      });
      const response=await handle(request,policy);
      if(!policy.diagnostics)return response;
      const h=new Headers(response.headers);h.set('x-vault-lab-run',env.EDGE_LAB_RUN??'');h.set('x-vault-lab-stage',trace.stage);if(trace.status)h.set('x-vault-lab-upstream-status',String(trace.status));if(trace.code)h.set('x-vault-lab-authority-code',String(trace.code));if(trace.kind)h.set('x-vault-lab-error-kind',trace.kind);
      return new Response(response.body,{status:response.status,headers:h});
    } catch { return json(503,{error:'binding_unavailable'}); }
  },
  async scheduled(_event, env) {
    if (env.EDGE_ADMIN_SWEEP !== 'on') return;
    const result = await sweep({ authority:sweepAuthority(env), storage:envStorage(env) });
    console.log('edge_cleanup', JSON.stringify(result));
  },
};
