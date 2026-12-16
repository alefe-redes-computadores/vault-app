"use client";
import {useId} from "react";
import {Input} from "./Input";
import {parseNonnegativeDecimal} from "@/lib/forms/decimal-draft";

export function DecimalField({label,value,onChange,unit,disabled,required=false,placeholder,error}:{label:string;value:string;onChange:(raw:string)=>void;unit?:string;disabled?:boolean;required?:boolean;placeholder?:string;error?:string}){
 const id=useId(),parsed=parseNonnegativeDecimal(value);
 const problem=error||(parsed.state==="invalid"?(parsed.reason==="precision"?"Valor fora da precisão disponível. Confira os dígitos.":"Informe um número decimal sem separador de milhar."):undefined);
 return <div className="min-w-0 space-y-2">
   <Input id={id} label={label} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={event=>onChange(event.target.value)} placeholder={placeholder} disabled={disabled} required={required} error={problem} aria-describedby={id+"-decimal-help"} />
   <p id={id+"-decimal-help"} className="break-words text-xs text-ink-muted" aria-live="polite">{parsed.state==="valid"?`Valor informado: ${parsed.display}${unit?" "+unit:""}`:unit?`Unidade registrada: ${unit}. Use vírgula ou ponto decimal.`:"Use vírgula ou ponto decimal. A unidade não será presumida."}</p>
 </div>;
}
