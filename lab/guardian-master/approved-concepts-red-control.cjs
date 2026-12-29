#!/usr/bin/env node
'use strict';
// Frozen baseline RED CONTROL. Not a replacement for real React/Chromium or a release gate.
// Execute only on the exact audited baseline (blob checks prevent claiming this proof on other code).
const fs = require('node:fs');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const files = {
  home: ['components/home/HomeDailyHero.tsx','251e25770115a3428e1d5f176567a2883db32200'],
  review: ['components/hoje/PendingReviewPathsR3.tsx','cbfde84ce15465e74343712369762419da94e6a8'],
  date: ['components/saude/HealthDateTimePicker.tsx','c727220b88f1cc8ee858f7d37c952b399648093e']
};
function exact([p,sha]) {
  const bytes=fs.readFileSync(p);
  const got=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(got,sha,'Not the exact baseline: '+p);
  return bytes.toString('utf8');
}
const h=exact(files.home),d=exact(files.review),t=exact(files.date);
const cta=h.match(/\{(ctaLabel \|\| "Revisar doses")\}/)?.[1];
const disabled=d.match(/<button type="button" disabled=\{(locked\|\|!complete\|\|expanded!==null)\}/)?.[1];
const date=t.match(/onChange=\{(next => onChange\(next \? `\$\{next\}T\$\{time \|\| "00:00"\}` : ""\))\}/)?.[1];
assert(cta&&disabled&&date,'Exact audit expressions unavailable');
const label=Function('ctaLabel','return '+cta);
const blocked=Function('locked','complete','expanded','return '+disabled);
const emissions=[];
Function('time','onChange','return '+date)('',v=>emissions.push(v))('2026-12-16');
assert.equal(label('Revisar pendências'),'Revisar pendências');
assert.equal(blocked(false,true,null),false);
assert.equal(blocked(true,true,null),true);
const defects=[
  ['DS01_RED',label(undefined)==='Revisar doses'],
  ['DS04_RED',blocked(false,false,null)===true],
  ['DC19_RED',emissions[0]==='2026-12-16T00:00']
];
for(const [id,reproduced] of defects) {
  assert(reproduced,id+' expected baseline defect was not reproduced');
  console.error(id+' reproduced');
}
console.error('BASELINE DEFECTS REPRODUCED; candidate not certified. Real browser contracts still mandatory.');
process.exitCode=1;
