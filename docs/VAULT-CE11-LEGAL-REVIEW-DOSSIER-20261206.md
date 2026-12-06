# CE11 — dossier for legal/controller review (NOT PUBLICATION)
Source: B2391 c3ce0b9f849d205d50a965d87d883b35fe8ee557; prior CE08–CE12 inventory preserved; no personal rows read. This is not a final policy or terms. The following are proposed sections and verified factual inputs, not accepted legal bases.
 
| Section | Technical finding / authority | Required controller or legal determination |
|---|---|---|
| Identity and contact | Brand Vault; support forwarding suporte@useonevault.com.br. | Actual controller name, address/identification as applicable, rights channel and DPO/contact requirements. No fabricated CNPJ. |
| Scope | User records and related-person profiles, health, appointments, treatments, medication/doses, documents, personal organization, credentials/cards, Vital and Brain observations. | Confirm eligible ages, representation for third-party profiles, legal basis and purpose per category; particular attention to sensitive data. |
| Account and access | Supabase Auth email/password, Google OAuth, PKCE; explicit sessions. | Account terms, authorized use, data fields and lawful basis for security/verification. |
| Device and sync | IndexedDB Dexie, offline queue, authenticated sync; origin-separated web data. | Distinguish local-only and synchronized records, backup and device loss. |
| Private text | M114A/C explicit optional AES-GCM/PBKDF2 protection of local diary and personal plan, scoped to account/person/module. No automatic recovery of forgotten passphrase; not all app data. | Explain opt-in and limits, without a promise of universal encryption. |
| Documents | New M3 clinical-private; historical A11 public attachments and legacy URLs remain. | Guardian classification and honest disclosure, never claim all attachments private. No ACL change in CE11. |
| Credentials | lib/crypto.ts legacy client key/shared fallback; not zero-knowledge. | Do not overstate security; classify with Guardian if needed. |
| Export | lib/export.ts exportAllData reads a scoped local IndexedDB snapshot, including listed health, credentials/cards, Vital, settings and eligible outbox rows; components/ExportButton.tsx warns that JSON download is not encrypted and download completion is not verified. | Export is a real feature, but not proof of exhaustive remote portability or inclusion of binary files, all new tables and all local envelopes. Explain safe storage. |
| Private export | lib/private-recovery-m115.ts encrypted envelope export/import; lib/vital/backup.ts separately encrypted Vital backup. | Distinguish from general JSON. |
| Deletion | Profile directs local clearing to Mais > Zona sensível; M3 unlink may be logical. Local clearing, logout, entity removal and account erasure are different operations. | Actual account deletion workflow, remote objects/backups, retention and exceptions. Do not promise all-copy erasure. |
| Providers | Supabase prod us-west-2; Vercel web; Resend SMTP; Cloudflare routing; Google login. Sentry source config exists, activation not established. | Contracts, roles, actual locations, subprocessors, retention and transfer mechanism. |
| Communications | Auth email transactional; no new marketing flows. Android notification semantics under successor authority. | Final wording after Brain baseline reconciliation; no clinical email, no unapproved consent change. |
| Security and incidents | RLS enabled 99/99 public tables per previous read-only catalog; A11 and Sentry remain under Guardian classification. | Actual safeguards, incident process, no absolute guarantee. |
| Rights | Export and support contact located. | Access/correction/deletion/portability/objection and other applicable LGPD rights; verify identity safely and define actual workflow. |
| Legal versioning | No approved final legal pages yet. | Effective date, version, material changes, notice/consent where applicable. |
 
Terms review structure: identity/scope, eligibility and authority to record third-party information, account security, user-controlled records, lawful use, product clinical limits (organization and contextual support, not diagnosis or treatment authority), continuity/offline/sync limits, notifications and transactional communications, intellectual property, applicable service restrictions, suspension/termination, rights/contact, versions. Liability and dispute clauses need legal review; do not invent service fees, guarantees, venue or accepted terms.
 
LGPD: health data is sensitive (art. 5 II); purpose/necessity/transparency/security (art. 6); legal bases arts. 7 and 11; notice art. 9; rights art. 18; security art. 46; international transfers arts. 33–36. ANPD Resolution 19/2024 regulates international transfers and standard contractual clauses. US production region is a technical fact, not proof of a lawful transfer mechanism. Legal review must verify actual arrangements.
Sources: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm ; https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024 .
 
HOLD publication until factual gaps, controller and legal approval are recorded. CV03 B01–B05 visual approval independent. Do not put this internal dossier in a public static output.
