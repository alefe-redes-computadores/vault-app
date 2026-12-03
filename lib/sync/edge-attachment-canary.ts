import { db } from '@/lib/db';
import { supabase } from '@/lib/supabase/client';
import { enfileirarOperacao, solicitarProcessamentoSync } from './enfileirarOperacao';
import { edgeFixtureEnabled, edgeFixtureScopeMatches } from './edge-attachment-lab.mjs';

export const edgeCanaryConfig = {
  enabled: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_LAB === '1',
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
