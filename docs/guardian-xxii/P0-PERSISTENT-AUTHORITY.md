# P0 persistent authority recovery — XXII-R2
Baseline 32066d9860f238a79948530acd6c17127e567c41, B2419. Fase H HOLD. Master 7716342922.

Found the circular gate in active queue selection, device preparation, dispatch and recovery. An actual bypass exists in healthSupply.linkWithdrawal: legacy ordinary outbox entry without clinical authority. Reused residual transaction with exact local preimage and cycle/item readback. Other old multi-domain delete/cascade routes need dedicated investigation; no attribution to physical incident.

New receipt-only path reads existing R7 active ledger through a pinned authenticated token and fresh enrollment before/after, accepts exact immutable request and canonical ACK, then existing scoped local transaction finalizer. An atomic queue row with absent top-level epoch can be finalized only by exact current active receipt; no epoch assigned, no write RPC. Explicit different/invalid epoch, malformed envelope, ordinary legacy item, absent or unproven receipt remain intact. No claim that physical item is this class. Account-wide new writer guard remains unchanged until dependency isolation can be proven. Existing protected queue entries with exhausted retry may be examined without resetting retry. Bounded 8 per pass. Local diagnostic exposes fixed categories, no IDs/clinical data. No migration or production data.

HOLD merge until persistent fixed-enrollment regression and exact candidate gates, independent review; physical validation required.

### Evidência intermediária — 14/12/2026

Run 49413931866, job 152096347534, SHA 7dc953a9cce1cc11c8229cd06fd74fb1b39583aa: SUCCESS. Marcadores P0_PERSISTENT_SAME_ENROLLMENT_PG17_DEXIE_RECOVERY_PASS, P0_NEGATIVE_PRESERVATION_PASS e MACRO02_ACTIVE_COMPOUND_PG17_GATE_PASS. A nova regressão de produtor usa a mesma autoridade e o repositório healthSupply reais no banco Dexie isolado; não substitui a homologação física. A evidência não determina se o item físico é atomic sem epoch, legacy ou outra classe. Intenções ordinárias sem recibo/preimage verificável continuam preservadas; nenhum rebind, reenvio presumido ou liberação indiscriminada. As rotas de exclusão em cascata que alteram registros clínicos merecem auditoria específica antes de ampliar escopo, pois sua transação também modifica tabelas não protegidas. Não alterar o gate global para tratar incerteza como permissão.
