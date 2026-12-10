import type { VaultApprovedRelease } from "./release-registry";
import type { VaultNativeApkMetadata,VaultNativeDownloadProgress } from "./native-apk-updater";
import type { VaultUpdateSnapshot } from "./client";
/** Identity binds the entire published delivery, not only versionCode. */
export function releaseAuthorizationKeyXIX(release:VaultApprovedRelease|null,installedBuild:number|null,available:boolean):string|null{
 if(!available||!release||!Number.isSafeInteger(installedBuild)||installedBuild===null||release.build<=installedBuild)return null;
 return JSON.stringify([release.tag,release.commit,release.build,release.version,release.checksum,release.bytes,release.appId,release.signerSha256,installedBuild]);
}
export function liveReleaseAuthorizationXIX(snapshot:VaultUpdateSnapshot):string|null{
 return releaseAuthorizationKeyXIX(snapshot.release,snapshot.installedBuild,snapshot.runtime==="android"&&snapshot.phase==="ready"&&snapshot.decision==="available");
}
export function verifiedDownloadProgressXIX(metadata:VaultNativeApkMetadata,event:VaultNativeDownloadProgress):{received:number;percent:number}|null{
 if(event.build!==metadata.build||event.total!==metadata.bytes||!Number.isSafeInteger(event.received)||event.received<0||event.received>metadata.bytes)return null;
 return {received:event.received,percent:Math.floor(100*event.received/metadata.bytes)};
}
