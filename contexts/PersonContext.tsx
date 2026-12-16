// contexts/PersonContext.tsx
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { db } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import { settingsRepository } from "@/lib/repositories/settings";
import { useHapticFeedback } from "@/lib/haptics";
import { useToast } from "@/components/ToastProvider";
import type {Person} from "@/lib/types";
import {createPersonSelectionLease} from "@/lib/preferences/person-selection-lease";
import {PersonDirectoryContext,type PersonDirectorySnapshot} from "./PersonDirectoryContext";
const EMPTY_PERSONS:Person[]=[];

interface PersonContextPerson {
  id?: string;
  name: string;
  email?: string | null;
  avatar_url?: string | null;
  color?: string | null;
}

interface PersonContextType {
  activePersonId: string | null;
  changePerson: (id: string) => Promise<void>;
  loading: boolean;
  persons: PersonContextPerson[];
}

const PersonContext =
  createContext<PersonContextType | undefined>(
    undefined
  );

export function PersonProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const accountRef=useRef(user?.id);
  accountRef.current=user?.id;
  const { trigger } = useHapticFeedback();
  const { showToast } = useToast();

  const ownerId=user?.id??null;
  const selectionLease=useMemo(()=>createPersonSelectionLease(),[ownerId]);
  const leaseRef=useRef(selectionLease);leaseRef.current=selectionLease;
  const mounted=useRef(false);
  useLayoutEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const isCurrentLease=useCallback(()=>mounted.current&&leaseRef.current===selectionLease&&accountRef.current===user?.id,[selectionLease,user?.id]);
  const [settledRevision,setSettledRevision]=useState(0);
  const [selection,setSelection]=useState<{ownerId:string;id:string;lease:typeof selectionLease}|null>(null);
  const activePersonId=selection&&selection.ownerId===ownerId&&selection.lease===selectionLease?selection.id:null;
  const setActivePersonId=useCallback((id:string|null)=>{
    if(!isCurrentLease())return;
    setSelection(id&&ownerId?{ownerId,id,lease:selectionLease}:null);
  },[ownerId,selectionLease,isCurrentLease]);

  const [loading, setLoading] =
    useState(true);

  // ==========================================================
  // PESSOAS DO USUÁRIO ATUAL
  // ==========================================================

  const personResult = useLiveQuery(
    async () => {
      if (!user?.id) {
        return { userId: null, lease:selectionLease, persons: [] };
      }

      const persons = await db.persons.where("user_id").equals(user.id).toArray();
      return { userId: user.id, lease:selectionLease, persons };
    },
    [user?.id,selectionLease]
  );
  const personsReady=Boolean(personResult&&personResult.userId===ownerId&&personResult.lease===selectionLease);
  const persons=useMemo(()=>ownerId&&personsReady?personResult!.persons.filter(person=>person.user_id===ownerId):EMPTY_PERSONS,[personResult,ownerId,personsReady]);
  const directory=useMemo<PersonDirectorySnapshot>(()=>({ownerId,ready:personsReady,persons}),[ownerId,personsReady,persons]);

  // ==========================================================
  // IDS VÁLIDOS
  // ==========================================================

  const validPersonIds = useMemo(() => {
    return new Set(
      persons
        .map((person) => person.id)
        .filter(
          (id): id is string =>
            Boolean(id)
        )
    );
  }, [persons]);

  // ==========================================================
  // APLICAR COR
  // ==========================================================

  // The same scoped directory already contains the accent. No second Dexie
  // read or late asynchronous completion can repaint another person's shell.
  const accent=persons.find(person=>person.id===activePersonId)?.color||"#38BDF8";
  useLayoutEffect(()=>{document.documentElement.style.setProperty("--person-accent",accent);},[accent]);

  // ==========================================================
  // CARREGAR PESSOA PADRÃO
  // ==========================================================

  useEffect(() => {
    let cancelled = false;
    const current=selectionLease.bootstrap(()=>!cancelled&&isCurrentLease());

    const loadDefaultPerson =
      async () => {
        if (!user?.id) {
          if (!cancelled) {
            setActivePersonId(
              null
            );

            setLoading(false);


          }

          return;
        }

        // V120: refreshes of a valid profile must not unmount the app.
        if (!personsReady) {
          setLoading(true);
          return;
        }
        if (activePersonId && validPersonIds.has(activePersonId)) {
          setLoading(false);
          return;
        }
        if(!current())return;
        setLoading(true);

        try {
          if(!current())return;
          const defaultId =
            await settingsRepository.getDefaultPersonId(
              user.id
            );

          if(!current())return;
          if (
            defaultId &&
            validPersonIds.has(
              defaultId
            )
          ) {
            if (!cancelled) {
              setActivePersonId(
                defaultId
              );
            }

            return;
          }

          const firstPerson =
            persons.find(
              (person) =>
                Boolean(
                  person.id
                )
            );

          if (
            firstPerson?.id
          ) {
            try {
              if(!current())return;
              await settingsRepository.setDefaultPersonId(
                user.id,
                firstPerson.id,
                {explicit:false,assertCurrent:()=>{if(!current())throw Error("Seleção alterada.");}}
              );
            } catch {
              // Automatic fallback is not an explicit preference receipt.
              // A valid local person remains available if bootstrap persistence fails.
            }
            if(current())setActivePersonId(firstPerson.id);
            return;
          }

          if (!cancelled) {
            setActivePersonId(
              null
            );
          }


        } catch {
          if(current())setActivePersonId(null);
        } finally {
          if(current())setLoading(false);
        }
      };

    void loadDefaultPerson();

    return () => {
      cancelled = true;
    };
  }, [
    user?.id,
    persons,
    validPersonIds,
    personsReady,
    activePersonId,
    setActivePersonId,
    selectionLease,isCurrentLease,settledRevision,
  ]);

  // ==========================================================
  // TROCAR PESSOA
  // ==========================================================

  const changePerson =
    useCallback(
      async (
        personId: string
      ) => {
        if (
          !personId ||
          !user?.id
        ) {
          throw new Error(
            "Pessoa ou usuário inválido."
          );
        }

        try {
          await selectionLease.enqueue(isCurrentLease,async(guard,isLatest)=>{
            try{
              guard();
              const person=await db.persons.get(personId);
              guard();
              if(!person||person.user_id!==user.id)throw Error("Pessoa fora da conta ativa.");
              // Serial invocation order; publish each durable selection, never
              // an older asynchronous completion after a newer committed one.
              await settingsRepository.setDefaultPersonId(user.id,personId,{assertCurrent:guard});
              guard();
              setActivePersonId(personId);
              setLoading(false);
              if(isLatest()){
                trigger("vibrate");
                showToast(`Pessoa alterada para ${person.name}`,"success");
              }
            }catch(error){
              if(isLatest()){
                trigger("error");
                showToast("Não foi possível alterar a pessoa.","error");
              }
              throw error;
            }
          });
        }finally{
          if(isCurrentLease()&&selectionLease.idle())setSettledRevision(value=>value+1);
        }
      },
      [
        user?.id,
        setActivePersonId,
        selectionLease,isCurrentLease,
        trigger,
        showToast,
      ]
    );

  // ==========================================================
  // CONTEXT
  // ==========================================================

  const value =
    useMemo<PersonContextType>(
      () => ({
        activePersonId:personsReady&&activePersonId&&validPersonIds.has(activePersonId)?activePersonId:null,
        changePerson,
        loading: loading || !personsReady || Boolean(activePersonId && !validPersonIds.has(activePersonId)),
        persons,
      }),
      [activePersonId, changePerson, loading, persons, personsReady, validPersonIds]
    );

  return (
    <PersonDirectoryContext.Provider value={directory}>
      <PersonContext.Provider value={value}>
        {children}
      </PersonContext.Provider>
    </PersonDirectoryContext.Provider>
  );
}

export function useActivePersonId() {
  const context =
    useContext(PersonContext);

  if (!context) {
    throw new Error(
      "useActivePersonId deve ser usado dentro de PersonProvider"
    );
  }

  return context;
}