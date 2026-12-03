// The DATA-ONLY evidence is a pin, not a source of licensable rows.
export const DATA_ONLY = Object.freeze({
  commit:'a6b122b3f2938745676706ae237ff310f55429a4',
  tree:'5d386a9b2374ed71075cd853324bf19ecadce02c',
});
const fixture = Object.freeze({
  authority:'pharmalens', release:'synthetic-1', clinical:false, redistributedSources:0,
  provenance:{kind:'synthetic',owner:'Vault laboratory',redistribution:true,license:'CC0-1.0'},
  entries:[{id:'synthetic-edge-sample',label:'Fixture de transporte sem atributos clínicos'}],
});
const fixtureBody = JSON.stringify(fixture);
export function publishedCatalog(release) {
  return release==='synthetic-1' ? fixtureBody : null;
}
