/** Local, deterministic text matching. Never infers clinical relationships. */
export function normalizeLocalSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/(\d)(\p{L})/gu, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export type LocalSearchRow<T> = {item:T;text:string};
export function createLocalSearchIndex<T>(items: readonly T[], fields:(item:T)=>readonly unknown[]): LocalSearchRow<T>[] {
  return items.map(item=>({item,text:normalizeLocalSearch(fields(item).filter(value=>typeof value==='string'||typeof value==='number').join(' '))}));
}
function isNumericToken(token: string): boolean {
  return /^\d+$/.test(token);
}
function matchToken(rowToken: string, queryToken: string): boolean {
  return isNumericToken(queryToken) ? rowToken === queryToken : rowToken.startsWith(queryToken);
}
function matchesNormalizedTokens(rowTokens: readonly string[], queryTokens: readonly string[]): boolean {
  if (queryTokens.length === 0) return true;
  // Require contiguous match for adjacent alpha+numeric identifier pairs (e.g. "doc 01", "anexo 02")
  // so a numeric token from an unrelated field (e.g. "Med 01", "2026-02") never produces a false positive.
  for (let i = 0; i < queryTokens.length - 1; i++) {
    const a = queryTokens[i];
    const b = queryTokens[i + 1];
    if (!isNumericToken(a) && isNumericToken(b)) {
      let foundPair = false;
      for (let j = 0; j < rowTokens.length - 1; j++) {
        if (matchToken(rowTokens[j], a) && rowTokens[j + 1] === b) {
          foundPair = true;
          break;
        }
      }
      if (!foundPair) return false;
    }
  }
  return queryTokens.every((token) => rowTokens.some((rowToken) => matchToken(rowToken, token)));
}
export function filterLocalSearchIndex<T>(index:readonly LocalSearchRow<T>[], query:string):T[] {
  const queryTokens=normalizeLocalSearch(query).split(/\s+/).filter(Boolean);
  if (queryTokens.length === 0) return index.map((row) => row.item);
  return index
    .filter((row) => matchesNormalizedTokens(row.text ? row.text.split(/\s+/).filter(Boolean) : [], queryTokens))
    .map((row) => row.item);
}
