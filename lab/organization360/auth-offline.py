import qa_browser as q
from pathlib import Path
q.CASES=[('AUTH-NEGATIVE',[],q.guard,'Unauthenticated protected route fails closed'),('AUTH-PKCE-SYNTHETIC',[],q.pkce,'Verified loopback PKCE'),('PROFILE-B',[],q.profile_b,'Foreign person denied'),('SW-OFFLINE',[],q.worker,'Real service worker transport cutoff/reconnection')]
raise SystemExit(q.main())
