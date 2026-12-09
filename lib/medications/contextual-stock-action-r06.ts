/** R06 — read-only display projection of the host's canonical stock occurrence.
 * Never classify stock from labels, quantities, notifications or clinical guesses. */
export type MedicationStockOccurrenceR06 = Readonly<{
  ownerId:string; personId:string; medicationId:string; revision:string;
  kind:'low'|'empty'|'negative';
}>;
export type MedicationActionEvidenceR06 = {
  id:string; ownerId?:string; personId?:string; stockRevision?:string|null;
  stockOccurrence?:MedicationStockOccurrenceR06|null;
  stockLabel:string; stockDetail:string; stockReview:string|null;
  stockUnitIssue?:Readonly<{kind:'missing'|'mismatch';detail:string}>|null;
};
export function medicationStockActionR06(value:MedicationActionEvidenceR06):{
  title:string; detail:string; unitReview:string|null; unitTitle:string|null; target:'estoque';
}|null {
  if(!value.id||!value.ownerId||!value.personId)return null;
  const occurrence=value.stockOccurrence;
  const valid=occurrence&&occurrence.ownerId===value.ownerId&&occurrence.personId===value.personId&&
    occurrence.medicationId===value.id&&!!value.stockRevision&&occurrence.revision===value.stockRevision&&
    ['low','empty','negative'].includes(occurrence.kind);
  const unitReview=value.stockReview?.trim()||null;
  if(!valid&&!unitReview)return null;
  const issue=value.stockUnitIssue;
  const unitTitle=unitReview?(issue?.detail===value.stockReview&&issue.kind==='mismatch'?'Unidade do estoque diferente':issue?.detail===value.stockReview&&issue.kind==='missing'?'Unidade do estoque não informada':'Unidade do estoque a conferir'):null;
  const title=valid ? (occurrence.kind==='negative'?'Saldo divergente':occurrence.kind==='empty'?'Saldo registrado zerado':'Estoque baixo') : unitTitle!;
  const detail=[value.stockLabel.trim(),value.stockDetail.trim()].filter(Boolean);
  return {title,detail:[...new Set(detail)].join(' · '),unitReview,unitTitle,target:'estoque'};
}
