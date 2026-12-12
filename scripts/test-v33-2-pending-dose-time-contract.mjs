import fs from "node:fs";
const s = fs.readFileSync("components/PendingDosesModal.tsx", "utf8");
function ok(v,m){ if(!v) throw new Error(m); }
ok(s.includes("bulkResolutionOpen"), "estado bulk ausente");
ok(s.includes("Salvar e revisar próximo medicamento")&&s.includes("disabled={existeProcessamento||!chosen||missingTime}")&&s.includes("reviewTimeChoiceReadyR3"), "seleção e horário explícitos devem liberar o lote");
const paths=fs.readFileSync("components/hoje/PendingReviewPathsR3.tsx","utf8");
ok(paths.includes("Horário real informado")&&paths.includes("day:'',hour:''")&&s.includes("choice={batchTimes[key]}")&&s.includes("resolveReviewTimeChoiceR3")&&!s.includes("getDefaultCustomValue")&&!s.includes("Confirmar como tomadas agora"), "horário por ocorrência sem fallback");
ok(s.includes("Revisar individualmente"), "fallback individual ausente");
ok(s.includes("...proposal.resolution,confirmedAt,confirmation,requireRegisteredStock:true")&&s.includes("tomadoEm:proposal.actualAt")&&s.includes("await onResolveDose(current,{...resolution,collectivePreparation:ticket},'collective')"), "processamento serial e relógio explícito preservados");
ok(s.includes("for(const target of targets)")&&s.includes("const dose=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key)")&&s.includes("resolveReviewTimeChoiceR3({key,day:dose.data,hour:dose.horario},choice,today,confirmedAt)")&&s.includes("selectedKeys.has(homeReviewKey(dose.review))"),"lote serial, seleção explícita, horário por ocorrência e snapshot revisado");
ok(!/handleResolveAll\s*\(\s*\)/.test(s)&&s.includes("handleResolveAll(batchTimes)")&&s.includes("buildReviewTemporalProposalsR3({selection,scope:reviewScope"), "nenhum caminho presume horário");
console.log("V33.2 CONTRACT: OK");
