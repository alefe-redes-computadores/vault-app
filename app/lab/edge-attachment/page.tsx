'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useActivePersonId } from '@/hooks/useActivePersonId';
import { db } from '@/lib/db';
import { edgeCanaryConfig, enqueueEdgeAttachmentCanary } from '@/lib/sync/edge-attachment-canary';
import { edgeFixtureEnabled } from '@/lib/sync/edge-attachment-lab.mjs';

export default function EdgeAttachmentLabPage() {
  return edgeFixtureEnabled(edgeCanaryConfig) ? <Canary /> : null;
}

function Canary() {
  const { activePersonId } = useActivePersonId();
  const [busy, setBusy] = useState(false);
  const [intent, setIntent] = useState('');
  const [error, setError] = useState('');
  const pending = useLiveQuery<number | undefined>(
    () => intent ? db.syncQueue.where('chave').equals('edge_attachment_lab:' + intent).count() : undefined,
    [intent],
  );

  async function enqueue() {
    if (!activePersonId || busy) return;
    setBusy(true);
    setError('');
    try {
      setIntent(await enqueueEdgeAttachmentCanary(activePersonId));
    } catch {
      setError('Não foi possível enfileirar o anexo sintético.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 px-5 py-8">
      <h1 className="text-xl font-semibold">Canário de anexo Edge</h1>
      <button type="button" onClick={enqueue} disabled={!activePersonId || busy || Boolean(pending)}
        className="min-h-11 rounded-lg border px-4 disabled:opacity-50">
        Enfileirar PNG sintético
      </button>
      <p role="status">{error || (pending === undefined ? '' : pending
        ? 'Envio pendente na fila de sincronização.'
        : 'Intenção saiu da fila de sincronização.')}</p>
    </main>
  );
}
