from pathlib import Path
import json
import os
import subprocess
from playwright.sync_api import sync_playwright, expect

candidate = Path(os.environ.get("VAULT_REPO", ".")).resolve()
files = candidate / "node_modules"
source = subprocess.check_output(["node","-e","""
const ts=require('typescript'),fs=require('node:fs');
process.stdout.write(ts.transpileModule(fs.readFileSync('components/saude/Macro02ActiveDeviceVerificationR5.tsx','utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2020}
}).outputText)
"""],cwd=candidate,text=True)
proof = []
with sync_playwright() as pw:
    launch = {"headless": True}
    if os.environ.get("CHROMIUM_PATH"):
        launch["executable_path"] = os.environ["CHROMIUM_PATH"]
    browser = pw.chromium.launch(**launch)
    for automatic in (True, False):
        page = browser.new_page(viewport={"width":390,"height":844})
        page.set_content('<main id="fixture"></main>')
        for path in ("react/umd/react.development.js","react-dom/umd/react-dom.development.js"):
            page.add_script_tag(path=str(files/path))
        page.evaluate("automatic=>window.fixture={automatic,verified:false,calls:0}",automatic)
        page.add_script_tag(content="""
const exports={};
const require=id=>{
 if(id==='react')return React;
 if(id.endsWith('macro02-device-r5'))return {
  verifyMacro02ActiveDeviceR5:async()=>{fixture.calls++;fixture.verified=true;},
  macro02DeviceAuthorityR5:()=>({resolve:async()=>({mode:fixture.verified?'premium':'hold'})}),
 };
 if(id.endsWith('macro02-enrollment-r5'))return {
  readMacro02EnrollmentR5:async()=>({state:'premium',epoch:'qa-epoch'}),
 };
 if(id.endsWith('macro02-auto-preparation'))return {
  readMacro02PrivateStatus:async()=>({completed:fixture.automatic,epoch:'qa-epoch'}),
 };
 throw Error(id);
};
""" + source + """
ReactDOM.createRoot(document.getElementById('fixture')).render(
  React.createElement(exports.Macro02ActiveDeviceVerificationR5,{uid:'qa-account'})
);
""")
        message = page.get_by_text("Aparelho conferido.",exact=True)
        if automatic:
            page.wait_for_function("fixture.calls===1")
            expect(message).to_have_count(0)
            expect(page.get_by_role("button",name="Conferir aparelho")).to_have_count(0)
        else:
            button = page.get_by_role("button",name="Conferir aparelho")
            expect(button).to_be_visible()
            assert page.evaluate("fixture.calls") == 0
            button.click()
            expect(message).to_be_visible()
            assert page.evaluate("fixture.calls") == 1
        proof.append(dict(mode="automatic" if automatic else "manual", calls=1, successMessage=not automatic))
        evidence = os.environ.get("QA_EVIDENCE")
        if evidence:
            Path(evidence).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(Path(evidence)/f"silent-{automatic}.png"))
        page.close()
    browser.close()
print(json.dumps({"mode":"real React component with mocked authority, no backend","cases":proof}))
