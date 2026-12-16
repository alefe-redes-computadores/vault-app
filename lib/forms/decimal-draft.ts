/** DC24: explicit decimal intent, independent of browser number coercion.
 * No inferred zero, grouping separators, exponent syntax or silent rounding.
 * Domain-specific limits and unit validation remain with the writer. */
export type DecimalDraft =
 | {state:"empty"}
 | {state:"invalid";reason:"syntax"|"precision"}
 | {state:"valid";value:number;display:string};

function canonicalDecimal(text:string):string{
 const [whole="",fraction=""]=text.replace(",",".").split(".");
 const left=whole.replace(/^0+(?=\d)/,"")||"0";
 const right=fraction.replace(/0+$/,"");
 return left+(right?"."+right:"");
}
function expandDecimal(value:number):string{
 const text=String(value);
 if(!text.includes("e"))return canonicalDecimal(text);
 const [coefficient,exponent]=text.split("e");
 const [whole,fraction=""]=coefficient.split(".");
 const digits=whole+fraction,index=whole.length+Number(exponent);
 return canonicalDecimal(index<=0?"0."+"0".repeat(-index)+digits:index>=digits.length?digits+"0".repeat(index-digits.length):digits.slice(0,index)+"."+digits.slice(index));
}
export function parseNonnegativeDecimal(raw:string):DecimalDraft{
 const text=raw.trim();
 if(!text)return {state:"empty"};
 if(!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(text))return {state:"invalid",reason:"syntax"};
 const canonical=canonicalDecimal(text),value=Number(canonical);
 if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER||expandDecimal(value)!==canonical)return {state:"invalid",reason:"precision"};
 return {state:"valid",value,display:canonical.replace(".",",")};
}
