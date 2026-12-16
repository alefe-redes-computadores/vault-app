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
  const [selection,setSelection]=useState<{ownerId:string;id:string}|null>(null);
  const activePersonId=selection&&selection.ownerId===ownerId?selection.id:null;
  const setActivePersonId=useCallback((id:string|null)=>{
    if(accountRef.current!==user?.id)return;
    setSelection(id&&ownerId?{ownerId,id}:null);
  },[ownerId,user?.id]);

  const [loading, setLoading] =
    useState(true);

  // ==========================================================
  // PESSOAS DO USUÁRIO ATUAL
  // ==========================================================

  const personResult = useLiveQuery(
    async () => {
      if (!user?.id) {
        return { userId: null, persons: [] };
      }

      const persons = await db.persons.where("user_id").equals(user.id).toArray();
      return { userId: user.id, persons };
    },
    [user?.id]
  );
  const personsReady=Boolean(personResult&&personResult.userId===ownerId);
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
    const current=()=>!cancelled&&accountRef.current===user?.id;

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
            if (!cancelled) {
              setActivePersonId(
                firstPerson.id
              );
            }

            try {
              if(!current())return;
              await settingsRepository.setDefaultPersonId(
                user.id,
                firstPerson.id,
                {explicit:false}
              );
            } catch (
              persistError
            ) {
              console.error(
                "Erro ao salvar pessoa padrão automática:",
                persistError
              );
            }

            return;
          }

          if (!cancelled) {
            setActivePersonId(
              null
            );
          }


        } catch (error) {
          console.error(
            "Erro ao carregar pessoa padrão:",
            error
          );

          if (!cancelled) {
            setActivePersonId(
              null
            );
          }


        } finally {
          if (!cancelled) {
            setLoading(false);
          }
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
          const person =
            await db.persons.get(
              personId
            );

          if (!person) {
            throw new Error(
              "Pessoa não encontrada."
            );
          }

          if (
            person.user_id !==
            user.id
          ) {
            throw new Error(
              "Acesso negado."
            );
          }

          // A successful switch must be durable before consumers change scope.
          // Persistence failure stays on the previous profile and reaches the
          // existing error path rather than showing a false success.
          if(accountRef.current!==user.id)throw Error("Conta alterada durante a seleção.");
          await settingsRepository.setDefaultPersonId(
            user.id,
            personId
          );
          if(accountRef.current!==user.id)throw Error("Conta alterada durante a seleção.");
          setActivePersonId(
            personId
          );

          trigger("vibrate");

          showToast(
            `Pessoa alterada para ${person.name}`,
            "success"
          );
        } catch (error) {
          if(accountRef.current!==user?.id)throw error;
          console.error("Erro ao trocar pessoa.");

          trigger("error");

          showToast(
            "Não foi possível alterar a pessoa.",
            "error"
          );

          throw error;
        }
      },
      [
        user?.id,
        setActivePersonId,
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