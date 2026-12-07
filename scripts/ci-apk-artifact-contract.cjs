'use strict';
const assert=require('node:assert/strict');

/** Locate the one APK upload step, not the first upload of any artifact.
 * Fail closed if the APK step is absent, duplicated, renamed or weakened.
 * The indentation is that of the existing build-android.yml steps.
 */
function apkArtifactUploadIndex(workflow){
  const steps=[...workflow.matchAll(/^      - name: [^\r\n]+(?:\r?\n(?!      - name: )[^\r\n]*)*/gm)];
  const candidates=steps.filter(step=>/^          name: Vault-App-debug\r?$/m.test(step[0]));
  assert.equal(candidates.length,1,'CI: expected exactly one Vault-App-debug artifact step');
  const step=candidates[0],body=step[0];
  const uses=/^        uses: actions\/upload-artifact@v4\r?$/m.exec(body);
  assert.ok(uses,'CI: APK artifact must use upload-artifact@v4');
  assert.match(body,/^          path: android\/app\/build\/outputs\/apk\/debug\/app-debug\.apk\r?$/m);
  assert.match(body,/^          if-no-files-found: error\r?$/m);
  assert.match(body,/^          retention-days: 7\r?$/m);
  const condition=/^        if: (.+)\r?$/m.exec(body);
  assert.ok(!condition||condition[1].trim()==='success()','CI: APK upload must be success-gated');
  const continueOnError=/^        continue-on-error: (.+)\r?$/m.exec(body);
  assert.ok(!continueOnError||continueOnError[1].trim()==='false','CI: APK upload cannot ignore failure');
  return step.index+uses.index;
}
module.exports={apkArtifactUploadIndex};
