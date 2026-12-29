'use strict';

/**
 * T18 / VD02: Generates a valid synthetic A4 PDF (595x842 pt) whose proof marker
 * ("HOMOLOG-VLT-ANEXO-02") sits well inside 72pt (1-inch) safe margins on every side
 * so zoom verification at 75%, 100%, 125%, and 150% never clips the marker.
 */
const fs = require('node:fs');
const path = require('node:path');

function buildValidA4ProofPdf({ marker = 'HOMOLOG-VLT-ANEXO-02', subtitle = 'Documento sintetico de homologacao HML (A4 / margem 72pt)' } = {}) {
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  // A4: 595 x 842 pt; safe origin x=72, y=720 (well inside 72pt margins)
  const streamLines = [
    'q',
    '0.04 0.45 0.39 RG 1.5 w',
    '48 48 499 746 re S',
    'Q',
    'BT',
    '/F1 18 Tf',
    '72 720 Td',
    `(${marker}) Tj`,
    '0 -28 Td',
    '/F1 12 Tf',
    `(${subtitle}) Tj`,
    '0 -24 Td',
    '(Escalas de certificacao: 75%, 100%, 125%, 150% - margem segura >= 48pt) Tj',
    'ET',
  ];
  const stream = streamLines.join('\n') + '\n';

  addObj('<< /Type /Catalog /Pages 2 0 R >>');
  addObj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  addObj('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>');
  addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  addObj(`<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}endstream`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

if (require.main === module) {
  const outDir = path.join(__dirname, 'fixtures');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'homolog-vlt-anexo-02.pdf');
  const buf = buildValidA4ProofPdf();
  fs.writeFileSync(outPath, buf);
  console.log(`GENERATED_VALID_PROOF_PDF=${outPath} bytes=${buf.length}`);
}

module.exports = { buildValidA4ProofPdf };
