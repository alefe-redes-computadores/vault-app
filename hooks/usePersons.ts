"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import {usePersonDirectory} from "@/contexts/PersonDirectoryContext";
import type { Person } from "@/lib/types";

const EMPTY:Person[]=[];
type PersonListResult={ownerId:string|null;persons:Person[]};
type PersonResult={ownerId:string|null;id:string|undefined;person:Person|undefined};

/** Reuse the authenticated shell's current directory. A standalone surface
 * still has its original indexed local fallback, fenced by account and ID.
 */
export function usePersons():Person[]{
 const {user}=useAuth(),ownerId=user?.id??null;
 const directory=usePersonDirectory();
 const hasDirectory=directory!==null;
 const fallback=useLiveQuery<PersonListResult>(async()=>{
  if(hasDirectory||!ownerId)return {ownerId,persons:EMPTY};
  return {ownerId,persons:await db.persons.where("user_id").equals(ownerId).toArray()};
 },[ownerId,hasDirectory]);
 if(!ownerId)return EMPTY;
 if(directory)return directory.ready&&directory.ownerId===ownerId?directory.persons:EMPTY;
 return fallback?.ownerId===ownerId?fallback.persons:EMPTY;
}
export function usePerson(id?:string):Person|undefined{
 const {user}=useAuth(),ownerId=user?.id??null;
 const directory=usePersonDirectory(),hasDirectory=directory!==null;
 const fallback=useLiveQuery<PersonResult>(async()=>{
  if(hasDirectory||!ownerId||!id)return {ownerId,id,person:undefined};
  const person=await db.persons.get(id);
  return {ownerId,id,person:person?.user_id===ownerId?person:undefined};
 },[id,ownerId,hasDirectory]);
 if(!ownerId||!id)return undefined;
 const person=directory?(directory.ready&&directory.ownerId===ownerId?directory.persons.find(row=>row.id===id):undefined)
  :fallback?.ownerId===ownerId&&fallback.id===id?fallback.person:undefined;
 return person?.user_id===ownerId&&person.id===id?person:undefined;
}
