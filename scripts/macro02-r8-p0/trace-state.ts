// Laboratory observer only: no row, UUID, value, timestamp or secret enters this store.
let current:Record<string,number>|null=null;
export function beginTrace(){if(current)throw Error('TRACE_ALREADY_RUNNING');current={};}
export function note(code:string,count=1){if(current&&/^[A-Z0-9_]+$/.test(code)&&Number.isSafeInteger(count)&&count>=0)current[code]=(current[code]??0)+count;}
export function gate(code:string,condition:boolean,material=true){if(material&&condition)note(code);return condition;}
export function endTrace(){const out=current??{};current=null;return out;}
