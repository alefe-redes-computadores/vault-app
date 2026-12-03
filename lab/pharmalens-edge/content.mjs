export const MAX_BYTES = 262_144;
export const digest = async bytes =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(byte=>byte.toString(16).padStart(2,'0')).join('');

export async function boundedBytes(stream, limit) {
  if (!stream) throw Error('empty body');
  const reader = stream.getReader();
  const data = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      if (length + value.length > limit) {
        await reader.cancel();
        throw Error('body exceeds limit');
      }
      data.set(value, length);
      length += value.length;
    }
    if (!length) throw Error('empty body');
    return data.subarray(0,length);
  } finally { reader.releaseLock(); }
}

const crcTable = Uint32Array.from({length:256},(_,n)=>{
  for(let bit=0;bit<8;bit++) n=(n>>>1)^((n&1)?0xedb88320:0);
  return n;
});
function crc32(bytes) {
  let crc=0xffffffff;
  for(const byte of bytes) crc=(crc>>>8)^crcTable[(crc^byte)&255];
  return (crc^0xffffffff)>>>0;
}

/** Pilot profile: metadata-free PNG, 8-bit grayscale, non-interlaced, no ancillary chunks. */
export async function validatePng(bytes) {
  const signature = [137,80,78,71,13,10,26,10];
  if (bytes.length < 57 || !signature.every((value,index)=>bytes[index]===value)) throw Error('invalid PNG');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let width, height, offset=8, count=0, ended=false;
  const compressed=[];
  while(offset+12<=bytes.length && count++<32) {
    const size=view.getUint32(offset), end=offset+12+size;
    if(end>bytes.length || crc32(bytes.subarray(offset+4,end-4))!==view.getUint32(end-4)) throw Error('invalid PNG chunk');
    const type=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
    const part=bytes.subarray(offset+8,end-4);
    if(count===1 && type==='IHDR' && size===13) {
      width=view.getUint32(offset+8);height=view.getUint32(offset+12);
      if(!width||!height||width>512||height>512||![8,0,0,0,0].every((v,i)=>part[8+i]===v)) throw Error('PNG profile denied');
    } else if(width && type==='IDAT' && size) {
      compressed.push(part);
    } else if(type==='IEND' && size===0 && end===bytes.length && compressed.length) {
      ended=true;
    } else throw Error('PNG ancillary data or malformed ordering');
    offset=end;
    if(ended) break;
  }
  if(!ended) throw Error('PNG incomplete');
  const expected=height*(width+1);
  const pixels=await boundedBytes(new Blob(compressed).stream().pipeThrough(new DecompressionStream('deflate')),expected);
  if(pixels.length!==expected) throw Error('PNG pixel size mismatch');
  for(let row=0;row<height;row++) if(pixels[row*(width+1)]>4) throw Error('PNG filter denied');
}
