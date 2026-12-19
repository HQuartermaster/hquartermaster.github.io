// MAZE3D | CHIP-8 assembler and projection tables. Run with node maze3d.cjs.
// All carving, intersection testing, controls and drawing run on the CHIP-8.
const fs=require('node:fs');
const path=require('node:path');
const rom=[], labels={}, links=[];
const pc=()=>0x200+rom.length;
const mark=name=>{labels[name]=pc()};
const emit=(...ops)=>ops.forEach(op=>rom.push(op>>8,op&255));
function ref(op,name){links.push([rom.length,op,name]);emit(op)}
const jump=n=>ref(0x1000,n), call=n=>ref(0x2000,n), index=n=>ref(0xa000,n);
const MAP=0xf00, STACK=0xe80;
const map=r=>emit(0xa000|MAP,0xf01e|(r<<8));
const addI=r=>emit(0xf01e|(r<<8));
const load=(r,v)=>emit(0x6000|r<<8|v);
const mov=(x,y)=>emit(0x8000|x<<8|y<<4);
const add=(x,y)=>emit(0x8004|x<<8|y<<4);
const inc=(x,v)=>emit(0x7000|x<<8|(v&255));
const mask=(r,v)=>{load(0,v);emit(0x8002|r<<8)};
function clearCell(r){map(r);emit(0x6000,0xf055)}

// Draw symmetrical pairs of tiles from the middle out. Any keypad key
// skips the reveal, otherwise play begins after the title has settled.
emit(0x00e0);
for(const col of [3,4,2,5,1,6,0,7]){
  load(2,col*8);load(3,0);
  index('title'+col);
  for(const rows of [12,12,8]){
    emit(0xd230|rows);inc(3,rows);load(4,rows);addI(4);
  }
  if(col===3||col===1||col===7)emit(0x6004,0xf018);
  load(0,col===7?95:6);call('pause');emit(0x3100);jump('new');
}
jump('new');
mark('pause');emit(0xf015);
mark('pauseLoop');load(1,13);
mark('scan');inc(1,-1);emit(0xe1a1);jump('skipIntro');
emit(0x3100);jump('scan');emit(0xf007,0x3000);jump('pauseLoop');emit(0x00ee);
mark('skipIntro');
// Unwind the pause call before skipping to play.
emit(0x6000,0xf018,0xf015,0x6101,0x00ee);


// 9x9 map with a 16-byte stride. Padding stays zero and serves as a guard
// around the odd-coordinate rooms during the two-cell neighbor probes.
mark('new');
emit(0x6200,0x6001);
mark('fill');
map(2);emit(0x6001,0xf055,0x7201,0x8320);mask(3,15);
emit(0x4309,0x7207,0x3290);jump('fill');
emit(0x6211,0x6300);clearCell(2);
mark('room');
emit(0xc403,0x6504);
mark('try');
// Probe the next room in a random cyclic ordering.
index('steps');addI(4);emit(0xf065,0x8720,0x8704,0x8870,0x8704);
map(7);emit(0xf065,0x4001);jump('carve');
inc(4,1);mask(4,3);emit(0x75ff,0x3500);jump('try');
emit(0x4300);jump('ready');
emit(0x73ff,0xa000|STACK,0xf31e,0xf065,0x8200);jump('room');
mark('carve');
emit(0xa000|STACK,0xf31e,0x8020,0xf055,0x7301);
clearCell(8);clearCell(7);mov(2,7);jump('room');

mark('ready');
emit(0x6000,0x6100,0xae62,0xf155,0x603c,0xf015,0x610c,0xae66,0xf155);
// Exit is the only opening in the perimeter. Spawn facing a corridor.
emit(0xaf78,0x6002,0xf055,0x6e11,0x6d00,0xaf12,0xf065,0x3000,0x6d01);
mark('render');
index('steps');addI(13);emit(0xf165,0x8c00,0x8b10,0x00e0,0x6a00);
// Cast mirrored pairs from the center outwards. VE=position, VD=heading,
// VC=forward step, VB=right step, VA=ray number, V9=screen column.
mark('pair');
emit(0x6800,0x88b5);call('ray');
emit(0x88b0);call('ray');
emit(0x7a01,0x3a20);jump('pair');

// E62..E67 = minutes, seconds, hundreds, remainder, last DT, repeat delay.
// The timer counts down from 60. Key repeat uses its own counter.
call('hud');
mark('idle');
emit(0xae66,0xf165,0x8200,0xf007,0x9020);jump('poll');
emit(0x4100);jump('saveTick');inc(1,-1);
mark('saveTick');emit(0xae66,0xf155,0x3000);jump('poll');
emit(0x603c,0xf015,0xae66,0xf055);
call('hud'); // XOR off the previous digits
emit(0xae62,0xf165,0x7101,0x313c);jump('writeTime');
emit(0x6100,0x7001,0x3064);jump('writeTime');emit(0x6063,0x613b);
mark('writeTime');emit(0xae62,0xf155);call('hud');
mark('poll');


