import { createHash, verify, createPublicKey } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const digest = /^[0-9a-f]{64}$/;

export function verifyRestoreManifest(bytes, signature, publicKey, trustedHead) {
  const key = createPublicKey(publicKey);
  if (bytes.length > 8 * 1024 * 1024 || key.asymmetricKeyType !== 'ed25519'
      || !digest.test(trustedHead.sha256)
      || createHash('sha256').update(bytes).digest('hex') !== trustedHead.sha256
      || !verify(null, bytes, key, signature)) throw Error('manifesto sem assinatura ou head vigente');
  const manifest = JSON.parse(bytes);
  if (manifest.version !== 1 || !uuid.test(manifest.dataset) || manifest.dataset !== trustedHead.dataset
      || !Number.isSafeInteger(manifest.generation) || manifest.generation < 1
      || manifest.generation !== trustedHead.generation
      || !Array.isArray(manifest.deletions) || !Array.isArray(manifest.revokedSessions)
      || !manifest.deletions.every(row => row && uuid.test(row.owner) && uuid.test(row.id))
      || !manifest.revokedSessions.every(id => uuid.test(id))) throw Error('manifesto incompatível');
  return { ...manifest, sha256: trustedHead.sha256 };
}

const transaction = sql => `BEGIN;
DO $guard$ BEGIN
  IF current_database() <> 'vault_edge_synthetic_lab'
     OR current_setting('vault.edge_synthetic_lab',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'restore requires the isolated synthetic database';
  END IF;
END $guard$;
SELECT 1 FROM vault_edge_lab.settings WHERE singleton FOR UPDATE;
${sql}
COMMIT;`;

const close = `UPDATE vault_edge_lab.settings SET quarantined=true, read_enabled=false,
write_enabled=false, restore_head=NULL WHERE singleton;`;

export function restoreSql(operation, manifest) {
  if (operation === 'close') return transaction(close);
  // Only validated UUIDs, a decimal integer and a hex digest may reach SQL.
  const { dataset, generation, sha256, deletions, revokedSessions } = manifest;
  if (!uuid.test(dataset) || !Number.isSafeInteger(generation) || generation < 1 || !digest.test(sha256)
      || !deletions.every(row => uuid.test(row.owner) && uuid.test(row.id))
      || !revokedSessions.every(id => uuid.test(id))) throw Error('dados de restauração inválidos');
  const head = `restore_dataset='${dataset}' AND restore_generation=${generation} AND restore_head='${sha256}'`;
  if (operation === 'apply') {
    const insertDeletions = deletions.length ? `INSERT INTO vault_edge_lab.deletion_fence(owner,id)
      VALUES ${deletions.map(({owner,id}) => `('${owner}','${id}')`).join(',')} ON CONFLICT DO NOTHING;` : '';
    const insertSessions = revokedSessions.length ? `INSERT INTO vault_edge_lab.revoked_sessions(id)
      VALUES ${revokedSessions.map(id => `('${id}')`).join(',')} ON CONFLICT DO NOTHING;` : '';
    return transaction(`DO $apply$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM vault_edge_lab.settings WHERE singleton AND quarantined
        AND (restore_dataset IS NULL OR restore_dataset='${dataset}')
        AND restore_generation <= ${generation}
        AND (restore_generation < ${generation} OR restore_digest='${sha256}')) THEN
        RAISE EXCEPTION 'quarantine, dataset or generation mismatch';
      END IF;
    END $apply$;
    ${insertDeletions}
    ${insertSessions}
    UPDATE vault_edge_lab.attachments a SET state='deleted',cleanup_checked_at=NULL,
      cleanup_lease=NULL,cleanup_lease_until=NULL
      FROM vault_edge_lab.deletion_fence f
      WHERE (a.owner,a.id)=(f.owner,f.id);
    UPDATE vault_edge_lab.settings SET restore_dataset='${dataset}',restore_generation=${generation},
      restore_head='${sha256}',restore_digest='${sha256}' WHERE singleton;`);
  }
  if (operation !== 'release') throw Error('operação inválida');
  return transaction(`DO $release$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM vault_edge_lab.settings WHERE singleton AND quarantined AND ${head})
       OR EXISTS (SELECT 1 FROM vault_edge_lab.attachments a
         JOIN vault_edge_lab.deletion_fence f USING(owner,id)
         WHERE a.state<>'deleted' OR a.cleanup_checked_at IS NULL
            OR a.cleanup_checked_at <= a.expires_at) THEN
      RAISE EXCEPTION 'current head or verified cleanup missing';
    END IF;
  END $release$;
  UPDATE vault_edge_lab.settings SET quarantined=false WHERE singleton;`);
}

async function main() {
  const [operation, manifestPath, signaturePath, keyPath, headPath] = process.argv.slice(2);
  const manifest = operation === 'close' ? undefined : verifyRestoreManifest(
    await readFile(manifestPath), await readFile(signaturePath),
    await readFile(keyPath), JSON.parse(await readFile(headPath)));
  const result = spawnSync('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-q'], {
    input: restoreSql(operation, manifest), stdio: ['pipe','inherit','inherit'],
  });
  if (result.error || result.status !== 0) throw Error('transação de restauração rejeitada');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
