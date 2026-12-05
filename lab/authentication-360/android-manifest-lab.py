# Only the generated disposable Android platform is altered. Never merge into production.
import json
import xml.etree.ElementTree as ET
from pathlib import Path
p = Path("android/app/src/main/AndroidManifest.xml")
ns = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ns)
a = lambda k: "{"+ns+"}"+k
tree = ET.parse(p)
app = tree.getroot().find("application")
app.set(a("usesCleartextTraffic"), "true")
activity = next(x for x in app.findall("activity") if x.get(a("name"), "").endswith("MainActivity"))
if not any(d.get(a("scheme")) == "vault" and d.get(a("host")) == "callback" for d in activity.findall("./intent-filter/data")):
    i = ET.SubElement(activity, "intent-filter", {a("label"): "vault_auth"})
    ET.SubElement(i, "action", {a("name"): "android.intent.action.VIEW"})
    for c in ("DEFAULT", "BROWSABLE"):
        ET.SubElement(i, "category", {a("name"): "android.intent.category."+c})
    ET.SubElement(i, "data", {a("scheme"): "vault", a("host"): "callback"})
tree.write(p, encoding="utf-8", xml_declaration=True)
# WebView retains the production HTTPS asset origin; only loopback HTTP API is permitted in lab.
c = Path("android/app/src/main/assets/capacitor.config.json")
obj = json.loads(c.read_text())
obj.setdefault("server", {})["cleartext"] = True
obj.setdefault("android", {})["allowMixedContent"] = True
c.write_text(json.dumps(obj))
