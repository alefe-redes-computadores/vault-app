import fs from "node:fs";
import path from "node:path";
const config = JSON.parse(fs.readFileSync("capacitor.config.json","utf8"));
const appId = "com.alefejohsefe.vault";
if (config.appId !== appId) throw Error("Auth360: app identity mismatch");
const root = path.join("android/app/src/main/java",...appId.split("."));
const main = path.join(root,"MainActivity.java");
let s = fs.readFileSync(main,"utf8");
const marker = "VAULT_AUTH_INTENT_360";
if (!s.includes(marker)) {
  const anchor = "super.onCreate(savedInstanceState);";
  if (!s.includes("extends BridgeActivity") || s.split(anchor).length !== 2 ||
      /void\s+onNewIntent\s*\(/.test(s)) throw Error("Auth360: unexpected MainActivity; refusing to overwrite");
  s = s.replace(anchor,`// ${marker}\n    registerPlugin(VaultAuthIntentPlugin.class);\n    VaultAuthIntentPlugin.capture(getIntent());\n    ${anchor}`);
  const end = s.lastIndexOf("}");
  if (end < 0 || s.slice(end+1).trim()) throw Error("Auth360: invalid class ending");
  s = s.slice(0,end) + `  @Override protected void onNewIntent(android.content.Intent intent) {
    super.onNewIntent(intent);
    VaultAuthIntentPlugin.capture(intent);
  }
` + s.slice(end);
}
if (s.split("registerPlugin(VaultAuthIntentPlugin.class);").length !== 2 ||
    s.split("VaultAuthIntentPlugin.capture(intent);").length !== 2) throw Error("Auth360: native registration invariant");
const template = fs.readFileSync("native/auth/VaultAuthIntentPlugin.java","utf8");
if (!template.startsWith("package __PACKAGE__;")) throw Error("Auth360: invalid template");
fs.writeFileSync(main,s);
fs.writeFileSync(path.join(root,"VaultAuthIntentPlugin.java"),template.replace("package __PACKAGE__;",`package ${appId};`));
console.log("AUTH360 native transport registered; no manifest or debug changes");
