const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),vm=require('node:vm');
const code=ts.transpileModule(fs.readFileSync('lib/health-intelligence/experience-identity.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const exportsObj={};vm.runInNewContext(code,{exports:exportsObj});const resolve=exportsObj.resolveExperienceIdentity;
const link={kind:'medication',id:'med-a'},row={id:'med-a',user_id:'u',person_id:'p',formato:'capsula',cores:['#fff']};
assert.equal(resolve(link,row,'u','p'),row);assert.equal(resolve(link,null,'u','p'),null);assert.equal(resolve(undefined,row,'u','p'),null);assert.equal(resolve(link,{...row,formato:undefined},'u','p'),null);assert.equal(resolve(link,{...row,id:'med-b'},'u','p'),null);assert.equal(resolve(link,row,'u','other'),null);assert.equal(resolve(link,row,'other','p'),null);assert.equal(resolve(link,{...row,deleted_at:'x'},'u','p'),null);
assert.equal(resolve(link,null,'u','p'),null);assert.equal(resolve(link,row,'u','p'),row);
console.log('R06 scoped identity/fallback/recovery: PASS');
