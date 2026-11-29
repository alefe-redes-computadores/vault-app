"use client";
import { Activity, AlertTriangle, Calendar, CalendarDays, CheckCircle2, Clock, DollarSign, EyeOff, FileText, Package, Stethoscope, Zap } from "lucide-react";
import { ClinicalSectionNav } from "@/components/saude/ClinicalSectionNav";

export function MedicationDetailNavigation({hasRoutine,hasStock,hasFinancial,historyCount,hasKnowledge=false}:{hasRoutine:boolean;hasStock?:boolean;hasFinancial:boolean;historyCount:number;hasKnowledge?:boolean}) {
  return <ClinicalSectionNav label="Áreas do medicamento" layout="grid" density="compact" priorityCount={4} items={[
    {id:"medicamento-agora",label:"Agora",icon:<Activity size={14}/>,iconClassName:"text-sky-300",},
    ...(hasRoutine?[{id:"medicamento-rotina",label:"Rotina",icon:<Clock size={14}/>,iconClassName:"text-cyan-300",}]:[]),
    {id:"medicamento-receita",label:"Receita",icon:<FileText size={14}/>,iconClassName:"text-sky-300",},
    {id:"medicamento-fornecimento",label:"Fornecimento",icon:<Package size={14}/>,iconClassName:"text-emerald-300",},
    ...(hasStock ? [{id:"medicamento-estoque", label:"Estoque", icon:<Package size={14}/>, iconClassName:"text-emerald-300"}] : []),
    ...(hasKnowledge?[{id:"medicamento-contexto-avancado",label:"Conhecimento e relações",icon:<Stethoscope size={14}/>,iconClassName:"text-sky-300"}]:[]),
    {id:"medicamento-rede",label:"Rede",icon:<Stethoscope size={14}/>,iconClassName:"text-teal-300",},
    ...(hasFinancial?[{id:"medicamento-financeiro",label:"Financeiro",icon:<DollarSign size={14}/>,iconClassName:"text-amber-300",}]:[]),
    ...(historyCount?[{id:"historico-aquisicoes",label:"Histórico",icon:<CalendarDays size={14}/>,iconClassName:"text-sky-300",badge:historyCount}]:[]),
  ]}/>;
}

export function MedicationListGroupNavigation({attention,stable,planned,sos,suspended,periods=0,elapsed=0}:{attention:number;stable:number;planned:number;sos:number;suspended:number;periods?:number;elapsed?:number}) {
  return <ClinicalSectionNav label="Grupos de medicamentos" items={[
    ...(attention?[{id:"medicamentos-atencao",label:"Atenção",icon:<AlertTriangle size={14}/>,iconClassName:"text-amber-300",badge:attention}]:[]),
    ...(stable?[{id:"medicamentos-em-dia",label:"Em dia",icon:<CheckCircle2 size={14}/>,iconClassName:"text-emerald-300",badge:stable}]:[]),
    ...(planned?[{id:"medicamentos-planejados",label:"Próximas",icon:<Calendar size={14}/>,iconClassName:"text-sky-300",badge:planned}]:[]),
    ...(periods?[{id:"medicamentos-periodos",label:"Por período",icon:<Calendar size={14}/>,iconClassName:"text-cyan-300",badge:periods}]:[]),
    ...(elapsed?[{id:"medicamentos-periodos-finalizados",label:"Períodos finalizados",icon:<CalendarDays size={14}/>,iconClassName:"text-ink-muted",badge:elapsed}]:[]),
    ...(sos?[{id:"medicamentos-sos",label:"SOS",icon:<Zap size={14}/>,iconClassName:"text-rose-300",badge:sos}]:[]),
    ...(suspended?[{id:"medicamentos-suspensos",label:"Encerrados",icon:<EyeOff size={14}/>,iconClassName:"text-amber-300",badge:suspended}]:[]),
  ]}/>;
}
