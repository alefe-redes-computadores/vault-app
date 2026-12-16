/** DC26: geometry is the real visual viewport, not an invented minimum. */
export function resolveModalViewport({layoutHeight,visualHeight,offsetTop=0,scale=1}:{layoutHeight:number;visualHeight?:number;offsetTop?:number;scale?:number}){
 const layout=Number.isFinite(layoutHeight)&&layoutHeight>0?layoutHeight:1;
 const raw=typeof visualHeight==="number"&&Number.isFinite(visualHeight)&&visualHeight>0?visualHeight:layout;
 const height=Math.max(1,Math.floor(raw));
 const top=Number.isFinite(offsetTop)?Math.max(0,Math.round(offsetTop)):0;
 const keyboardOpen=Number.isFinite(scale)&&Math.abs(scale-1)<=0.05&&layout-raw>120;
 return {height,top,keyboardOpen};
}
