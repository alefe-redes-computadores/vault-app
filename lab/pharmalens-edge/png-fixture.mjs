import { deflateSync } from 'node:zlib';
import { digest } from './content.mjs';
export const id=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const original=Buffer.from([137,80,78,71,13,10,26,10]);
function chunk(kind,bytes){
 const core=Buffer.concat([Buffer.from(kind),Buffer.from(bytes)]);
 let crc=0xffffffff;
 for(const byte of core){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 const size=Buffer.alloc(4), checksum=Buffer.alloc(4);
 size.writeUInt32BE(bytes.length); checksum.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([size,core,checksum]);
}
const header=Buffer.from([0,0,0,1,0,0,0,1,8,0,0,0,0]);
export const bytes=Buffer.concat([original,chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.from([0,40]))),chunk('IEND',[])]);
export const sha256=await digest(bytes);
