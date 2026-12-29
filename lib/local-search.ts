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
function isIdentifierNumber(token: string): boolean {
  return /^0\d+$/.test(token);
}
function matchToken(rowToken: string, queryToken: string): boolean {
  return isNumericToken(queryToken) ? rowToken === queryToken : rowToken.startsWith(queryToken);
}
function extractContiguousPairs(rawQuery: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  // 1. Joined / hyphenated / underscored identifiers inside a single whitespace chunk (e.g. "anexo-02", "doc_1", "doc01").
  for (const chunk of rawQuery.trim().split(/\s+/).filter(Boolean)) {
    const parts = normalizeLocalSearch(chunk).split(/\s+/).filter(Boolean);
    for (let i = 0; i < parts.length - 1; i++) {
      if (!isNumericToken(parts[i]) && isNumericToken(parts[i + 1])) {
        pairs.push([parts[i], parts[i + 1]]);
      }
    }
  }
  // 2. Zero-padded numeric identifier pairs separated by whitespace (e.g. "Doc 01", "Doc 02", "Med 01").
  const queryTokens = normalizeLocalSearch(rawQuery).split(/\s+/).filter(Boolean);
  for (let i = 0; i < queryTokens.length - 1; i++) {
    if (!isNumericToken(queryTokens[i]) && isIdentifierNumber(queryTokens[i + 1])) {
      pairs.push([queryTokens[i], queryTokens[i + 1]]);
    }
  }
  return pairs;
}
function matchesNormalizedTokens(rowTokens: readonly string[], queryTokens: readonly string[], pairs: readonly [string, string][]): boolean {
  if (queryTokens.length === 0) return true;
  for (const [a, b] of pairs) {
    let foundPair = false;
    for (let j = 0; j < rowTokens.length - 1; j++) {
      if (matchToken(rowTokens[j], a) && rowTokens[j + 1] === b) {
        foundPair = true;
        break;
      }
    }
    if (!foundPair) return false;
  }
  return queryTokens.every((token) => rowTokens.some((rowToken) => matchToken(rowToken, token)));
}
export function filterLocalSearchIndex<T>(index:readonly LocalSearchRow<T>[], query:string):T[] {
  const queryTokens=normalizeLocalSearch(query).split(/\s+/).filter(Boolean);
  if (queryTokens.length === 0) return index.map((row) => row.item);
  const pairs = extractContiguousPairs(query);
  return index
    .filter((row) => matchesNormalizedTokens(row.text ? row.text.split(/\s+/).filter(Boolean) : [], queryTokens, pairs))
    .map((row) => row.item);
}
