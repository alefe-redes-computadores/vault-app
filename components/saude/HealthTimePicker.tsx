"use client";

import { useEffect, useLayoutEffect, useState, useId, useRef } from "react";
import { Clock, X } from "lucide-react";
import { useHapticFeedback } from "@/lib/haptics";
import { resolveMedicationTimeDraftM4P2 } from "@/lib/medications/time-draft-m4p2";
import { isCivilMinute } from "@/lib/forms/civil-date-time";

export function normalizeHealthTimeDraft(raw: string): string | null {
  return resolveMedicationTimeDraftM4P2(raw);
}

/** Keep digit order and caret while formatting complete HH:mm during editing. */
export function formatHealthTimeEdit(raw:string):string{
  if(raw === ':')return '';
  if(!/^\d*:?\d*$/.test(raw))return raw;
  const digits=raw.replace(/:/g,'');
  if(digits.length===4)return digits.slice(0,2)+':'+digits.slice(2);
  return raw;
}
export function HealthTimePicker({ value, onChange, className = "", disabled = false, clearable = true, strictMinute = false, ariaLabel = "Horário. Exemplo: 15:00" }: {
  value: string; onChange: (value: string) => void; className?: string; disabled?: boolean; clearable?: boolean; strictMinute?: boolean; ariaLabel?: string;
}) {
  const { trigger } = useHapticFeedback();
  const errorId=useId();const inputRef=useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  const pendingCaret=useRef<{value:string;position:number}|null>(null);
  // Restore the formatting caret in the same React commit, never on a later frame
  // that can overwrite a new user selection or a subsequent replacement.
  useLayoutEffect(()=>{const pending=pendingCaret.current;pendingCaret.current=null;const el=inputRef.current;if(pending&&el===document.activeElement&&el?.value===pending.value)el.setSelectionRange(pending.position,pending.position);},[draft]);
  useEffect(() => {setDraft(value);setInvalid(Boolean(value&&normalizeHealthTimeDraft(value)===null));}, [value]);

  const commit = () => {
    const normalized = normalizeHealthTimeDraft(formatHealthTimeEdit(draft));
    if (normalized === null || (!clearable&&!normalized) || (strictMinute && !isCivilMinute(draft))) { setInvalid(true); return; }
    setInvalid(false); setDraft(normalized);
    if (normalized !== value) { onChange(normalized); trigger("vibrate"); }
  };

  return <div className="min-w-0"><fieldset disabled={disabled} aria-label="Horário em formato de 24 horas; editar e confirmar" className={`${className} flex min-h-12 min-w-0 items-center gap-2 rounded-2xl border bg-surface-raised px-3 py-1.5 focus-within:ring-1 disabled:opacity-50 ${invalid ? "border-coral/70 focus-within:ring-coral/20" : "border-surface-border/70 focus-within:border-ice/50 focus-within:ring-ice/20"}`}>
    <Clock size={16} className="shrink-0 text-ink-muted" aria-hidden="true"/>
    <input type="text" inputMode="numeric" autoComplete="off" ref={inputRef} aria-label={ariaLabel} aria-invalid={invalid} aria-describedby={invalid?errorId:undefined} placeholder="HH:MM" className="h-11 min-w-0 flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-ink-primary !outline-none !ring-0 focus:!outline-none focus:!ring-0 focus-visible:!outline-none focus-visible:!ring-0 placeholder:text-ink-faint" value={draft} onChange={event=>{
      const el=event.currentTarget,raw=el.value,pos=el.selectionStart??raw.length;
      const next=formatHealthTimeEdit(raw);
      const complete=next.length>=5;
      setInvalid(complete&&normalizeHealthTimeDraft(next)===null);
      pendingCaret.current=null;
      if(next!==raw){const digits=raw.slice(0,pos).replace(/:/g,'').length;const caret=Math.min(next.length,digits+(digits>2?1:0));if(next===draft){el.value=next;el.setSelectionRange(caret,caret);}else pendingCaret.current={value:next,position:caret};}
      setDraft(next);onChange(next);
    }} onBlur={commit} onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}else if(event.key==="Backspace"){const el=event.currentTarget;if(el.selectionStart===3&&el.selectionEnd===3&&draft[2]===":"){event.preventDefault();const next=draft.slice(0,1)+draft.slice(2);pendingCaret.current={value:next,position:1};setDraft(next);onChange(next);}}}}/>
    {clearable&&(draft||value)?<button type="button" aria-label="Limpar horário" onClick={()=>{setDraft("");setInvalid(false);onChange("");trigger("vibrate");}} className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted focus-visible:ring-2 focus-visible:ring-ice"><X size={15}/></button>:null}
  </fieldset>{invalid&&<p id={errorId} role="alert" className="mt-1 text-xs text-coral">{strictMinute ? "Informe a hora completa, entre 00:00 e 23:59." : "Informe um horário válido entre 00:00 e 23:59."}</p>}</div>;
}
