// components/PersonSelector.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ToastProvider";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { ChevronDown, Check, UserRound, Users, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { Person } from "@/lib/types";
import { getFamilyProfileM100, familyRelationLabelM100, VAULT_FAMILY_PROFILE_EVENT_M100 } from "@/lib/family/local-profile-m100";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useHapticFeedback } from "@/lib/haptics";

interface PersonSelectorProps {
  className?: string;
  mode?: "identity" | "action" | "compact";
}

export function PersonSelector({ className = "", mode = "identity" }: PersonSelectorProps) {
  const { trigger } = useHapticFeedback();
  const { user } = useAuth();
  const [, refreshFamily] = useState(0);
  useEffect(() => {
    const onChange = () => refreshFamily(value => value + 1);
    window.addEventListener(VAULT_FAMILY_PROFILE_EVENT_M100, onChange);
    window.addEventListener("storage", onChange);
    return () => { window.removeEventListener(VAULT_FAMILY_PROFILE_EVENT_M100, onChange); window.removeEventListener("storage", onChange); };
  }, []);
  const { activePersonId, changePerson } = useActivePersonId();
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();
  const selecting = useRef(false);
  const {showToast}=useToast();

  // M100: perfis de outras contas não entram no seletor global.
  const persons = useLiveQuery(
    () => user?.id ? db.persons.where("user_id").equals(user.id).toArray() : Promise.resolve([] as Person[]),
    [user?.id],
    [] as Person[]
  );

  const scopedPersons = user?.id ? persons.filter(p=>p.user_id===user.id && Boolean(p.id)) : [];
  const activePerson = scopedPersons.find((p) => p.id === activePersonId);

  useEffect(() => { setIsOpen(false); }, [user?.id]);
  const handleSelect = async (personId: string) => {
    if (selecting.current || !scopedPersons.some(p=>p.id===personId)) return;
    selecting.current=true;
    try { trigger("vibrate"); await changePerson(personId); setIsOpen(false); }
    catch { showToast("Não foi possível trocar a pessoa. Confira o perfil e tente novamente.", "error"); }
    finally { selecting.current=false; }
  };
  if (scopedPersons.length === 0) return null;

  const compact = mode === "compact";

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => {
          trigger("vibrate");
          setIsOpen((prev) => !prev);
        }}
        aria-label={compact ? `Trocar pessoa. ${activePerson?.name ?? "Selecionar perfil"}` : undefined}
        className={compact
          ? "flex min-h-14 w-full items-center gap-2.5 rounded-xl px-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
          : "flex min-h-11 items-center gap-2 rounded-full border border-surface-border/50 bg-surface-raised px-3 py-1.5 transition-all hover:border-ice/30 active:scale-95"}
        style={compact ? undefined : {
          borderColor: activePerson?.color ? `${activePerson.color}60` : undefined,
        }}
      >
        {compact ? (
          <>
            {activePerson?.avatar_url ? (
              <img src={activePerson.avatar_url} alt="" className="size-11 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-emerald-300/15 text-emerald-300">
                <UserRound size={21} aria-hidden="true" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink-primary">{activePerson?.name ?? "Selecionar perfil"}</span>
              {activePerson && <span className="flex items-center gap-1.5 text-[11px] text-ink-muted"><span className="size-1.5 rounded-full bg-emerald-300" aria-hidden="true" />Perfil ativo</span>}
            </span>
            <span className="text-xs font-medium text-ice">Trocar</span>
          </>
        ) : (
          <>
            {mode === "action" ? (
              <Users size={16} className="text-ice" />
            ) : activePerson?.avatar_url ? (
              <img src={activePerson.avatar_url} alt={activePerson.name} className="h-7 w-7 rounded-full border border-white/20 object-cover" />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: activePerson?.color || "#38BDF8" }}>
                {activePerson?.name?.charAt(0).toUpperCase() || "?"}
              </span>
            )}
            <span className="max-w-[100px] truncate text-sm font-medium text-ink-primary">
              {mode === "action" ? "Trocar pessoa" : activePerson?.name || "Selecionar"}
            </span>
          </>
        )}
        <ChevronDown size={16} className={`shrink-0 text-ink-muted transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      <BottomSheet isOpen={isOpen} onClose={()=>setIsOpen(false)} title="Pessoas" height="auto">
        <p className="mb-3 text-xs text-ink-muted">Selecione a pessoa para consultar os registros dela.</p>
        <div className="space-y-1">                {scopedPersons.map((person) => {
                  const isActive = activePersonId === person.id;
                  return (
                    <button
                      type="button"
                      key={person.id}
                      onClick={() => void handleSelect(person.id!)}
                      aria-pressed={isActive}
                      className="flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors active:scale-[0.98] hover:bg-ice/8"
                    >
                      {person.avatar_url ? (
                        <img
                          src={person.avatar_url}
                          alt=""
                          className="h-9 w-9 rounded-full object-cover border border-surface-border/50"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="h-9 w-9 shrink-0 rounded-full flex items-center justify-center text-sm font-bold text-white"
                          style={{ backgroundColor: person.color || "#38BDF8" }}
                        >
                          {person.name?.charAt(0).toUpperCase() || "?"}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink-primary">
                          {person.name}
                        </span>
                        {person.id && getFamilyProfileM100(user?.id ?? "", person.id).relation !== "nao_informado" && (
                          <span className="block truncate text-[10px] text-ice">
                            {familyRelationLabelM100(getFamilyProfileM100(user?.id ?? "", person.id).relation)} · neste aparelho
                          </span>
                        )}
                        {person.email && (
                          <span className="block truncate text-xs text-ink-muted">
                            {person.email}
                          </span>
                        )}
                      </div>
                      {isActive && <Check aria-hidden="true" size={16} className="text-ice shrink-0" />}
                    </button>
                  );
                })}
</div>
        <button type="button" onClick={()=>{setIsOpen(false);router.push("/pessoas/novo");}} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-ice/30 bg-ice/10 px-3 text-sm font-semibold text-ice"><UserPlus size={17}/>Cadastrar outra pessoa</button>
      </BottomSheet>
    </div>
  );
}
