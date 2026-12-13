const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let location;
const navigated=[];
function load(file) {
  const {outputText} = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  });
  const exports = {};
  const resolve = id => {
    if (id === 'next/navigation') return {
      useRouter: () => ({push: href=>navigated.push(href)}),
      usePathname: () => location.pathname,
      useSearchParams: () => location.searchParams
    };
    return id.startsWith('@/') ? load(id.slice(2)+'.ts') : require(id);
  };
  new Function('exports','require',outputText)(exports,resolve);
  return exports;
}
const BottomNav = load('components/BottomNav.tsx').BottomNav;
function render(path) {
  location = new URL(path,'https://localhost');
  return renderToStaticMarkup(React.createElement(BottomNav));
}
const home = render('/');
assert.match(home,/Navegação principal/);
for (const path of ['/index.html','/index.html/?resume=1']) {
  const html = render(path);
  assert.match(html,/Navegação principal/,path);
  assert.equal(html,home);
}
for(const path of ['/hoje/','/hoje/index.html?focus=doses','/recuperacao','/recuperacao/?return_to=%2Fhoje','/recuperacao/index.html?return_to=%2Fhoje']) assert.match(render(path),/Navegação principal/,path);
// Exercise the real hold component's navigation callbacks without a clinical writer.
const Hold=load('components/saude/Macro02AuthorityHoldR5.tsx').Macro02TodayAuthorityHoldR5;
const origin='/hoje?focus=doses&date=2026-12-13';
const element=Hold({returnTo:origin});
const buttons=[];
function visit(el){if(Array.isArray(el)){el.forEach(visit);return;}if(!React.isValidElement(el))return;if(el.type==='button')buttons.push(el);visit(el.props.children);}
visit(element);
assert.equal(buttons.length,4);
assert.equal(buttons[0].props.children,'Resolver acesso');
for(const button of buttons){assert.equal(button.props.type,'button');button.props.onClick();}
assert.deepEqual(navigated.map(h=>new URL(h,'https://localhost').pathname),['/recuperacao','/saude/consultas','/saude/registros','/documentos']);
for(const href of navigated)assert.equal(new URL(href,'https://localhost').searchParams.get('return_to'),origin);
assert.match(renderToStaticMarkup(element),/Novos registros temporariamente indisponíveis/);
for (const path of ['/login','/desconhecido/index.html','/saude/medicamentos/novo','/saude/careflow/exames?novo=1']) {
  assert.equal(render(path),'',path);
}
console.log('BottomNav route rendering PASS');
