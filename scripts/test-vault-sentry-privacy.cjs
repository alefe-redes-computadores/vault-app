'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {sanitizeSentryError,privacyOptions}=require('../lib/observability/sentry-privacy.js');
const secret='SYNTHETIC_PRIVATE_HEALTH_DATA';
const event={event_id:'a'.repeat(32),timestamp:123,environment:'production',release:'b'.repeat(40),message:secret,user:{id:secret,email:secret},request:{url:secret,data:secret},extra:{secret},contexts:{secret},tags:{secret},breadcrumbs:[{message:secret}],transaction:secret,exception:{values:[{type:secret,value:secret,stacktrace:{frames:[{filename:'https://example.test/records/'+secret,lineno:4},{filename:'https://example.test/_next/static/chunks/1234-abcdef1234.js?q='+secret,lineno:7,colno:3,vars:{secret},context_line:secret,function:secret}]}}]}};
const sanitized=sanitizeSentryError(event);
assert.equal(sanitized.message,'VAULT_RUNTIME_ERROR');
assert.deepEqual(sanitized.exception.values[0].stacktrace.frames,[{filename:'/_next/static/chunks/1234-abcdef1234.js',lineno:7,colno:3}]);
assert(!JSON.stringify(sanitized).includes(secret));
assert.deepEqual(Object.keys(sanitized).sort(),['environment','event_id','exception','message','platform','release','timestamp','type']);
assert.equal(sanitizeSentryError({exception:{values:[{value:'AbortError'}]}}),null);
assert.deepEqual(sanitizeSentryError({message:secret,environment:secret,release:secret}),{type:undefined,platform:'javascript',message:'VAULT_RUNTIME_SIGNAL'});
assert.equal(privacyOptions.sendDefaultPii,false);assert.equal(privacyOptions.tracesSampleRate,0);
assert.equal(privacyOptions.beforeSendTransaction(event),null);assert.equal(privacyOptions.beforeBreadcrumb(event),null);
for(const runtime of ['client','server','edge']){
 const js=fs.readFileSync('sentry.'+runtime+'.config.js','utf8'),ts=fs.readFileSync('sentry.'+runtime+'.config.ts','utf8');
 let options;
 vm.runInNewContext(js,{exports:{},process:{env:{NODE_ENV:'production',NEXT_PUBLIC_SENTRY_DSN:'synthetic'}},require:name=>name==='@sentry/nextjs'?{init:o=>{options=o}}:{privacyOptions}});
 assert.equal(options.beforeSend,sanitizeSentryError);assert.equal(options.tracesSampleRate,0);assert.equal(options.sendDefaultPii,false);
 assert(ts.includes('...privacyOptions')&&!ts.includes('replayIntegration'));
 if(runtime==='client'){assert.equal(options.replaysSessionSampleRate,0);assert.equal(options.replaysOnErrorSampleRate,0);assert(ts.includes('replaysSessionSampleRate: 0')&&ts.includes('replaysOnErrorSampleRate: 0'));}
}
console.log('VAULT_SENTRY_PRIVACY_PASS: all runtime entrypoints, allowlisted diagnostic envelope, no replay or tracing, synthetic sentinel removed');
