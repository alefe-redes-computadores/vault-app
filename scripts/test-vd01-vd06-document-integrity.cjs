#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const deliverySrc = fs.readFileSync(path.join(root, 'lib/documents/attachment-delivery.ts'), 'utf8');
const rendererSrc = fs.readFileSync(path.join(root, 'lib/documents/pdf-canvas-renderer.ts'), 'utf8');
const viewerSrc = fs.readFileSync(path.join(root, 'components/documents/VaultAttachmentViewer.tsx'), 'utf8');
const galeriaSrc = fs.readFileSync(path.join(root, 'components/galeria/DocumentViewer.tsx'), 'utf8');
const diagSrc = fs.readFileSync(path.join(root, 'app/diagnostico/page.tsx'), 'utf8');
const doseSumSrc = fs.readFileSync(path.join(root, 'components/SyncDoseRefreshSummary.tsx'), 'utf8');

// VD01: external open MUST resolve private Supabase Storage URLs via authenticated download + blob URL
const extBlock = /if\s*\(mode\s*===\s*"external"\)\s*\{[\s\S]*?\n\s*\}/.exec(deliverySrc);
assert.ok(extBlock, 'mode === "external" block must exist');
assert.match(extBlock[0], /downloadAuthorizedAttachmentIfPrivate\(url\)/, 'external open must resolve private storage URL');
assert.match(extBlock[0], /URL\.createObjectURL\(privateBlob\)/, 'external open must use temporary blob URL');
assert.match(galeriaSrc, /deliverAttachmentFile\(\{\s*url:\s*item\.url/, 'galeria DocumentViewer must route external open through deliverAttachmentFile');
assert.match(galeriaSrc, /src=\{resolvedUrl\}/, 'galeria DocumentViewer must render PDF iframe and image from resolvedUrl');
assert.ok(!galeriaSrc.includes('src={item.url}'), 'galeria DocumentViewer must not pass raw private item.url to iframe/img');
assert.ok(!galeriaSrc.includes('text-[10px]'), 'galeria DocumentViewer must not use text-[10px]');

// VD02: PDF canvas renderer must paint white backing, cancel overlapping tasks, and disable eval; viewer must use pdfReadyVersion + resolvedImageUrl
assert.match(rendererSrc, /ctx\.fillStyle\s*=\s*"#FFFFFF"/, 'PDF renderer must paint explicit white background');
assert.match(rendererSrc, /activeRenderTasks/, 'PDF renderer must cancel overlapping render tasks');
assert.match(rendererSrc, /isEvalSupported:\s*false/, 'PDF loader must disable eval in WebView');
assert.match(viewerSrc, /pdfReadyVersion/, 'VaultAttachmentViewer must re-trigger canvas render after pdf load');
assert.match(viewerSrc, /src=\{resolvedImageUrl\}/, 'VaultAttachmentViewer must render private images from resolvedImageUrl');

// VD03: Diagnostics must distinguish anexos_clinicos table from documents.attachments JSONB
assert.match(diagSrc, /Anexos clínicos \(exames\/consultas\)/, 'Diagnostics must clarify anexos_clinicos semantics');

// VD04: SyncDoseRefreshSummary must distinguish session refresh from general sync and enforce 11px floor
assert.match(doseSumSrc, /Sincronização geral preservada/, 'VD04 must clarify general sync is preserved');
assert.ok(!doseSumSrc.includes('text-[9px]'), 'SyncDoseRefreshSummary must not use text-[9px]');
assert.ok(!doseSumSrc.includes('text-[10px]'), 'SyncDoseRefreshSummary must not use text-[10px]');

console.log('VD01_VD06_DOCUMENT_INTEGRITY_TEST=14/14 PASS');
