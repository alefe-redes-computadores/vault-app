// contexts/PersonContext.tsx
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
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
  personsReady: boolean;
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

  const [activePersonId, setActivePersonId] =
    useState<string | null>(null);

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
  const persons = useMemo(() => personResult?.userId === user?.id ? personResult?.persons || [] : [], [personResult, user?.id]);
  const personsReady = Boolean(personResult && personResult.userId === (user?.id || null));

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

  // The owner-scoped live result already contains the selected person's color.
  // Do not read the same row again while hydrating an existing profile.
  const applyObservedColor = useCallback((personId: string | null) => {
    if (accountRef.current !== user?.id) return;
    const person = personId && personsReady ? persons.find(p => p.id === personId) : undefined;
    document.documentElement.style.setProperty("--person-accent", person?.color || "#38BDF8");
  }, [user?.id, personsReady, persons]);

  const applyPersonColor =
    useCallback(
      async (
        personId: string | null
      ) => {
        if (
          !personId ||
          !user?.id
        ) {
          document.documentElement.style.setProperty(
            "--person-accent",
            "#38BDF8"
          );

          return;
        }

        try {
          const person =
            await db.persons.get(
              personId
            );

          if (accountRef.current !== user.id) return;
          if (
            !person ||
            person.user_id !==
              user.id
          ) {
            document.documentElement.style.setProperty(
              "--person-accent",
              "#38BDF8"
            );

            return;
          }

          document.documentElement.style.setProperty(
            "--person-accent",
            person.color ||
              "#38BDF8"
          );
        } catch (error) {
          if (accountRef.current !== user?.id) return;
          console.error(
            "Erro ao aplicar cor da pessoa:",
            error
          );

          document.documentElement.style.setProperty(
            "--person-accent",
            "#38BDF8"
          );
        }
      },
      [user?.id]
    );

  // ==========================================================
  // CARREGAR PESSOA PADRÃO
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadDefaultPerson =
      async () => {
        if (!user?.id) {
          if (!cancelled) {
            setActivePersonId(
              null
            );

            setLoading(false);

            document.documentElement.style.setProperty(
              "--person-accent",
              "#38BDF8"
            );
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
          applyObservedColor(activePersonId);
          return;
        }
        setLoading(true);

        try {
          const defaultId =
            await settingsRepository.getDefaultPersonId(
              user.id
            );
          // The preference read may finish after account or snapshot changed.
          if (cancelled || accountRef.current !== user.id) return;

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

            applyObservedColor(defaultId);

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

            applyObservedColor(firstPerson.id);

            try {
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

          if (!cancelled) applyObservedColor(null);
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

          if (!cancelled) applyObservedColor(null);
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
    applyObservedColor,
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

          await applyPersonColor(
            personId
          );

          trigger("vibrate");

          showToast(
            `Pessoa alterada para ${person.name}`,
            "success"
          );
        } catch (error) {
          console.error(
            "Erro ao trocar pessoa:",
            error
          );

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
        applyPersonColor,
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
        personsReady,
        persons,
      }),
      [activePersonId, changePerson, loading, persons, personsReady, validPersonIds]
    );

  return (
    <PersonContext.Provider
      value={value}
    >
      {children}
    </PersonContext.Provider>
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