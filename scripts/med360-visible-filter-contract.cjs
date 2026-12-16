'use strict';
// V09: exercise the actual component's rendered visible controls and callbacks.
// JSX tree double only; real Chromium verifies focus, geometry and route behavior.
const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict'),Module=require('node:module');
function load(file,dependencies){
  const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
  assert.equal((out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
  const mod=new Module(file,module);mod.require=id=>{if(Object.hasOwn(dependencies,id))return dependencies[id];throw Error('Unexpected dependency: '+id)};
  mod._compile(out.outputText,file);return mod.exports;
}
const presentation=load('lib/health-intelligence/medication-list-presentation.ts',{});
const jsx=(type,props)=>({type,props:props||{}});
const icons=new Proxy({}, {get:(_t,key)=>()=>key});
const {MedicationFilterBar}=load('components/saude/MedicationFilterBar.tsx',{
  react:{useState:initial=>[initial,()=>{}],useRef:value=>({current:value}),useEffect:()=>{}},
  'react/jsx-runtime':{jsx,jsxs:jsx},'lucide-react':icons,
  '@/lib/health-intelligence/medication-list-presentation':presentation,
});
function walk(node,predicate,result=[]){
  if(Array.isArray(node)){for(const item of node)walk(item,predicate,result);return result}
  if(!node||typeof node!=='object')return result;
  const p=node.props||{};
  if(p.hidden||p['aria-hidden']==='true'||String(p.className||'').split(/\s+/).includes('hidden'))return result;
  if(predicate(node))result.push(node);walk(p.children,predicate,result);return result;
}
function label(node){
  if(Array.isArray(node))return node.map(label).join('');
  if(typeof node==='string'||typeof node==='number')return String(node);
  if(!node||typeof node!=='object'||node.props?.['aria-hidden']==='true')return '';
  return label(node.props?.children);
}
const active=[['todos','Ativos'],['historico','Histórico'],['atencao','Atenção'],['sos','SOS'],['continuos','Contínuos'],['temporarios','Por período'],['controlados','Controlados']];
const history=[['todos','Ativos'],['historico','Histórico'],['encerrados','Desfechos e descontinuados'],['periodos_finalizados','Prazo decorrido']];
function verifyMed360VisibleFilters(){
  for(const [value] of [...active,...history.slice(2)]){
    const selectedHistory=presentation.isHistoricalMedicationFilter360(value);
    const expected=selectedHistory?history:active,calls=[];
    const tree=MedicationFilterBar({value,onChange:key=>calls.push(key)});
    const collection=walk(tree,n=>n.props['aria-label']==='Coleção de medicamentos');
    assert.equal(collection.length,1,'one visible collection selector');
    const facets=walk(tree,n=>n.props['aria-label']===(selectedHistory?'Filtros do histórico':'Filtros dos ativos'));
    assert.equal(facets.length,1,'one visible facet group');
    assert.match(facets[0].props.className,/grid grid-cols-2 gap-1\.5/);
    const buttons=walk(tree,n=>n.type==='button');
    assert.deepEqual(buttons.map(label),expected.map(x=>x[1]),'exact visible controls for '+value);
    for(const [index,[key,name]] of expected.entries()){
      const b=buttons[index],p=b.props;
      assert.equal(p.type,'button',name);
      assert.equal(p.disabled,undefined,name);
      assert.match(p.className,/\bmin-h-11\b/,name+' touch target');
      assert.equal(p['aria-pressed'],index===0?!selectedHistory:index===1?selectedHistory:key===value,name+' selected state');
      if(index>=2)assert.equal(walk(b,n=>n.type==='span'&&String(n.props.className).includes('break-words')).length,1,name+' wraps');
      assert.equal(typeof p.onClick,'function',name);p.onClick();assert.equal(calls.at(-1),key,name+' delegates exact key');
    }
    assert.deepEqual(calls,expected.map(x=>x[0]),'no duplicate or extra actions');
  }
  const med=fs.readFileSync('app/saude/medicamentos/page.tsx','utf8');
  assert(med.includes('<MedicationFilterBar value={medicationFilter} onChange={selectMedicationFilter}/>'),'canonical page wiring');
  assert(med.includes('setMedicationFilter(next)')&&med.includes('localStorage.setItem("@vault:meds_filter_v97", next)'),'canonical persisted selection');
  assert(med.includes('<BottomSheet isOpen={visualFilterSheetOpenR1}')&&med.includes('setVisualFilterSheetOpenR1(false)'),'real filter sheet owns dismissal');
  const sheet=fs.readFileSync('components/ui/BottomSheet.tsx','utf8'),guard=fs.readFileSync('hooks/useModalGuard.ts','utf8');
  assert(sheet.includes('useModalGuard({ open: isOpen && portalReady, dialogRef: sheetRef, layerRef, onClose, canDismiss: dismissible })'),'shared modal guard mounted');
  assert(guard.includes('event.key === "Escape"')&&guard.includes('closeRef.current()')&&guard.includes('origins.get(token)')&&guard.includes('origin?.isConnected')&&guard.includes('target.focus({preventScroll:true})')&&guard.includes('getClientRects().length > 0'),'Escape, visible focus stops, focus restoration');
  return true;
}
module.exports={verifyMed360VisibleFilters};
