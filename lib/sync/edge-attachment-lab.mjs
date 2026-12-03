import { edgeAttachmentClient } from '../../lab/pharmalens-edge/client.mjs';

const fixture = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGPQAAAAKgApazFUcwAAAABJRU5ErkJggg==';
const sha256 = 'cb38870fccec92d646c2dfb81bdf915a15c13aa278d6cdfd369172afc142b9f4';
const table = 'edge_attachment_lab';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// A real canary must opt into one explicit synthetic Auth origin, account and person.
// The public build-time pins are scope guards, not authentication or secrets.
function httpsOrigin(value) {
  try {
    if (typeof value !== 'string' || !value) return null;
    const u=new URL(value);
    return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;
  } catch { return null; }
}
export function edgeFixtureEnabled(config) {
  const s=config?.scope;
  const auth=httpsOrigin(s?.authOrigin), expected=httpsOrigin(s?.expectedAuthOrigin), endpoint=httpsOrigin(config?.endpoint);
  return config?.enabled===true&&!!auth&&auth===expected&&!!endpoint&&endpoint!==auth&&
    typeof s.userId==='string'&&uuid.test(s.userId)&&typeof s.personId==='string'&&uuid.test(s.personId);
}
export function edgeFixtureScopeMatches(config,userId,personId) {
  return edgeFixtureEnabled(config)&&config.scope.userId===userId&&config.scope.personId===personId;
}

function matches(item, current) {
  return current?.id === item.id && current.table === table && current.chave === item.chave &&
    current.operation === 'add' && current.updated_at === item.updated_at &&
    current.payload.id === item.payload.id && current.payload.user_id === item.payload.user_id &&
    current.payload.person_id === item.payload.person_id;
}

export async function processEdgeFixture(db, item, userId, config, getSession, fetcher = fetch) {
  if (!edgeFixtureEnabled(config)) return false;
  const {id, user_id, person_id} = item.payload;
  if (!edgeFixtureScopeMatches(config,userId,person_id)) return false;
  if (!item.id || item.table !== table || item.operation !== 'add' || item.chave !== `${table}:${id}` ||
      typeof id !== 'string' || !uuid.test(id) || typeof person_id !== 'string' || !uuid.test(person_id) ||
      user_id !== userId) throw Error('Intenção Edge fora do escopo desta conta.');
  const scopedPerson = async () => (await db.persons.get(person_id))?.user_id === userId;
  if (!await scopedPerson() || !matches(item, await db.syncQueue.get(item.id))) return false;
  const client = edgeAttachmentClient({
    endpoint:config.endpoint,
    getAccessToken:async()=>{
      if (!await scopedPerson()) return null;
      const session = await getSession();
      return session?.user.id === userId ? session.access_token : null;
    },
    fetcher,
  });
  const body = Uint8Array.from(atob(fixture), character => character.charCodeAt(0));
  const result = await client.resume({id,person:person_id,sha256,size:body.length,body});
  if (result.state === 'needs_session') return false;
  if (result.state !== 'active' || result.id !== id)
    throw Error('Envio sintético Edge sem confirmação correspondente. A fila foi preservada.');
  return db.transaction('rw', [db.persons,db.syncQueue], async()=>{
    if (!await scopedPerson() || !matches(item, await db.syncQueue.get(item.id))) return false;
    await db.syncQueue.delete(item.id);
    return true;
  });
}
