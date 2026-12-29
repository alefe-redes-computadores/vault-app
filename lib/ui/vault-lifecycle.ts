/** LF06: shared, non-clinical device lifecycle. No account data, writer
 * authorization, notification dispatch, or polling is owned by this module.
 * The injectable ports let the existing gates verify resource ownership. */
export type VaultForegroundEvent=Readonly<{visible:boolean;resume:boolean}>;
type Remove=()=>void;
type NativeHandle={remove:()=>Promise<void>|void};
// A broken consumer must not prevent an unrelated subscriber from refreshing.
// Reports carry no payload, account, stack or other sensitive data.
function reportSubscriberFailure(report?:()=>void){try{report?.();}catch{/* Reporting never interrupts lifecycle. */}}
type ForegroundPorts={
  visible:()=>boolean;
  listen:(event:"focus"|"pageshow"|"visibilitychange",callback:()=>void)=>Remove;
  enqueue:(callback:()=>void)=>void;
  nativeActive?:(callback:()=>void)=>Promise<NativeHandle>|undefined;
  onSubscriberFailure?:()=>void;
};
export function createVaultForegroundHub(ports:ForegroundPorts){
  type Listener=(event:VaultForegroundEvent)=>void;
  const listeners=new Set<Listener>();
  let stop:Remove|undefined;
  function start(){
    let closed=false,queued=false,resumeRequested=false,nativeHandle:NativeHandle|undefined;
    const removeNative=(handle:NativeHandle)=>{
      try{void Promise.resolve(handle.remove()).catch(()=>{});}catch{/* The web lifecycle remains independent. */}
    };
    const publish=(resume:boolean)=>{
      if(closed)return;
      resumeRequested||=resume;
      if(queued)return;
      queued=true;
      ports.enqueue(()=>{
        queued=false;
        if(closed)return;
        const event={visible:ports.visible(),resume:resumeRequested};
        resumeRequested=false;
        for(const listener of [...listeners])if(listeners.has(listener)){
          try{listener(event);}catch{reportSubscriberFailure(ports.onSubscriberFailure);}
        }
      });
    };
    const cleanup=[
      ports.listen("focus",()=>publish(true)),
      ports.listen("pageshow",()=>publish(true)),
      ports.listen("visibilitychange",()=>publish(ports.visible())),
    ];
    try{
      void ports.nativeActive?.(()=>publish(true))?.then(handle=>{
        if(closed)removeNative(handle);else nativeHandle=handle;
      }).catch(()=>{/* Browser events remain available without the native bridge. */});
    }catch{/* A missing native bridge never blocks web recovery. */}
    return ()=>{
      closed=true;
      for(const remove of cleanup)remove();
      if(nativeHandle){removeNative(nativeHandle);nativeHandle=undefined;}
    };
  }
  return {
    subscribe(listener:Listener):Remove{
      // Each registration has its own lifetime, even if callbacks are identical.
      const entry:Listener=event=>listener(event);
      listeners.add(entry);
      if(listeners.size===1)stop=start();
      let subscribed=true;
      return ()=>{
        if(!subscribed)return;
        subscribed=false;listeners.delete(entry);
        if(!listeners.size){stop?.();stop=undefined;}
      };
    },
  };
}

type DayPorts={
  now:()=>Date;
  day:(now:Date)=>string;
  visible:()=>boolean;
  setTimer:(callback:()=>void,delay:number)=>number;
  clearTimer:(timer:number)=>void;
  subscribeForeground:(listener:(event:VaultForegroundEvent)=>void)=>Remove;
  onSubscriberFailure?:()=>void;
};
/** One civil-day timer, with the shortest explicitly requested check interval.
 * A hidden page has no active timer. Consumers keep their own last day. */
export function createVaultDayClock(ports:DayPorts){
  type Client={listener:(day:string)=>void;interval:number;last?:string};
  const clients=new Set<Client>();
  let timer:number|undefined,stopForeground:Remove|undefined,generation=0;
  const clear=()=>{if(timer!==undefined){ports.clearTimer(timer);timer=undefined;}};
  const refresh=()=>{
    const own=++generation;
    clear();
    if(!clients.size||!ports.visible())return;
    const now=ports.now(),day=ports.day(now);
    for(const client of [...clients])if(clients.has(client)&&client.last!==day){
      const previous=client.last;client.last=day;
      try{client.listener(day);}catch{
        // Retry only on the next real refresh, never start a separate loop.
        if(client.last===day)client.last=previous;
        reportSubscriberFailure(ports.onSubscriberFailure);
      }
    }
    if(own!==generation||!clients.size||!ports.visible())return;
    const midnight=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    const untilMidnight=Math.max(1,midnight.getTime()-now.getTime()+100);
    const interval=Math.min(...[...clients].map(client=>client.interval));
    timer=ports.setTimer(()=>{if(own===generation)refresh();},Math.min(interval,untilMidnight));
  };
  return {
    subscribe(listener:(day:string)=>void,clockCheckMs?:number):Remove{
      const interval=typeof clockCheckMs==="number"&&Number.isFinite(clockCheckMs)&&clockCheckMs>=1000?clockCheckMs:Infinity;
      const client:Client={listener,interval};
      clients.add(client);
      if(clients.size===1)stopForeground=ports.subscribeForeground(refresh);
      refresh();
      let subscribed=true;
      return ()=>{
        if(!subscribed)return;
        subscribed=false;clients.delete(client);
        if(!clients.size){++generation;clear();stopForeground?.();stopForeground=undefined;}else refresh();
      };
    },
  };
}
