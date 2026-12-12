import fs from "node:fs";
const delegatedBatch = fs.readFileSync("lib/today/execute-dose-batch.ts","utf8");
const delegatedWriter = fs.readFileSync("lib/repositories/doseLogs.ts","utf8");
const hoje=fs.readFileSync("app/hoje/page.tsx","utf8");
const hook=fs.readFileSync("hooks/useDoseLogs.ts","utf8");
const groups=fs.readFileSync("components/hoje/TodayTimelineGroupPresentation.ts","utf8");
const checks=[
 ["marcador V45",hoje.includes("VAULT_HOJE_DOSES_V45")],
 ["quantidade real individual",hoje.includes('openIndividualReview(item)')&&fs.readFileSync('components/saude/QuickDoseModal.tsx','utf8').includes('doseLogsRepository.setStatus(')&&(delegatedBatch.includes("tomadoEm:takenAt,quantidade:dose.quantity,unit:dose.unit")&&delegatedBatch.includes("expected:review.expected,onlyIfPending:true")&&delegatedBatch.includes("await doseLogsRepository.setStatus({...input,collectivePreparation:ticket})")&&delegatedBatch.includes("await doseLogsRepository.getById(id,review.scope.person_id)")&&hoje.includes("await executeTodayDoseBatch({kind:'taken'"))],
 ["lote deduplicado",hoje.includes("new Map<string, DoseItemExt>()")],
 ["grupos operacionais",hoje.includes("const metadata = todayTimelineGroupPresentation") && hoje.includes("groupTimelineItems(dosesParaExibir") && [["agora","Agora"],["atrasadas","Atrasadas"],["depois","Depois"],["avulsas","SOS e extras"],["concluidas","Tomadas"],["ignoradas","Ignoradas"]].every(([key,label])=>groups.includes(`${key}: { label: "${label}"`))],
 ["lote serial",(delegatedBatch.includes("for(const entry of entries)")&&delegatedBatch.includes("await runCollectiveStatusWaves(scope,work")&&delegatedBatch.includes("await doseLogsRepository.setStatus({...input,collectivePreparation:ticket})")&&delegatedBatch.includes("await doseLogsRepository.getById(id,review.scope.person_id)")&&hoje.includes("await executeTodayDoseBatch({kind:'taken'")&&delegatedWriter.includes("for(const [i,item] of wave.entries())")&&delegatedWriter.includes("await execute(item.value,tickets[i],item.input)")&&delegatedWriter.includes("doseLogsRepository.releaseCollectiveStatusWave(tickets)"))&&hoje.includes("const entries=[...frozenEntries]")],
 ["correção individual por snapshot e ID",hoje.includes("confirmDoseCorrection")&&hoje.includes("id:expected.id,expected,adjustStock:target.action")],
 ["extra/SOS",hook.includes("registrarTomadaAvulsa")&&hook.includes('"sos" | "extra"')],
 ["histórico",hook.includes("marcarComoTomadaHistoricaEm")&&hook.includes("desmarcarDoseHistorica")],
]; let fail=false; for(const [n,ok] of checks){console.log(`${ok?"OK":"FALHOU"}: ${n}`);if(!ok)fail=true} if(fail)process.exit(1);
