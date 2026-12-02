import fs from "node:fs";
const s = fs.readFileSync("components/PendingDosesModal.tsx", "utf8");
function ok(v,m){ if(!v) throw new Error(m); }
ok(s.includes("bulkResolutionOpen"), "estado bulk ausente");
ok(s.includes("Salvar e revisar próximo medicamento")&&s.includes("disabled={existeProcessamento||!chosen}"), "scheduled coletivo ausente");
ok(s.includes("Horário real:")&&s.includes("const actual=batchTimes[key]")&&!s.includes("Confirmar como tomadas agora"), "horário real deve ser por ocorrência");
ok(s.includes("Revisar individualmente"), "fallback individual ausente");
ok(s.includes("await onResolveDose(dose,{...event,confirmation,requireRegisteredStock:confirmation.adjustStock})"), "processamento serial perdido");
ok(s.includes("for(const target of targets)")&&s.includes("const dose=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key)")&&s.includes("actual?{kind:'custom',takenAtLocal:actual}:resolution")&&s.includes("batchSelected.includes(homeReviewKey(dose.review))"),"lote serial, seleção explícita, horário por ocorrência e snapshot revisado");
ok(!/handleResolveAll\s*\(\s*\)/.test(s), "execução coletiva ainda presume horário");
console.log("V33.2 CONTRACT: OK");
