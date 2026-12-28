// Generate a periodic combustion field offline. Each octave rises a whole
// number of wavelengths per loop. No per-pixel work in the game loop.
const {deflateSync,crc32}=require('node:zlib');
const w=128,h=192,n=8;
const data=Buffer.alloc((w*n*4+1)*h*n);
const sat=x=>Math.min(1,Math.max(0,x));
const smooth=x=>x*x*(3-2*x);
const mix=(a,b,t)=>a+(b-a)*t;
const field=Array.from({length:64*16},(_,i)=>Math.sin(i*43.765)*9361%1);
function noise(x,y){
  const u=Math.floor(x),v=Math.floor(y);
  const a=smooth(x-u),b=smooth(y-v);
  const sample=(x,y)=>field[(x&63)+64*(y&15)];
  return mix(mix(sample(u,v),sample(u+1,v),a),mix(sample(u,v+1),sample(u+1,v+1),a),b);
}
for(let f=0;f<64;f++){
  const t=f/64;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=(i-64)/34,y=(156-j)/98;
    const a=noise(3*x,5*y-16*t);
    const b=noise(7*x+a,11*y-32*t);
    const c=noise(13*x+b,19*y-64*t);
    const d=noise(x+32,4*y-16*t);
    const drift=x-.22*y-(.16+.38*y)*d-.13*a;
    const core=1-Math.abs(drift)*1.32-y*1.1 + .33*a+.24*b+.13*c+.18*d;
    const taper=smooth(sat((y+.08)*9)) * smooth(sat((1.17-y)*6));
    const hot=sat(core*1.45)*smooth(sat((y+.065)*10));
    const ember=Math.exp(-x*x*2-y*y*170)*(.65+.25*b+.17*c);
    const glow=Math.exp(-x*x*1.8-6*(y-.22)**2)*(.51+.12*d);
    const smoke=sat(.47+.25*a+.2*b+.1*c-.56*Math.abs(drift))*
      smooth(sat((y-.4)*2))*sat((1.56-y)*2)*.38;
    const alpha=Math.max(ember,glow,smoke,smooth(sat((core+.08)*4))*taper)
      *sat((1.85-Math.abs(x))*6)*sat((y+.355)*8);
    const k=(Math.floor(f/n)*h+j)*(w*n*4+1)+1+4*((f%n)*w+i);
    const ash=smoke/(smoke+glow+hot+.001);
    data[k]=mix(255,154,ash);
    data[k+1]=mix(61+194*sat(.99*hot+.28*ember),148,ash);
    data[k+2]=mix(5+175*hot**3,142,ash);
    data[k+3]=255*sat(alpha);
  }
}
function int(i){const a=Buffer.alloc(4);a.writeUInt32BE(i);return a}
function chunk(type,bytes){
  const body=Buffer.concat([Buffer.from(type),bytes]);
  return Buffer.concat([int(bytes.length),body,int(crc32(body))]);
}
require('node:fs').writeFileSync('public/island/flame.png',Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  chunk('IHDR',Buffer.concat([int(w*n),int(h*n),Buffer.from([8,6,0,0,0])])),
  chunk('IDAT',deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))
]));
