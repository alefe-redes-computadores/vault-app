/** A local recovery pointer, not a clinical writer or a synchronization ACK.
 * Never persist form values, names, prescription data or credentials here.
 * Scope is the active account and person; the canonical row/outbox remains
 * the only authority on whether a creation committed. */
type CreationPointer={id:string;at:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const key=(scope:string)=>"vault:medication-create-recovery:v1:"+encodeURIComponent(scope);
export function readMedicationCreationPointer(scope:string):CreationPointer|null{
 if(!scope||typeof window==="undefined")return null;
 const raw=localStorage.getItem(key(scope));if(raw===null)return null;
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=="object"||!("id" in value)||!("at" in value)||typeof value.id!=="string"||!uuid.test(value.id)||typeof value.at!=="string"||!Number.isFinite(Date.parse(value.at)))throw Error("Confira a recuperação do cadastro anterior antes de continuar.");
 return {id:value.id,at:value.at};
}
export function reserveMedicationCreationPointer(scope:string,id:string):void{
 if(!scope||!uuid.test(id)||typeof window==="undefined")throw Error("Não foi possível preparar a recuperação do cadastro neste aparelho.");
 const prior=readMedicationCreationPointer(scope);
 if(prior&&prior.id!==id)throw Error("Confira o cadastro anterior antes de iniciar outro.");
 const entry={id,at:new Date().toISOString()};
 localStorage.setItem(key(scope),JSON.stringify(entry));
 if(readMedicationCreationPointer(scope)?.id!==id)throw Error("Não foi possível preparar a recuperação do cadastro neste aparelho.");
}
export function clearMedicationCreationPointer(scope:string,id:string):void{
 const prior=readMedicationCreationPointer(scope);
 if(prior?.id===id)localStorage.removeItem(key(scope));
}
