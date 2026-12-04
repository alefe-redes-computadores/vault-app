/** Display only; do not change the source timestamp or documentary evidence. */
export function formatRegulatoryVerificationDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(value);
  if (!match) return "data não informada";
  const [,year,month,day] = match;
  const date = new Date(Date.UTC(Number(year),Number(month)-1,Number(day)));
  if(date.getUTCFullYear()!==Number(year)||date.getUTCMonth()+1!==Number(month)||date.getUTCDate()!==Number(day)) return "data não informada";
  return `${day}/${month}/${year}`;
}
