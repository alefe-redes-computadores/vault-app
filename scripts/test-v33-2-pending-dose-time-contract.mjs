import fs from "node:fs";
const s = fs.readFileSync("components/PendingDosesModal.tsx", "utf8");
function ok(v,m){ if(!v) throw new Error(m); }
ok(s.includes("bulkResolutionOpen"), "estado bulk ausente");
ok(s.includes("Confirmar horários programados"), "scheduled coletivo ausente");
ok(s.includes("Confirmar como tomadas agora"), "now coletivo ausente");
ok(s.includes("Revisar individualmente"), "fallback individual ausente");
ok(s.includes("await onResolveDose(dose, {...resolution, confirmation,confirmedAt,requireRegisteredStock:true})"), "processamento serial perdido");
ok(s.includes("for (const {dose,confirmation} of reviewed)")&&s.includes("const confirmedAt=new Date().toISOString()")&&s.includes("const dose=live.get(homeReviewKey(target.review))")&&s.includes("reviewed.push({dose,confirmation})"),"lote serial com horário único e snapshot revisado");
ok(!/handleResolveAll\s*\(\s*\)/.test(s), "execução coletiva ainda presume horário");
console.log("V33.2 CONTRACT: OK");
