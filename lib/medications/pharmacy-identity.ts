import { normalizeMedicationIdentityHex } from "./identity-custom-color";
import type { Farmacia } from "@/lib/types";

/** A versioned annotation on the canonical pharmacy row. No separate identity
 * registry or schema widening: the existing notes field remains the transport.
 * A malformed annotation remains ordinary notes and is never silently removed. */
const PREFIX="[VAULT:FARMACIA-VISUAL-V1]";
export const PHARMACY_ICONS=["store","building","landmark","cross","heart-pulse","pill"] as const;
export type PharmacyIcon=typeof PHARMACY_ICONS[number];
export type PharmacyIdentity={icon:PharmacyIcon;color:string};
function parseLine(line:string):PharmacyIdentity|null{
  if(!line.startsWith(PREFIX))return null;
  try{
    const value=JSON.parse(line.slice(PREFIX.length)) as Partial<PharmacyIdentity>;
    const color=typeof value.color==="string"?normalizeMedicationIdentityHex(value.color):null;
    if(Object.keys(value).sort().join(",")!=="color,icon"||!PHARMACY_ICONS.includes(value.icon as PharmacyIcon)||!color)return null;
    return {icon:value.icon as PharmacyIcon,color};
  }catch{return null;}
}
export function readPharmacyIdentity(notes?:string|null):PharmacyIdentity|null{
  for(const line of String(notes??"").split(/\r?\n/).reverse()){const value=parseLine(line);if(value)return value;}
  return null;
}
export function pharmacyHumanNotes(notes?:string|null):string{
  return String(notes??"").split(/\r?\n/).filter(line=>!parseLine(line)).join("\n").trim();
}
export function writePharmacyIdentity(notes:string|undefined,identity:PharmacyIdentity|null):string|undefined{
  const human=pharmacyHumanNotes(notes);
  if(!identity)return human||undefined;
  const encoded=PREFIX+JSON.stringify(identity);
  const normalized=parseLine(encoded);
  if(!normalized)throw Error("Confira a identidade visual da farmácia.");
  return [human,PREFIX+JSON.stringify(normalized)].filter(Boolean).join("\n");
}
export function pharmacyIdentity(farmacia:Pick<Farmacia,"observacoes"|"tipo"|"is_sus">):PharmacyIdentity{
  return readPharmacyIdentity(farmacia.observacoes)??{icon:farmacia.is_sus||farmacia.tipo==="sus"||farmacia.tipo==="posto"?"landmark":"store",color:"#34D399"};
}
export function pharmacySearchText(farmacia:Pick<Farmacia,"nome"|"endereco"|"telefone">):string{
  return [farmacia.nome,farmacia.endereco,farmacia.telefone,farmacia.telefone?.replace(/\D/g,"")].filter(Boolean).join(" ");
}
