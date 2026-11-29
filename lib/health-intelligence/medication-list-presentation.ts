/** P14 R2 — projeção de interface pura. Nunca muda a classificação clínica. */
export type MedicationListPresentation={
  active:boolean;
  title:string;
  countLabel:string;
  emptyDescription:string;
  clearLabel:string;
};
const categories:Record<string,string>={
  todos:"Ativos",atencao:"Atenção",continuos:"Contínuos",temporarios:"Por período",
  sos:"SOS",controlados:"Controlados",encerrados:"Histórico",
};
export function medicationListPresentation(filter:string,query:string,count:number,accountCount=count):MedicationListPresentation {
  const searching=Boolean(query.trim());
  const selected=filter!=="todos";
  const safeCount=Number.isFinite(count)?Math.max(0,Math.trunc(count)):0;
  const category=categories[filter]||"Categoria selecionada";
  return {
    active:searching||selected,
    title:searching&&selected?`Busca · ${category}`:searching?"Busca de medicamentos":category,
    countLabel:`${safeCount} medicamento${safeCount===1?"":"s"} encontrado${safeCount===1?"":"s"}`,
    emptyDescription:searching?"Nenhum medicamento corresponde à busca e aos filtros selecionados.":selected?"Não há medicamentos nesta categoria. Consulte Ativos ou Histórico conforme o estado registrado.":accountCount===0?"Nenhum medicamento cadastrado para esta pessoa.":"Nenhum medicamento ativo nesta visão. Consulte Histórico para registros descontinuados.",
    clearLabel:searching||selected?"Voltar aos ativos":"",
  };
}

/** Only explicit persisted discontinuation selects History. Elapsed dates are not closure. */
export function medicationHistoryView(medication:{status?:string|null}){return medication.status==="descontinuado";}

/** Ativos e Histórico are the two unsearched list views; explicit searches and
 * other filters still inspect the full matching collection. No data is discarded. */
export function medicationListPage<T>(rows:readonly T[],filter:string,query:string,visibleCount:number){
 const progressive=(filter==="todos"||filter==="encerrados")&&!query.trim();
 const shown=progressive?rows.slice(0,visibleCount):rows;
 return {shown,remaining:rows.length-shown.length};
}
