#!/usr/bin/env python3
"""Classify tracked URL-bearing lines without exporting values or secrets."""
import subprocess,re,collections,json
from pathlib import Path
root=Path.cwd()
paths=subprocess.check_output(['git','ls-files','-z']).decode().split('\0')
patterns={
 'legacy-domain':r'vault-app-ebon\.vercel\.app',
 'official-domain':r'useonevault\.com\.br',
 'absolute-url':r'https?://',
 'auth-callback':r'redirectTo|redirectUrl|auth/callback|vault://callback|location\.origin|SITE_URL',
 'cors-csp':r'Access-Control-Allow-Origin|Content-Security-Policy|allowedOrigins|connect-src|EDGE_ORIGINS|cors\b',
 'distribution':r'github\.com/[^ ]+/releases|api\.github\.com|downloadUrl|apkUrl|shareUrl|shareLink|notificationclick',
 'env-build-edge':r'NEXT_PUBLIC_.*(?:URL|ORIGIN|HOST|EDGE)|VERCEL_URL|SUPABASE_URL|workers\.dev|wrangler|serviceWorker|start_url'
}
compiled={k:re.compile(v,re.I) for k,v in patterns.items()}
rows=[]; skipped=collections.Counter(); checked=0
for name in paths:
 if not name:continue
 p=root/name
 try:
  raw=p.read_bytes()
 except OSError:
  skipped['unreadable']+=1;continue
 if b'\0' in raw:
  skipped['binary']+=1;continue
 try: lines=raw.decode('utf-8').splitlines()
 except UnicodeDecodeError:
  skipped['non-utf8']+=1;continue
 checked+=1
 for i,line in enumerate(lines,1):
  hits=[k for k,rx in compiled.items() if rx.search(line)]
  if not hits:continue
  if name.startswith(('docs/','.codex-backups/','artifacts/')) or name.endswith(('.md','.txt','.log')): cls='HISTORICAL'
  elif name.startswith(('lab/','scripts/')) or re.search(r'(test|spec|fixture)',name,re.I):cls='PRESERVE'
  elif 'legacy-domain' in hits:cls='COMPATIBILITY'
  else:cls='PRESERVE'
  # Provisional classification; no automatic replacement. Human review
  # required for every operational legacy reference or public link.
  review=cls!='HISTORICAL' and ('legacy-domain' in hits or 'distribution' in hits or 'official-domain' in hits)
  rows.append({'path':name,'line':i,'categories':hits,'classification':cls,'review_public_intent':review})
out=Path('domain-audit-evidence');out.mkdir(exist_ok=True)
(out/'inventory.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
summary={'tracked':len([x for x in paths if x]),'text_checked':checked,'excluded':dict(skipped),'references':len(rows),'classes':dict(collections.Counter(x['classification'] for x in rows)),'public_review':sum(x['review_public_intent'] for x in rows)}
(out/'summary.json').write_text(json.dumps(summary,indent=2));print('DOMAIN_AUDIT',json.dumps(summary))
for row in rows:
 if row['review_public_intent']:
  print('DOMAIN_REVIEW',json.dumps(row,ensure_ascii=False))
