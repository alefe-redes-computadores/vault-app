'use strict';
// DC01: AST-based protection for known static native field alternatives.
// Dynamic props are inventoried, not certified; browser coverage is separate.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),forbidden=new Set(['date','time','datetime-local']);
const unknown=Symbol('unresolved');
function inspect(source,file){
 const sf=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,/\.[jt]sx$/.test(file)?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const declarations=new Map(),wrappers=new Set(),issues=[],dynamic=[];
 function collect(n){
  if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)&&/(?:^|\/)ui\/Input$/.test(n.moduleSpecifier.text)){
   const bindings=n.importClause?.namedBindings;
   if(bindings&&ts.isNamedImports(bindings))for(const spec of bindings.elements)if((spec.propertyName||spec.name).text==='Input')wrappers.add(spec.name.text);
  }
  if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&ts.isVariableDeclarationList(n.parent)&&(n.parent.flags&ts.NodeFlags.Const)){
   const key=n.name.text;declarations.set(key,declarations.has(key)?unknown:n.initializer);
  }
  ts.forEachChild(n,collect);
 }
 collect(sf);
 const unwrap=n=>n&&(ts.isParenthesizedExpression(n)||ts.isAsExpression(n)||ts.isSatisfiesExpression(n)||ts.isTypeAssertionExpression(n)||ts.isNonNullExpression(n))?unwrap(n.expression):n;
 function object(n,seen=new Set()){
  n=unwrap(n);
  if(!n)return {known:new Map(),unresolved:true};
  if(ts.isIdentifier(n)&&declarations.has(n.text)&&!seen.has(n.text)){
   const next=declarations.get(n.text);return next===unknown?{known:new Map(),unresolved:true}:object(next,new Set([...seen,n.text]));
  }
  if(!ts.isObjectLiteralExpression(n))return {known:new Map(),unresolved:true};
  const known=new Map();let unresolved=false;
  for(const p of n.properties){
   if(ts.isSpreadAssignment(p)){const s=object(p.expression,seen);if(s.unresolved){unresolved=true;for(const [k,v] of known)known.set(k,new Set([...v,unknown]));}for(const [k,v] of s.known)known.set(k,v);continue;}
   if(ts.isPropertyAssignment(p)&&(ts.isIdentifier(p.name)||ts.isStringLiteral(p.name)||ts.isNumericLiteral(p.name)))known.set(p.name.text,values(p.initializer,seen));
   else if(ts.isShorthandPropertyAssignment(p))known.set(p.name.text,values(p.name,seen));
   else unresolved=true;
  }
  return {known,unresolved};
 }
 function values(n,seen=new Set()){
  n=unwrap(n);
  if(!n)return new Set([unknown]);
  if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))return new Set([n.text]);
  if(ts.isNumericLiteral(n))return new Set([Number(n.text)]);
  if(n.kind===ts.SyntaxKind.TrueKeyword)return new Set([true]);
  if(n.kind===ts.SyntaxKind.FalseKeyword)return new Set([false]);
  if(ts.isPrefixUnaryExpression(n)&&n.operator===ts.SyntaxKind.MinusToken&&ts.isNumericLiteral(n.operand))return new Set([-Number(n.operand.text)]);
  if(ts.isIdentifier(n)&&declarations.has(n.text)&&!seen.has(n.text)){
   const next=declarations.get(n.text);return next===unknown?new Set([unknown]):values(next,new Set([...seen,n.text]));
  }
  if(ts.isConditionalExpression(n))return new Set([...values(n.whenTrue,seen),...values(n.whenFalse,seen)]);
  if(ts.isPropertyAccessExpression(n)){const o=object(n.expression,seen);return o.known.get(n.name.text)||new Set([unknown]);}
  return new Set([unknown]);
 }
 const sole=(set,accepted)=>set?.size===1&&accepted([...set][0]);
 const location=n=>sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1;
 function evaluate(tag,attrs,n){
  const native=tag==='input'||tag==='motion.input',select=tag==='select'||tag==='motion.select',wrapper=wrappers.has(tag);
  if(!native&&!select&&!wrapper)return;
  const type=attrs.known.get('type');
  if(select){
   const approved=file==='components/saude/HealthRelationPicker.tsx'&&tag==='select'&&sole(attrs.known.get('className'),v=>typeof v==='string'&&v.split(/\s+/).includes('sr-only'))&&sole(attrs.known.get('tabIndex'),v=>v===-1)&&sole(attrs.known.get('aria-hidden'),v=>v===true||v==='true');
   if(!approved)issues.push({file,line:location(n),rule:'visible-native-select'});
  }else if(type&&[...type].some(v=>typeof v==='string'&&forbidden.has(v.toLowerCase())))issues.push({file,line:location(n),rule:'native-date-time'});
  else if(type?.has(unknown)||(!type&&attrs.unresolved))dynamic.push({file,line:location(n),tag});
 }
 function walk(n){
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   const known=new Map();let unresolved=false;
   for(const a of n.attributes.properties){
    if(ts.isJsxSpreadAttribute(a)){const s=object(a.expression);if(s.unresolved){unresolved=true;for(const [k,v] of known)known.set(k,new Set([...v,unknown]));}for(const [k,v] of s.known)known.set(k,v);}
    else if(ts.isJsxAttribute(a)){const v=a.initializer;known.set(a.name.getText(sf),!v?new Set([true]):ts.isJsxExpression(v)?values(v.expression):values(v));}
   }
   evaluate(n.tagName.getText(sf),{known,unresolved},n);
  }
  if(ts.isCallExpression(n)&&/^(?:React\.)?createElement$/.test(n.expression.getText(sf))&&n.arguments.length>=1){
   const tags=values(n.arguments[0]);for(const tag of tags)if(typeof tag==='string')evaluate(tag,object(n.arguments[1]),n);
  }
  ts.forEachChild(n,walk);
 }
 walk(sf);return {issues,dynamic};
}
// Deliberately malformed controls, independent from the current candidate.
const bad=[
 '<input type="date"/>',
 '<input type={"time"}/>',
 'const fieldType="datetime-local" as const; const View=()=> <input type={fieldType}/>;',
 'const p={type:"time"}; const View=()=> <input {...p}/>;',
 'const View=({a})=> <input type={a?"text":"date"}/>;',
 'import {Input as Field} from "@/components/ui/Input"; const View=()=> <Field type={"time"}/>;',
 'const opts={type:"date"}; const View=()=> <input type={opts.type}/>;',
 'const View=()=>React.createElement("input",{type:"time"});',
 '<select><option value="a">A</option></select>'
];
for(const src of bad)assert(inspect(src,'fixture.tsx').issues.length>0,'negative fixture must be rejected: '+src);
for(const src of [
 '<input type="text"/>','<input inputMode="decimal" type="number"/>','<CustomDatePicker/>','<HealthTimePicker/>',
 'const p={type:"text"}; const View=()=> <input {...p}/>;',
 'const View=()=> <input type="text" {...{type:"text"}}/>;'
])assert.equal(inspect(src,'fixture.tsx').issues.length,0,'legitimate control');
const proxy='<select className="sr-only" tabIndex={-1} aria-hidden="true"/>';
assert.equal(inspect(proxy,'components/saude/HealthRelationPicker.tsx').issues.length,0);
assert.equal(inspect(proxy.replace('sr-only','block'),'components/saude/HealthRelationPicker.tsx').issues.length,1);
assert.equal(inspect(proxy,'components/Other.tsx').issues.length,1);
assert.equal(inspect('<input {...runtimeProps}/>','fixture.tsx').dynamic.length,1);
const all=[],unresolved=[];let files=0;
function scan(dir){for(const entry of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
 if(entry.name.startsWith('.'))continue;const file=path.posix.join(dir,entry.name);
 if(entry.isDirectory())scan(file);
 else if(/\.[jt]sx?$/.test(entry.name)&&!entry.name.endsWith('.d.ts')){
  files++;const r=inspect(fs.readFileSync(path.join(root,file),'utf8'),file);all.push(...r.issues);unresolved.push(...r.dynamic);
 }
}}
for(const dir of ['app','components','hooks','lib'])scan(dir);
console.log('DC01 structural evidence',JSON.stringify({files,knownViolations:all,unresolvedDynamicFields:unresolved}));
assert.deepEqual(all,[],'DC01 unauthorized statically resolved native field');
// The only current unresolved dynamic native field is the canonical Input,
// now protected by its mounted runtime check and deliberate mutation. Additional
// dynamic fields need explicit audited authority rather than silent inventory.
assert(unresolved.length<=1&&unresolved.every(entry=>entry.file==='components/ui/Input.tsx'&&entry.tag==='input'),'DC01 new unprotected dynamic native field');
console.log('XXIV DC01: AST controls + nine negative fixtures PASS; unresolved dynamic fields require runtime evidence.');
