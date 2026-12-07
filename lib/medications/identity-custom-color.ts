/** M138: entrada hexadecimal local para a identidade visual, sem efeito clínico. */
export function normalizeMedicationIdentityHex(input: string): string | null {
  const raw = String(input || "").trim().replace(/^#/, "").toUpperCase();
  if (/^[0-9A-F]{3}$/.test(raw)) return `#${raw.split("").map(ch => ch + ch).join("")}`;
  if (/^[0-9A-F]{6}$/.test(raw)) return `#${raw}`;
  return null;
}


/** Visual HSL projection. No pharmaceutical inference. */
export function medicationHslHex(h:number,s:number,l:number):string{
  const hue=((h%360)+360)%360;
  const sat=Math.max(0,Math.min(100,s))/100,light=Math.max(0,Math.min(100,l))/100;
  const a=sat*Math.min(light,1-light);
  const channel=(n:number)=>{const k=(n+hue/30)%12;return Math.round(255*(light-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,"0");};
  return ("#"+channel(0)+channel(8)+channel(4)).toUpperCase();
}
const paletteKey=(owner:string)=>"vault_custom_color_palette_v1:"+encodeURIComponent(owner);
export const MEDICATION_PALETTE_EVENT="vault:custom-color-palette";
export function readCustomIdentityColors(owner?:string):string[]{
  if(!owner||typeof window==="undefined")return [];
  try{
    const raw:unknown=JSON.parse(localStorage.getItem(paletteKey(owner))??"[]");
    if(!Array.isArray(raw))return [];
    return [...new Set(raw.filter((v):v is string=>typeof v==="string").map(normalizeMedicationIdentityHex).filter((v):v is string=>!!v))].slice(0,24);
  }catch{return [];}
}
export function rememberCustomIdentityColor(owner:string|undefined,value:string){
  const color=normalizeMedicationIdentityHex(value);
  if(!owner||!color||typeof window==="undefined")return;
  try{
    localStorage.setItem(paletteKey(owner),JSON.stringify([color,...readCustomIdentityColors(owner).filter(v=>v!==color)].slice(0,24)));
    window.dispatchEvent(new Event(MEDICATION_PALETTE_EVENT));
  }catch{}
}
