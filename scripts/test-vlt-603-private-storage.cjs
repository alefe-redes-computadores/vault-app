#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const storageSrc = fs.readFileSync(path.join(root, 'lib/supabase/storage.ts'), 'utf8');
const deliverySrc = fs.readFileSync(path.join(root, 'lib/documents/attachment-delivery.ts'), 'utf8');
const viewerSrc = fs.readFileSync(path.join(root, 'components/documents/VaultAttachmentViewer.tsx'), 'utf8');
const progressSrc = fs.readFileSync(path.join(root, 'components/ui/BatchProgressSheet.tsx'), 'utf8');
const alertSrc = fs.readFileSync(path.join(root, 'components/GlobalSyncIssueAlert.tsx'), 'utf8');

// 1. VLT-603: private Storage download helper + adoption in BOTH Viewer and Exportar/Baixar
assert.match(storageSrc, /export async function downloadAuthorizedAttachmentIfPrivate/);
assert.match(storageSrc, /vault-attachments\|avatars/);
assert.match(storageSrc, /objectPath\.startsWith\(`\$\{uid\}\/`\)/);
assert.match(storageSrc, /supabase\.storage\.from\(bucket\)\.download\(objectPath\)/);
assert.match(deliverySrc, /downloadAuthorizedAttachmentIfPrivate\(url\)/);
assert.match(viewerSrc, /downloadAuthorizedAttachmentIfPrivate\(current\.url\)/);

// 2. GV03-05 / GOLD-V03: unified h-2 progress bar geometry across checking & writing
assert.ok(!progressSrc.includes('className="h-1.5 overflow-hidden rounded-full bg-void/40"'), 'writing progress bar must match h-2 checking bar');
const h2Tracks = progressSrc.match(/className="h-2 overflow-hidden rounded-full bg-void\/40"/g) || [];
assert.equal(h2Tracks.length, 2, 'both checking and writing tracks must use identical h-2 geometry');

// 3. VLT-604 / AT14: GlobalSyncIssueAlert docked at bottom safe-area, never top overlay, >= 11px
assert.ok(!alertSrc.includes('top: "calc(max(env(safe-area-inset-top'), 'GlobalSyncIssueAlert must not overlap top headers/tabs');
assert.match(alertSrc, /bottom:\s*"calc\(max\(env\(safe-area-inset-bottom/);
assert.ok(!alertSrc.includes('text-[10px]'), 'GlobalSyncIssueAlert must respect AGENTS.md 11px floor');

console.log('VLT_603_GV03_VLT604_CONTRACT_TEST=6/6 PASS');
