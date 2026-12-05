#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
function identity(root,env=process.env){
 const sha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 assert.match(sha,/^[0-9a-f]{40}$/,'Invalid Git identity');
 if(env.VERCEL_GIT_COMMIT_SHA)assert.equal(env.VERCEL_GIT_COMMIT_SHA,sha,'Vercel metadata does not match checkout');
 assert.equal(env.VAULT_WEB_STATIC_BUILD,'1');assert.equal(env.CAPACITOR_BUILD,'0');
 const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
 assert.match(version,/^\d+\.\d+\.\d+$/);
 return {schema:1,commit:sha,version,runtime:'web'};
}
function write(root,env=process.env){const target=path.join(root,'out','vault-release.json');assert.ok(fs.existsSync(path.join(root,'out','index.html')),'Web export missing');const data=identity(root,env);fs.writeFileSync(target,JSON.stringify(data)+'\n');console.log('VAULT_WEB_IDENTITY '+JSON.stringify(data));return data}
if(require.main===module)write(process.cwd());
module.exports={identity,write};
