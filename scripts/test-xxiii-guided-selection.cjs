'use strict';
// Run the actual draft callbacks and render the real time controls offline.
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8');
const modal=read('components/PendingDosesModal.tsx');
const cut=(a,b)=>{const i=modal.indexOf(a),j=modal.indexOf(b,i);assert(i>=0&&j>i);return modal.slice(i,j)};
const compile=source=>ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const setup=cut('  const chooseOccurrence=', '  const beginStockCount=');
const handler=cut('                      chooseGroup(\'taken\');','                    }}>Tomei todas');
const source=`
let batchSelected=[],batchIgnored=[],batchTimes={};
const bulkTargets=[{review:{key:'a'}},{review:{key:'b'}},{review:{key:'c',blocked:true}}];
const homeReviewKey=r=>r.key;
const setBatchSelected=v=>batchSelected=typeof v==='function'?v(batchSelected):v;
const setBatchIgnored=v=>batchIgnored=typeof v==='function'?v(batchIgnored):v;
const setBatchTimes=v=>batchTimes=typeof v==='function'?v(batchTimes):v;
${setup}
const state=()=>{${cut('              const availableKeys=', '              const missingTime=bulkTargets')}
return {batchSelected,batchIgnored,batchTimes,allTaken,allIgnored,allScheduled,scheduledCount,availableKeys}};
return {state,chooseOccurrence,chooseGroup,shortcut(){const {availableKeys}=state();${handler}}};
`;
const h=Function(compile(source))();
assert.equal(h.state().batchSelected.length,0);assert.equal(h.state().allScheduled,false);
h.shortcut();assert.deepEqual(h.state().batchSelected,['a','b']);assert(h.state().allTaken&&h.state().allScheduled);
assert.equal(h.state().scheduledCount,2);assert.equal(h.state().batchTimes.c,undefined);
h.chooseOccurrence('b','ignored');assert(!h.state().allTaken);assert.equal(h.state().batchTimes.b,undefined);
assert.equal(h.state().scheduledCount,1);assert.deepEqual(h.state().batchIgnored,['b']);
h.chooseGroup('ignored');assert(h.state().allIgnored);assert.deepEqual(h.state().batchTimes,{});
h.chooseGroup('taken');assert.equal(h.state().allScheduled,false);
const exportsUI={};
Function('exports','require',compile(read('components/hoje/PendingReviewPathsR3.tsx')))(exportsUI,n=>n.startsWith('@/')?{}:require(n));
const {renderToStaticMarkup}=require('react-dom/server'),React=require('react');
for(const day of ['2026-12-14','2026-12-15']){
 const html=renderToStaticMarkup(React.createElement(exportsUI.ReviewTimeFieldsR3,{row:{day,hour:'12:00',label:'Sintético'},today:'2026-12-15',choice:{kind:'scheduled'},onChoice:()=>assert.fail()}));
 assert.equal((html.match(/aria-pressed="true"/g)||[]).length,1);
 assert.match(html,/bg-ice/);assert.match(html,/lucide-circle-check/);
 assert.equal(html.includes('Horário atual'),day==='2026-12-15');
}
console.log('XXIII guided draft: no default, blocked excluded, mixed overrides, time reset, React selection and past-day restrictions PASS');
// Render the collective stage with the editing step already active.
// Only the two draft state hooks and unused external pickers are isolated.
const path=require('node:path'),cache=new Map();
function load(file){
 file=path.resolve(file);if(cache.has(file))return cache.get(file);
 const out={};cache.set(file,out);
 Function('exports','require',compile(read(file)))(out,n=>{
  if(n==='react')return {...React,useState:v=>[v,()=>{}],useEffect:()=>{}};
  if(n==='@/components/ui/Button')return load('components/ui/Button.tsx');
  if(n==='@/lib/haptics')return {useHapticFeedback:()=>({trigger:()=>{}})};
  if(n.startsWith('@/components'))return {};
  if(n.startsWith('@/'))return load(n.slice(2)+'.ts');
  if(n.startsWith('.'))return load(path.resolve(path.dirname(file),n)+'.ts');
  return require(n);
 });
 return out;
}
const {PendingReviewPathsR3}=load('components/hoje/PendingReviewPathsR3.tsx');
const scope={user_id:'fixture',person_id:'demo'},today='2026-12-15';
const rows=Array.from({length:12},(_,i)=>({...scope,key:String(i),label:'Exemplo '+i,day:'2026-12-'+(15-Math.floor(i/3)),hour:'08:00',eligible:true}));
const keys=rows.map(r=>r.key),selection={scope,path:'all',keys};
const render=choices=>renderToStaticMarkup(React.createElement(PendingReviewPathsR3,{scope,rows,selection,choices,today,issues:{'4':'Saldo insuficiente'},onReview:()=>assert.fail()}));
const scheduled=Object.fromEntries(keys.map(k=>[k,{kind:'scheduled'}]));
const full=render(scheduled);
assert.equal((full.match(/Alterar horário/g)||[]).length,12);
assert.equal((full.match(/<fieldset/g)||[]).length,0);
assert.equal((full.match(/data-occurrence-error/g)||[]).length,1);
assert.equal((full.match(/<h5/g)||[]).length,4);
assert.match(full,/sticky bottom-0/);assert.match(full,/Salvar 12 registros informados/);
assert.equal((render({...scheduled,4:undefined}).match(/<fieldset/g)||[]).length,0);
assert.equal((render({}).match(/<fieldset/g)||[]).length,0);
console.log('XXIII collective React 12 rows / 4 days / collapsed 12 to 0 time fieldsets / partial draft / scoped warning PASS');
