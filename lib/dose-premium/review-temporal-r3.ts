import { civilDoseInstant } from './review-intent';
import { validDay, validHour, validInstant } from './center-view';
import { validateReviewSelectionR3, type ReviewCandidateR3, type ReviewScopeR3, type ReviewSelectionR3 } from './review-selection-r3';

/** DP01-R3 draft only. The caller must still use the canonical confirmation and writer. */
export type ReviewTimeChoiceR3 =
  | { kind: 'scheduled' }
  | { kind: 'now' }
  | { kind: 'custom'; day: string; hour: string };
export type ReviewTemporalCandidateR3 = ReviewCandidateR3 & Readonly<{ day: string; hour: string }>;
export type ReviewTemporalDraftR3 = Readonly<Record<string, ReviewTimeChoiceR3 | undefined>>;
export type ReviewTemporalProposalR3 = Readonly<{ key: string; actualAt: string; resolution: {kind:'scheduled'}|{kind:'now'}|{kind:'custom';takenAtLocal:string} }>;

/** Readiness is only a UI guard; the canonical conversion revalidates the instant at save. */
export function reviewTimeChoiceReadyR3(choice:ReviewTimeChoiceR3|undefined,day:string,today:string):boolean {
 return !!choice&&(choice.kind==='scheduled'||choice.kind==='now'&&day===today||
  choice.kind==='custom'&&validDay(choice.day)&&choice.day<=today&&validHour(choice.hour));
}
export function resolveReviewTimeChoiceR3(row:{day:string;hour:string;key:string},choice:ReviewTimeChoiceR3|undefined,today:string,confirmedAt:string):ReviewTemporalProposalR3 {
 if(!validDay(today)||!validInstant(confirmedAt))throw Error('Contexto temporal não confirmado.');
 const clock=new Date(confirmedAt);
 const localDay=[clock.getFullYear(),String(clock.getMonth()+1).padStart(2,'0'),String(clock.getDate()).padStart(2,'0')].join('-');
 if(localDay!==today)throw Error('O dia mudou. Confira novamente a revisão.');
 if(!validDay(row.day)||!validHour(row.hour)||row.day>today)throw Error('Registro programado para o futuro ou horário inválido.');
 const scheduledAt=civilDoseInstant(row.day,row.hour,confirmedAt);
 if(!choice)throw Error('Informe o horário real de cada registro selecionado.');
 if(choice.kind==='scheduled')return {key:row.key,actualAt:scheduledAt,resolution:{kind:'scheduled'}};
 if(choice.kind==='now'){
  if(row.day!==today)throw Error('Informe a data e o horário reais do registro anterior.');
  return {key:row.key,actualAt:clock.toISOString(),resolution:{kind:'now'}};
 }
 if(choice.kind==='custom'){
  const actualAt=civilDoseInstant(choice.day,choice.hour,confirmedAt);
  return {key:row.key,actualAt,resolution:{kind:'custom',takenAtLocal:choice.day+'T'+choice.hour}};
 }
 throw Error('Escolha temporal inválida.');
}

/** Call only after explicit factual confirmation, with a fresh confirmation clock.
 * No fallback, stock changes, writes or inferred outcomes. */
export function buildReviewTemporalProposalsR3(input: {
 selection:ReviewSelectionR3;scope:ReviewScopeR3;live:readonly ReviewTemporalCandidateR3[];
 choices:ReviewTemporalDraftR3;today:string;confirmedAt:string;
}):ReviewTemporalProposalR3[]{
 const {selection,scope,live,choices,today,confirmedAt}=input;
 const check=validateReviewSelectionR3(selection,scope,live);
 if(!check.ok)throw Error('Confira novamente os registros selecionados.');
 const byKey=new Map(live.filter(r=>r.user_id===scope.user_id&&r.person_id===scope.person_id).map(r=>[r.key,r]));
 return check.keys.map(key=>resolveReviewTimeChoiceR3(byKey.get(key)!,Object.hasOwn(choices,key)?choices[key]:undefined,today,confirmedAt));
}
