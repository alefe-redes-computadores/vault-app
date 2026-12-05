const fs=require('node:fs'),path=require('node:path');
for(const name of ['full','runtime']){
 const data=JSON.parse(fs.readFileSync(path.join(process.argv[2],name+'.json'),'utf8'));
 if(data.error||!data.metadata||!data.vulnerabilities)throw Error('Audit unavailable: '+name);
 console.log('AUDIT '+name+' '+JSON.stringify(data.metadata.vulnerabilities));
 for(const [pkg,v] of Object.entries(data.vulnerabilities).sort((a,b)=>a[0].localeCompare(b[0]))){
  console.log(JSON.stringify({scope:name,package:pkg,severity:v.severity,direct:v.isDirect,range:v.range,nodes:v.nodes,via:v.via.map(x=>typeof x==='string'?x:{title:x.title,url:x.url,range:x.range,severity:x.severity}),fix:v.fixAvailable}));
 }
}
