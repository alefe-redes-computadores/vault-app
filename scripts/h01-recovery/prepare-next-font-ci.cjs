#!/usr/bin/env node
'use strict';
// CI-only compatibility for Next 14.2.5. Preserve downloaded font bytes,
// CSS, weights, subsets, metrics and preload flags. Only infer a missing
// URL extension from the actual font header. Never substitute fonts.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
function identifyFontExtension(url, bytes) {
  const ext=/\.(woff|woff2|eot|ttf|otf)$/.exec(url);
  if(ext)return ext[1];
  const u=new URL(url);
  if(u.protocol!=='https:' || u.hostname!=='fonts.gstatic.com' ||
      !Buffer.isBuffer(bytes) || bytes.length<12)
    throw new Error('H01: unexpected Google font resource; refusing fallback');
  const signature=bytes.subarray(0,4).toString('ascii');
  if(signature==='wOF2'||signature==='wOFF'){
    if(bytes.length<(signature==='wOF2'?48:44)||bytes.readUInt32BE(8)!==bytes.length)
      throw new Error('H01: malformed WOFF font resource');
    return signature==='wOF2'?'woff2':'woff';
  }
  if(signature==='OTTO')return 'otf';
  if(bytes.readUInt32BE(0)===0x00010000||signature==='true')return 'ttf';
  throw new Error('H01: unsupported Google font signature; refusing fallback');
}
const url='https://fonts.gstatic.com/l/font?id=fixture';
const w2=Buffer.alloc(48);w2.write('wOF2');w2.writeUInt32BE(48,8);
const w=Buffer.alloc(44);w.write('wOFF');w.writeUInt32BE(44,8);
const t=Buffer.alloc(12);t.writeUInt32BE(0x00010000);
const o=Buffer.alloc(12);o.write('OTTO');
assert.equal(identifyFontExtension(url,w2),'woff2');
assert.equal(identifyFontExtension(url,w),'woff');
assert.equal(identifyFontExtension(url,t),'ttf');
assert.equal(identifyFontExtension(url,o),'otf');
assert.equal(identifyFontExtension('https://fonts.gstatic.com/a.woff2',w2),'woff2');
assert.throws(()=>identifyFontExtension(url,Buffer.from('<html>bad response</html>')));
assert.throws(()=>identifyFontExtension('https://example.com/font',w2));
assert.throws(()=>identifyFontExtension(url,w2.subarray(0,20)));
const bad=Buffer.from(w2);bad.writeUInt32BE(999,8);
assert.throws(()=>identifyFontExtension(url,bad));
console.log('H01_NEXT_FONT_HEADER_SELFTEST=9/9');
if(process.argv.includes('--self-test'))process.exit(0);
if(process.env.CI!=='true'||process.env.GITHUB_ACTIONS!=='true')
  throw new Error('H01 font compatibility restricted to GitHub CI');
const root=path.resolve(process.argv[2]||process.cwd());
const version=JSON.parse(fs.readFileSync(path.join(root,'node_modules/next/package.json'),'utf8')).version;
assert.equal(version,'14.2.5','Review font compatibility on Next upgrade');
const file=path.join(root,'node_modules/next/dist/compiled/@next/font/dist/google/loader.js');
const src=fs.readFileSync(file,'utf8');
const marker='/* H01_CI_REAL_FONT_EXTENSION */';
const original='const ext = /\\.(woff|woff2|eot|ttf|otf)$/.exec(googleFontFileUrl)[1];';
const replacement=marker+'\nconst ext = ('+identifyFontExtension.toString()+')(googleFontFileUrl, fontFileBuffer);';
if(src.includes(marker)){
  assert.equal(src.split(replacement).length,2,'Unexpected existing patch');
  console.log('H01_NEXT_FONT_CI=ALREADY_PREPARED');
}else{
  assert.equal(src.split(original).length,2,'Unexpected upstream Next font loader; do not patch blindly');
  fs.writeFileSync(file,src.replace(original,()=>replacement));
  console.log('H01_NEXT_FONT_CI=PREPARED_REAL_BYTES_NO_FALLBACK');
}
