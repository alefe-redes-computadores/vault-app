/** P14 R2 — projeção de interface pura. Nunca muda a classificação clínica. */
export type MedicationListPresentation={
  active:boolean;
  title:string;
  countLabel:string;
  emptyDescription:string;
  clearLabel:string;
};
const categories:Record<string,string>={
  todos:"Ativos",historico:"Histórico",atencao:"Atenção",continuos:"Contínuos",temporarios:"Por período",
  sos:"SOS",controlados:"Controlados",encerrados:"Desfechos e descontinuados",periodos_finalizados:"Prazo decorrido",
};
/** Navigation only: old saved filters remain valid historical facets. */
export function isHistoricalMedicationFilter360(filter:string):boolean {
  return filter==="historico" || filter==="encerrados" || filter==="periodos_finalizados";
}
export function medicationListPresentation(filter:string,query:string,count:number,hasHistoricalRecords=false):MedicationListPresentation {
  const searching=Boolean(query.trim());
  const selected=filter!=="todos";
  const safeCount=Number.isFinite(count)?Math.max(0,Math.trunc(count)):0;
  const category=categories[filter]||"Categoria selecionada";
  return {
    active:searching||selected,
    title:searching&&selected?`Busca · ${category}`:searching?"Busca de medicamentos":category,
    countLabel:`${safeCount} medicamento${safeCount===1?"":"s"} encontrado${safeCount===1?"":"s"}`,
    emptyDescription:searching?"Nenhum medicamento corresponde à busca e aos filtros selecionados.":selected?"Não há medicamentos nesta categoria. Use os demais filtros para consultar os registros ativos e históricos.":hasHistoricalRecords?"Nenhum medicamento ativo neste recorte. Os registros anteriores permanecem no Histórico.":"Nenhum medicamento cadastrado para esta pessoa.",
    clearLabel:searching||selected?"Ver medicamentos ativos":"",
  };
}

/** Progressive presentation only; search always receives every matching record. */
export function medicationListPage<T>(rows:readonly T[],filter:string,query:string,visibleCount:number){
 const progressive=(filter==="todos"||isHistoricalMedicationFilter360(filter))&&!query.trim();
 const shown=progressive?rows.slice(0,Math.max(1,visibleCount)):rows;
 return {shown,remaining:rows.length-shown.length};
}
