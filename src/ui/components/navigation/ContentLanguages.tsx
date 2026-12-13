"use client";
import { createContext, useContext, useEffect, useMemo, useState, type Dispatch, type SetStateAction, type ReactNode } from "react";
import type { TranslationRef } from "@notion-site/contracts";
import { usePathname } from "@/i18n/navigation";
type Availability = {owner:string;locales:string[];translations:TranslationRef[]} | null;
const ContentLanguagesContext=createContext<{value:Availability;setValue:Dispatch<SetStateAction<Availability>>}>({value:null,setValue:()=>{}});
export function ContentLanguagesProvider({children}:{children:ReactNode}){
  const [value,setValue]=useState<Availability>(null);const state=useMemo(()=>({value,setValue}),[value]);
  return <ContentLanguagesContext.Provider value={state}>{children}</ContentLanguagesContext.Provider>;
}
export function ContentLanguageAvailability({locales,translations=[]}:{locales:string[];translations?:TranslationRef[]}){
  const {setValue}=useContext(ContentLanguagesContext);const owner=usePathname();
  const localeKey=locales.join(","),translationKey=JSON.stringify(translations);
  useEffect(()=>{setValue({owner,locales:localeKey.split(","),translations:JSON.parse(translationKey)});return()=>setValue(previous=>previous?.owner===owner?null:previous);},[owner,localeKey,translationKey,setValue]);
  return null;
}
export function useContentAvailability(){const {value}=useContext(ContentLanguagesContext);const owner=usePathname();return value?.owner===owner?value:null;}
export const useContentLanguages=()=>useContentAvailability()?.locales||null;