for(const [key,label] of [[5,'forward'],[8,'back'],[7,'left'],[9,'right']]){
  load(2,key);emit(0xe2a1);jump(label);
}
emit(0x6000,0xae67,0xf055);jump('idle');
for(const [label,delta] of [['left',-1],['right',1]]){
  mark(label);accept();inc(13,delta);mask(13,3);jump('render');
}
mark('back');load(3,0);emit(0x83c5);jump('walk');
mark('forward');mov(3,12);
mark('walk');accept();add(3,14);map(3);emit(0xf065,0x4001);jump('bump');
mov(14,3);emit(0x3002);jump('render');
// 100 points per exit and one extra per unused second in the first minute.
mark('escape');
emit(0xae62,0xf365,0x7201,0x3000);jump('score');
emit(0x643c,0x8415,0x8344,0x8430,0x6564,0x8455,0x3f01);jump('score');
emit(0x8340,0x7201);
mark('score');emit(0x4200);jump('cap');emit(0x42ff);jump('cap');jump('bank');
mark('cap');emit(0x62fe,0x6363);
mark('bank');emit(0xae62,0xf355,0x600a,0xf018);jump('new');
function accept(){
  emit(0xae67,0xf065,0x3000);jump('idle');emit(0x600c,0xae67,0xf055);
}
mark('bump');emit(0x6002,0xf018);jump('idle');

// A clock and a trophy flank the top row. Draw two or three digits via BCD.
mark('hud');
load(9,0);load(8,0);index('clock');emit(0xd895);
load(8,15);index('colon');emit(0xd895);
load(8,37);index('cup');emit(0xd895);
for(const [offset,x,count] of [[0,7,2],[1,17,2],[2,44,3],[3,56,2]]){
  emit(0xae62+offset,0xf065,0xae68,0xf033,0xae68,0xf265);
  load(8,x);
  for(let r=3-count;r<3;r++){
    mov(5,r);emit(0x855e,0x855e);add(5,r);index('digits');addI(5);
    emit(0xd895);inc(8,4);
  }
}
emit(0x00ee);


// Each ray owns up to 16 sorted grid crossing events. Bit 7 chooses
// lateral vs forward. Bits 6/5 encode edge and masonry detail, low nibble
// is the projected half-height at this perpendicular distance.
mark('ray');
mov(7,14);load(6,0);
mark('cross');
index('rays');mov(2,10);emit(0x822e,0x822e,0x822e);
addI(2);addI(2);addI(6);
emit(0xf065,0x8500,0x805e,0x3f00);jump('side');
add(7,12);jump('test');
mark('side');add(7,8);
mark('test');
map(7);emit(0xf065,0x4001);jump('hit');
emit(0x4002);jump('open');
inc(6,1);jump('cross');
mark('open');load(4,0);jump('outline');
mark('hit');
mov(4,5);mask(4,15);
// Detect a depth jump between adjacent rays on the same half of the
// screen. Cap the nearer surface with a vertical edge at doorways.
mark('outline');
emit(0xae60,0x6920); // temporary midpoint, rebuild X from lateral step
emit(0x98b0);jump('rightHalf');
emit(0x691f,0x89a5,0xae61);jump('previous');
mark('rightHalf');add(9,10);
mark('previous');
emit(0xf065,0x8300,0x8040,0xae60,0x58b0,0xae61,0xf055);
emit(0x4a00);jump('texture');
emit(0x8230,0x8245,0x3f01);jump('nearer');
emit(0x4200);jump('texture');emit(0x4201);jump('texture');
mov(4,3);jump('forceEdge');
mark('nearer');emit(0x8240,0x8235);
emit(0x3201);jump('forceEdge');
mark('texture');emit(0x4400);jump('floor');
jump('strip');
mark('forceEdge');load(5,64);jump('strip');
mark('material');
// Select a vertical 24-pixel texture strip for the wall.
mov(3,5);mask(3,64);emit(0x3300);jump('edge');
mov(3,5);mask(3,32);emit(0x3300);jump('brick');
emit(0x805e,0x3f00);jump('shade');
index('faceData');emit(0x00ee);
for(const name of ['edge','brick','shade']){
  mark(name);index(name+'Data');emit(0x00ee);
}
mark('strip');
// Draw solid caps and repeat a variable-height texture around the horizon.
// Patch two DxyN instructions to avoid storing a sprite for each wall height.
emit(0x6213,0x8245,0x8340,0x73ff);
emit(0x4300);jump('caps');
emit(0x60d9,0x6120,0x8131);
// Save the texture base by building the opcodes before choosing a material.
jump('paint');
mark('caps');
index('pixel');emit(0xd921,0x6212,0x8244,0xd921);jump('floor');
mark('paint');
index('upper');emit(0xf155);index('lower');emit(0xf155);
call('material');
emit(0x7201,0x630d,0x8345,0xf31e);
mark('upper');emit(0xd921);
emit(0x6213,0x8340,0x73ff,0xf31e);
mark('lower');emit(0xd921);
emit(0x6213,0x8245);jump('caps');


