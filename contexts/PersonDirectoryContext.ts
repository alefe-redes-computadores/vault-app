"use client";
import {createContext,useContext} from "react";
import type {Person} from "@/lib/types";
export type PersonDirectorySnapshot={ownerId:string|null;ready:boolean;persons:Person[]};
export const PersonDirectoryContext=createContext<PersonDirectorySnapshot|null>(null);
export function usePersonDirectory(){return useContext(PersonDirectoryContext);}
