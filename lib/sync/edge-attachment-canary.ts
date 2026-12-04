import { db } from '@/lib/db';
import { supabase } from '@/lib/supabase/client';
import { enfileirarOperacao, solicitarProcessamentoSync } from './enfileirarOperacao';
import { edgeFixtureEnabled, edgeFixtureScopeMatches } from './edge-attachment-lab.mjs';

// This is an isolated synthetic canary, never a production storage adapter.
// Only the already-authorized lab Auth and Worker origins may receive tokens.
const LAB_AUTH = 'https://hnjcjleecmczclhfbccr.supabase.co';
const LAB_EDGE = 'https://vault-pharmalens-edge-lab.202509217108.workers.dev';
const exactOrigin = (value: string|undefined, expected: string) => value === expected || value === expected + '/';
export const edgeCanaryConfig = {
  enabled: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_LAB === '1'
    && exactOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL, LAB_AUTH)
    && exactOrigin(process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_AUTH_ORIGIN, LAB_AUTH)
    && exactOrigin(process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_ENDPOINT, LAB_EDGE),
  endpoint: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_ENDPOINT,
  scope: {
    authOrigin: process.env.NEXT_PUBLIC_SUPABASE_URL,
    expectedAuthOrigin: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_AUTH_ORIGIN,
    userId: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_USER_ID,
    personId: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_PERSON_ID,
  },
};

/** Explicit laboratory entry point. The outbox carries no document bytes or credentials. */
export async function enqueueEdgeAttachmentCanary(personId: string): Promise<string> {
  if (!edgeFixtureEnabled(edgeCanaryConfig)) throw Error('Piloto sintético Edge desligado.');
  const { data, error } = await supabase.auth.getSession();
  const owner = data.session?.user.id;
  if (error || !owner || !edgeFixtureScopeMatches(edgeCanaryConfig,owner,personId) || (await db.persons.get(personId))?.user_id !== owner)
    throw Error('Pessoa indisponível na conta de laboratório.');
  const id = crypto.randomUUID();
  await enfileirarOperacao('edge_attachment_lab', 'add', {id,user_id:owner,person_id:personId}, {dispatchSync:false});
  const staged=await db.syncQueue.where('chave').equals('edge_attachment_lab:'+id).first();
  if(!staged||staged.table!=='edge_attachment_lab'||staged.payload.id!==id||
    staged.payload.user_id!==owner||staged.payload.person_id!==personId)
    throw Error('Intenção sintética não persistida.');
  solicitarProcessamentoSync();
  return id;
}
