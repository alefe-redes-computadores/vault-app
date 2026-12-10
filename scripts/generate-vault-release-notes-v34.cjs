#!/usr/bin/env node
'use strict';
/** Human-readable release body from complete Git range; no clinical data or network. */
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const SHA=/^[0-9a-f]{40}$/i;
const TYPES={feat:'Novidades',fix:'Correções',perf:'Melhorias',refactor:'Melhorias',docs:'Documentação',test:'Qualidade',chore:'Manutenção'};
const PREFIX={feat:'Novidade: ',fix:'Correção: ',perf:'Desempenho: ',refactor:'Aprimoramento: ',docs:'Documentação: ',test:'Qualidade: ',chore:''};
function classify(subject){
 const raw=String(subject||'').replace(/[\r\n\x00-\x1f]/g,' ').trim().slice(0,300);
 const m=/^(feat|fix|perf|refactor|docs|test|chore)(?:\([^)]{1,60}\))?:\s*(.+)$/i.exec(raw);
 const type=m?.[1]?.toLowerCase()||'other';
 const detail=(m?.[2]||raw).replace(/^VAULT[- ]?/i,'').trim();
 if(!detail)return null;
 return {category:TYPES[type]||'Outras mudanças',text:detail,type};
}
function cleanSubject(subject){const v=classify(subject);return v?(PREFIX[v.type]||'')+v.text:null;}
function summarize(subjects){const seen=new Set(),out=[];for(const s of subjects){const v=cleanSubject(s);if(v&&!seen.has(v.toLowerCase())){seen.add(v.toLowerCase());out.push(v)}}return out;}
function listSubjects(current,previous){
 if(!SHA.test(current||''))throw Error('VAULT_UPDATE360: SHA atual inválido');
 let range=current;
 if(SHA.test(previous||'')){
  execFileSync('git',['cat-file','-e',`${previous}^{commit}`],{stdio:'pipe'});
  execFileSync('git',['merge-base','--is-ancestor',previous,current],{stdio:'pipe'});
  if(previous===current)return [];
  range=`${previous}..${current}`;
 }
 // Deliberately no --max-count: never silently lose a macro from history.
 const out=execFileSync('git',['log','--first-parent','--format=%s',range],{encoding:'utf8',maxBuffer:12*1024*1024});
 return out.split(/\r?\n/).filter(Boolean);
}
function collect(current,previous){return summarize(listSubjects(current,previous));}
function formatReleaseNotes(subjects){
 const found=new Set();const groups=new Map();
 for(const raw of subjects){const v=classify(raw);if(!v)continue;
  const key=(v.category+'|'+v.text).toLowerCase();if(found.has(key))continue;found.add(key);
  if(!groups.has(v.category))groups.set(v.category,[]);groups.get(v.category).push(v.text);
 }
 if(!groups.size)return '- Resumo não informado; consulte o histórico integral deste commit.';
 const order=['Novidades','Melhorias','Correções','Segurança','Outras mudanças','Manutenção','Qualidade','Documentação'];
 return order.filter(k=>groups.has(k)).map(k=>`### ${k}\n${groups.get(k).map(t=>'- '+t).join('\n')}`).join('\n\n');
}
/** Prefer reviewed human notes prepared before build; technical commits remain complete below. */
function curatedVersionNotes(root='.'){
 try{
  const version=JSON.parse(fs.readFileSync(root+'/package.json','utf8')).version;
  const changelog=fs.readFileSync(root+'/CHANGELOG.md','utf8');
  const all=changelog.split(/\r?\n/);
  const index=all.findIndex(line=>line===`## [${version}]`||line.startsWith(`## [${version}] `)||line.startsWith(`## [${version}] —`));
  if(index<0)return null;
  const next=all.findIndex((line,i)=>i>index&&/^## /.test(line));
  const lines=all.slice(index+1,next<0?undefined:next);
  const headers=new Set(['Novidades','Melhorias','Correções','Segurança']);
  const groups=[];let active=null;
  for(const line of lines){
   const h=/^### (.+)$/.exec(line);
   if(h){active=headers.has(h[1].trim())?h[1].trim():null;
    if(active)groups.push({name:active,items:[]});continue}
   if(active&&/^[-] /u.test(line)){
    const value=line.slice(2).trim();if(value.length>6&&value.length<=300)groups[groups.length-1].items.push(value);
   }
  }
  const nonempty=groups.filter(g=>g.items.length);
  return nonempty.length?nonempty.map(g=>`### ${g.name}\n${g.items.map(v=>'- '+v).join('\n')}`).join('\n\n'):null;
 }catch{return null}
}
// New reviewed copy is read from the exact delivery tree, not a dirty checkout.
// Reusing the same unchanged manifest on a later build would create stale news.
const EVOLUTION_PATH='docs/release-evolution-reviewed.json';
function gitFile(sha,file){
 if(!SHA.test(sha||''))return null;
 try{return execFileSync('git',['show',sha+':'+file],{encoding:'utf8',maxBuffer:64*1024,stdio:['ignore','pipe','ignore']});}catch{return null;}
}
function reviewedEvolution(current,previous){
 const source=gitFile(current,EVOLUTION_PATH);
 if(!source||source===gitFile(previous,EVOLUTION_PATH))return null;
 const row=JSON.parse(source);
 const version=JSON.parse(gitFile(current,'package.json')).version;
 if(row.schema!==1||row.version!==version||!Array.isArray(row.benefits)||row.benefits.length===0||row.benefits.length>24)throw Error('invalid reviewed evolution manifest');
 const ids=new Set(),cats=new Set(['Desempenho','Experiência','Inteligência','Integridade']);
 for(const b of row.benefits){
  if(!b||typeof b!=='object'||Object.keys(b).sort().join(',')!=='category,description,id,title'||typeof b.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(b.id)||ids.has(b.id)||!cats.has(b.category)||typeof b.title!=='string'||b.title.length<4||b.title.length>96||typeof b.description!=='string'||b.description.length<8||b.description.length>300||/[\x00-\x1f\x7f<>]/.test(b.title+b.description)||b.title.trim()!==b.title||b.description.trim()!==b.description)throw Error('invalid reviewed evolution benefit');
  ids.add(b.id);
 }
 return {schema:1,commit:current,version,benefits:row.benefits};
}
function formatReviewedEvolution(e){
 const cats=['Desempenho','Experiência','Inteligência','Integridade'];
 return cats.map(c=>({c,rows:e.benefits.filter(b=>b.category===c)})).filter(g=>g.rows.length).map(g=>'### '+g.c+'\n'+g.rows.map(b=>'- '+b.title+' — '+b.description).join('\n')).join('\n\n');
}
function semanticNotesForDelivery(current,previous){
 const a=gitFile(current,'package.json'),b=gitFile(previous,'package.json');
 if(!a||!b||JSON.parse(a).version===JSON.parse(b).version)return null;
 // Existing reviewed semantic-version notes are allowed on the first delivery
 // of a new semantic version, not on every later build of that version.
 return curatedVersionNotes();
}
if(require.main===module){try{
 const technical=listSubjects(process.argv[2],process.argv[3]);
 const evolution=reviewedEvolution(process.argv[2],process.argv[3]);
 console.log(evolution?formatReviewedEvolution(evolution):semanticNotesForDelivery(process.argv[2],process.argv[3])||'- Resumo público ainda não revisado nesta entrega; veja os detalhes técnicos abaixo.');
 if(evolution)console.log('\n## Metadados de evoluções\nVAULT_EVOLUTION_V1='+JSON.stringify(evolution));
 console.log('\n## Detalhes técnicos verificáveis\n');
 console.log(formatReleaseNotes(technical));
}catch(e){console.error('VAULT_RELEASE_NOTES_STOP: '+String(e.message||e));process.exitCode=1}}
module.exports={classify,cleanSubject,summarize,collect,formatReleaseNotes,listSubjects,curatedVersionNotes,reviewedEvolution,formatReviewedEvolution,semanticNotesForDelivery};
