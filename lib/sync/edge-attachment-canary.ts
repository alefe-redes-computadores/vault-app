import { db } from '@/lib/db';
import { supabase } from '@/lib/supabase/client';
import { enfileirarOperacao } from './enfileirarOperacao';
import { edgeFixtureEnabled } from './edge-attachment-lab.mjs';

export const edgeCanaryConfig = {
  enabled: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_LAB === '1',
  endpoint: process.env.NEXT_PUBLIC_VAULT_EDGE_SYNTHETIC_ENDPOINT,
};

/** Explicit laboratory entry point. The outbox carries no document bytes or credentials. */
export async function enqueueEdgeAttachmentCanary(personId: string): Promise<string> {
  if (!edgeFixtureEnabled(edgeCanaryConfig)) throw Error('Piloto sintético Edge desligado.');
  const { data, error } = await supabase.auth.getSession();
  const owner = data.session?.user.id;
  if (error || !owner || (await db.persons.get(personId))?.user_id !== owner)
    throw Error('Pessoa indisponível na conta de laboratório.');
  const id = crypto.randomUUID();
  await enfileirarOperacao('edge_attachment_lab', 'add', {id,user_id:owner,person_id:personId});
  return id;
}
