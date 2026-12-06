# CN02 — continuity and inbox
Base Brain 3f9da5d2c3698570dacdc810059a505e6ddf92d6, V63/V70 593/593 approved, physical Android pending. Isolated from P0 and productive main. New communication ledger only, no competing clinical authority or scheduler. Existing settings CAS/outbox/pull with independent monotonic merge and receipt validation. Additive SQL prepared, not applied. No historical backfill. Next: source producers, native receipts, scoped navigation, shared header and central, preferences consolidation, tests and visual evidence.

- CN02-A/B: shared scoped Dexie projection, header BottomSheet, unread count, full Inbox route, chronological grouping, search, filters, mark-read/dismiss, exact typed destinations. Native schedule decoration and actual receive/tap callbacks are separate facts. Upcoming alarms excluded; no fabricated history.
- CN02-C/D: dedicated preferences view on canonical reminders route (legacy query intents retained); existing categories, hours, device permissions and custom reminders reused; More consolidates navigation. Native background receipt not guaranteed; only recorded facts are labeled confirmed. UI/transport/SQL certification pending.

## Reconciliação seletiva com P0
- Base produtiva observada: c3ce0b9f849d205d50a965d87d883b35fe8ee557.
- Brain/CN02: 773af4f2cb6d6c6333c54c865981f4b2fa14dbbb.
- P0 isolada observada: f1df23c826fc59b9883c36da8b3b2d4cb5bec36e.
- Três arquivos comuns receberam os hunks P0 com contexto exato: app/mais/page.tsx, components/Providers.tsx e scripts/test-v63-release-gate.mjs; demais arquivos P0 copiados por SHA de blob. Nenhuma alteração nas branches de origem ou main. Candidata integrada ainda depende dos gates do próprio SHA, confirmação da autoridade produtiva e homologação Android.
