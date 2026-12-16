"use client";
import { useEffect, useRef, useState } from "react";
import { CustomDatePicker } from "@/components/DatePicker";
import { HealthTimePicker } from "./HealthTimePicker";
import { completeCivilDateTime, splitCivilDraft } from "@/lib/forms/civil-date-time";

/** Independent civil drafts. The parent receives only a complete valid minute, or empty.
 * An empty echo from an incomplete edit must not erase its date/time fields.
 * Context-changing consumers use draftKey; no inferred midnight or silent shorthand.
 */
type Props = { value: string; onChange: (value: string) => void; disabled?: boolean;
  min?: string; max?: string; className?: string; draftKey?: string };
export function HealthDateTimePicker(props: Props) {
  return <HealthDateTimeFields key={props.draftKey ?? ""} {...props}/>;
}
function HealthDateTimeFields({value,onChange,disabled=false,min,max,className=""}: Props) {
  const [local,setLocal]=useState(()=>({echo:value,...splitCivilDraft(value)}));
  const invalidated=useRef("");
  const current=local.echo===value ? local : {echo:value,...splitCivilDraft(value)};
  const {date,time}=current;
  const complete=completeCivilDateTime(date,time,min,max);
  useEffect(()=>{
    if(local.echo!==value) setLocal({echo:value,...splitCivilDraft(value)});
  },[value,local.echo]);
  // Invalidate an externally supplied incomplete/out-of-bounds value, without
  // manufacturing a time or erasing the editable fields. Guard ignored echoes.
  useEffect(()=>{
    const key=JSON.stringify([value,min,max]);
    if(value && complete!==value && invalidated.current!==key) {
      invalidated.current=key;
      setLocal({echo:"",date,time});
      onChange("");
    } else if(!value || complete===value) invalidated.current="";
  },[value,min,max,complete,date,time,onChange]);
  const update=(nextDate:string,nextTime:string)=>{
    const next=completeCivilDateTime(nextDate,nextTime,min,max);
    setLocal({echo:next,date:nextDate,time:nextTime});
    onChange(next);
  };
  return <fieldset disabled={disabled} aria-label="Data e horário do cuidado" className={`${className} min-w-0 space-y-2 rounded-2xl border border-surface-border/40 bg-surface/30 p-2.5 disabled:opacity-50`}>
    <CustomDatePicker value={date} minDate={min?.slice(0,10)} maxDate={max?.slice(0,10)} disabled={disabled} onChange={next => update(next,time)} />
    <HealthTimePicker value={time} disabled={!date} clearable={false} strictMinute onChange={next => update(date,next)} />
    {!complete && <p className="text-[11px] leading-snug text-ink-muted" role="status">{!date ? "Escolha a data antes de configurar o horário." : !time ? "Informe o horário real. A data sozinha não registra um horário." : "Confira a data, o horário completo (HH:MM) e o período permitido."}</p>}
  </fieldset>;
}
