const assert=require('node:assert/strict');
const fs=require('node:fs');
const Chip8=require('./cpu.js');
process.chdir(__dirname);
function run(...ops){
  const cpu=new Chip8(ops.flatMap(op=>[op>>8,op&255]));
  cpu.frame(ops.length);
  return cpu;
}
let chip=run(0x60fe,0x6103,0x8014);
assert.deepEqual([chip.v[0],chip.v[15]],[1,1]);
chip=run(0x60fe,0x6103,0x8105);
assert.deepEqual([chip.v[1],chip.v[15]],[5,0]);
chip=run(0x60ff,0xa300,0xf033);
assert.deepEqual([...chip.mem.slice(768,771)],[2,5,5]);
chip=run(0x2204,0x1208,0x6107,0x00ee);
assert.equal(chip.pc,520);
assert.equal(chip.v[1],7);
chip=run(0x603f,0x611f,0xa050,0xd015);
assert.equal(chip.screen[31*64],1);
chip.draw(63,31,5);
assert.equal(chip.v[15],1);
assert.ok(!chip.screen.some(Boolean));
chip=run(0x6003,0xf015,0xf018,0xf10a,0x6207);
chip.frame(10);
assert.deepEqual([chip.sound,chip.delay,chip.v[2]],[2,2,0]);
chip.key(12,true);
chip.frame(1);
assert.deepEqual([chip.v[1],chip.v[2]],[12,7]);
for(const p of require('./programs/index.json')){
  const cpu=new Chip8(fs.readFileSync('programs/'+p.file),p);
  let displayed=false;
  for(let i=0;i<3600;i++){
    const k=Math.floor(i/6)%16;
    if(i%6===0)cpu.key(k,true);
    if(i%6===4)cpu.key(k,false);
    cpu.frame(p.ticks);
    displayed ||= cpu.screen.some(Boolean);
  }
  assert.ok(displayed,p.title);
  console.log(p.title,'OK');
}

function machine(mode,...ops){
  return new Chip8(ops.flatMap(op=>[op>>8,op&255]),{mode});
}
const sc=machine('SCHIP',0x00ff,0xa300,0xd010,0x00fb,0x00c2,0x00fc,0x00fe,0x6009,0xf030,0xf075,0x6000,0xf085,0x00fd);
sc.mem[0x300]=128;sc.mem[0x31f]=1;
sc.frame(3);
assert.equal(sc.width,128);
assert.equal(sc.screen[15*128+15],1);
sc.frame(3);
assert.equal(sc.screen[2*128],1);
assert.equal(sc.screen[17*128+15],1);
sc.frame(7);
assert.equal(sc.width,64);
assert.equal(sc.v[0],9);
assert.ok(sc.mem[sc.i]);
assert.ok(sc.halted);
const xo=machine('XO-CHIP',0x3000,0xf000,0x1234,0xf000,0xfabc,0xf301,0xd011,0xf201,0x00c1,0x00d1,0x00e0,0xf101,0xd011);
xo.mem.set([192,128],0xfabc);
xo.frame(4);
assert.equal(xo.i,0xfabc);
assert.deepEqual([...xo.screen.slice(0,2)],[3,1]);
xo.frame(2);
assert.deepEqual([xo.screen[0],xo.screen[64]],[1,2]);
xo.step();assert.equal(xo.screen[0],3);
xo.step();assert.equal(xo.screen[0],1);
xo.frame(2);assert.equal(xo.v[15],1);
assert.equal(xo.screen[0],0);
const audioTest=machine('XO-CHIP',0x6001,0x6102,0x6203,0xa400,0x5202,0x5023,0xf002,0x6370,0xf33a,0xff75,0x6300,0xff85);
audioTest.frame(12);
assert.deepEqual([...audioTest.v.slice(0,4)],[3,2,1,112]);
assert.equal(audioTest.i,0x400);
assert.equal(audioTest.pitch,112);
audioTest.mem[0x400]=0;
assert.deepEqual([...audioTest.pattern.slice(0,3)],[3,2,1]);
console.log('SCHIP and XO-CHIP instruction checks OK');
