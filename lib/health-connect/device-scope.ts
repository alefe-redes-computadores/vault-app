/** One explicitly confirmed origin owner per Android app installation/profile.
 * A scope token is a pseudonymous binding, not a remote account credential or
 * evidence of the Samsung account's identity. Never auto-bind on reads.
 */
export async function connectScopeToken(userId:string,personId:string):Promise<string>{
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(userId)||!uuid.test(personId))throw Error('Conta ou pessoa inválida.');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(['vault-health-connect-device-v1',userId.toLowerCase(),personId.toLowerCase()])));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export type DeviceScopeBridge={bindDeviceScope(options:{scopeToken:string;confirmed:true}):Promise<{bound:true}>;verifyDeviceScope(options:{scopeToken:string}):Promise<{bound:true}>};
export async function confirmConnectDevice(bridge:DeviceScopeBridge,userId:string,personId:string,confirmed:boolean){
 if(confirmed!==true)throw Error('Confirme a pessoa titular dos dados neste perfil Android.');
 const scopeToken=await connectScopeToken(userId,personId);
 const result=await bridge.bindDeviceScope({scopeToken,confirmed:true});
 if(result?.bound!==true)throw Error('Vínculo do aparelho não confirmado.');
 return scopeToken;
}
export async function verifyConnectDevice(bridge:DeviceScopeBridge,userId:string,personId:string){
 const scopeToken=await connectScopeToken(userId,personId);
 const result=await bridge.verifyDeviceScope({scopeToken});
 if(result?.bound!==true)throw Error('Confirme o vínculo do aparelho em Minha Saúde.');
 return scopeToken;
}
