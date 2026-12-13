const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

let location;
function load(file) {
  const {outputText} = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX}
  });
  const exports = {};
  const resolve = id => {
    if (id === 'next/navigation') return {
      useRouter: () => ({}),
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
assert.match(render('/hoje/'),/Navegação principal/);
for (const path of ['/login','/desconhecido/index.html','/saude/medicamentos/novo','/saude/careflow/exames?novo=1']) {
  assert.equal(render(path),'',path);
}
console.log('BottomNav route rendering PASS');
