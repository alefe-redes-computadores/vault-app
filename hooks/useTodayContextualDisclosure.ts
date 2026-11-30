"use client";
import {useEffect,useRef} from "react";
type Input={userId?:string;personId?:string|null;day:string;ready:boolean;focus:string|null;retro:boolean;hasDoses:boolean;hasAgenda:boolean};
const areas=["doses","agenda","cuidado","diario","brain"] as const;
/** Presentation only: choose once for a ready person/day, then remember explicit manual choices.
 * Revalidation/sync never drives accordion toggles. */
export function useTodayContextualDisclosure(input:Input){
 const latest=useRef(input);latest.current=input;
 const initialized=useRef<{context:string;root:Element}|null>(null);
 const {userId,personId,day,ready,focus,retro}=input;
 useEffect(()=>{
  if(!userId||!personId||!ready)return;
  const root=document.querySelector("[data-today-areas]");if(!root)return;
  const items=areas.flatMap(area=>{const node=root.querySelector<HTMLDetailsElement>(`details#hoje-${area}`);return node?[{area,node}]:[];});
  if(!items.length)return;
  const prefix=`vault:ui360:today:${JSON.stringify([userId,personId,day])}:`;
  const context=JSON.stringify([userId,personId,day,focus,retro]);
  const current=latest.current;
  const target=items.find(x=>x.area===focus)?.area??(retro?"doses":current.hasDoses?"doses":current.hasAgenda?"agenda":null);
  const read=(key:string)=>{try{return sessionStorage.getItem(prefix+key);}catch{return null;}};
  const explicit=items.some(x=>read(x.area)!==null);
  if(initialized.current?.context!==context||initialized.current.root!==root){
   initialized.current={context,root};
   for(const {area,node} of items){
    const saved=read(area);
    node.open=(focus===area||retro&&area==="doses")?true:saved!==null?saved==="1":!explicit&&area===target;
   }
  }
  const rail=document.querySelector('[data-vault-ia20-p5="today-journey"]');
  const rememberJump=(event:Event)=>{const target=event.target instanceof Element?event.target.closest<HTMLElement>('[data-today-target]'):null;const item=items.find(x=>x.node.id===target?.dataset.todayTarget);if(item)try{sessionStorage.setItem(prefix+item.area,'1');}catch{}};
  rail?.addEventListener('click',rememberJump);
  const cleanups=items.map(({area,node})=>{
   const summary=node.querySelector<HTMLElement>(":scope > summary");
   const remember=(event:MouseEvent)=>{if(event.defaultPrevented)return;try{sessionStorage.setItem(prefix+area,node.open?"0":"1");}catch{}};
   summary?.addEventListener("click",remember);
   return ()=>summary?.removeEventListener("click",remember);
  });
  return ()=>{rail?.removeEventListener('click',rememberJump);cleanups.forEach(fn=>fn());};
 },[userId,personId,day,ready,focus,retro]);
}