mark('floor');
// Clip the perspective grid at the foot of the wall. Patch the length of
// a standard DxyN sprite so only the visible part is XORed onto the screen.
load(1,16);emit(0x8145,0x4100);jump('done');

emit(0x6020,0x8015,0x8200,0x60d9,0x6320,0x8131);
index('drawGrid');emit(0xf155);
index('grid');mov(3,10);emit(0x833e,0x833e,0x833e);addI(3);addI(3);
mov(3,2);inc(3,-19);addI(3);
mark('drawGrid');emit(0xd921);
mark('done');emit(0x00ee);

mark('steps');rom.push(1,16,255,240,1);
mark('rays');
const focal=29, eye=6.5;
for(let a=0;a<32;a++){
  const slope=(a+.5)/focal;
  let forward=.5, lateral=.5;
  for(let n=0;n<16;n++){
    const side=lateral/slope<forward;
    const z=side?lateral/slope:forward;
    const u=(side?z:z*slope)+.5, f=u-Math.floor(u);
    const h=Math.max(1,Math.min(12,Math.round(eye/z)));
    const scale=side?focal*lateral/(z*z):focal/z;
    const panel=!side && h>=5 && Math.abs(f*4-Math.round(f*4))*scale/4<.52;
    const edge=panel || Math.min(f,1-f)*scale<.49 || (side && a===28);
    const brick=side && a%2===0;
    rom.push(h|(side?128:0)|(edge?64:brick?32:0));
    if(side)lateral++;else forward++;
  }
}
mark('grid');
for(let a=0;a<32;a++)for(let y=0;y<16;y++){
  const spacing=(y+.5)*focal/(5*eye);
  // Estimate the projected width of sloped lines to keep diagonals connected.
  const k=Math.floor((a+.5)/spacing)+.5;
  const line=Math.abs(a+.5-k*spacing)<Math.max(.62,k*focal/(10*eye));
  rom.push(y>0&&((y>3&&line)||[1,3,5,8,12].includes(y))?128:0);
}
for(const style of ['face','edge','brick','shade']){
  mark(style+'Data');
  for(let y=-12;y<12;y++){
    const lit=(style==='face' && y!==0) ||
      (style==='shade' && (y&1)===0) ||
      (style==='brick' && (y&1)===1);
    rom.push(lit?128:0);
  }
}
mark('pixel');rom.push(128);
mark('clock');rom.push(112,168,184,136,112);
mark('cup');rom.push(248,248,112,32,112);
mark('colon');rom.push(0,128,0,128,0);
mark('digits');
for(const digit of ['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717']){
  for(const bit of digit)rom.push(Number(bit)<<5);
}
// Pixel art for the title card. The tunnel converges behind the wordmark.
const art=Array.from({length:32},()=>Array(64).fill(0));
for(let y=0;y<8;y++)for(let x=0;x<64;x++){
  const d=Math.abs(x-31.5);
  if([0,4,7].includes(y)||Math.abs(d-3.5*(9-y))<1.6||Math.abs(d-1.55*(9-y))<.8){
    art[y][x]=1;art[31-y][x]=1;
  }
}
const letters=[
 ['10001','11011','11111','10101','10001','10001','10001'],
 ['01110','11011','11011','11111','11011','11011','11011'],
 ['11111','00011','00110','01100','11000','11000','11111'],
 ['11111','11000','11000','11110','11000','11000','11111'],
 ['11110','00011','00011','01110','00011','00011','11110'],
 ['11110','11011','11011','11011','11011','11011','11110']
];
letters.forEach((rows,i)=>rows.forEach((row,y)=>[...row].forEach((b,x)=>{
  if(b==='1')for(let j=0;j<(x===4?1:2);j++)art[10+y][i*11+x*2+j]=1;
})));
const mini={F:'74744',I:'72227',N:'57775',D:'65556',T:'72222',H:'55755',E:'74647',X:'55255'};
[...'FIND THE EXIT'].forEach((l,x)=>{
  if(l===' ')return;
  [...mini[l]].forEach((r,y)=>{for(let j=0;j<3;j++)if(r&(4>>j))art[18+y][7+x*4+j]=1});
});
for(let i=0;i<8;i++){
  mark('title'+i);
  for(const row of art)rom.push(parseInt(row.slice(i*8,i*8+8).join(''),2));
}


for(const [at,op,name] of links){
  if(!labels[name])throw Error(name);
  rom[at]=(op|labels[name])>>8;rom[at+1]=labels[name]&255;
}
if(pc()>0xe60)throw Error('Program overlaps stack: '+pc().toString(16));
fs.writeFileSync(path.join(__dirname,'programs','MAZE3D.ch8'),Buffer.from(rom));
console.log('MAZE3D',rom.length,'bytes');
module.exports={rom,labels};




