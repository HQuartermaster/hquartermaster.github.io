// Solve actual generated layouts, drive the ROM by key input and check restart.
const fs=require('node:fs'),assert=require('node:assert/strict');
const Chip8=require('./cpu.js');
const game=require('./programs/index.json').find(p=>p.title==='MAZE3D');
const cpu=new Chip8(fs.readFileSync(__dirname+'/programs/'+game.file));
const frame=()=>cpu.frame(game.ticks);
const dirs=[1,16,-1,-16];
const maps=new Set();
function tap(key){
  cpu.key(key,true);frame();cpu.key(key,false);frame();
}
frame();
assert.equal(cpu.mem[0xf78],0);
tap(1);
for(let j=0;j<60;j++)frame();
assert.equal(cpu.mem[0xe63],1);
let score=0;
for(let round=0;round<40;round++){
  const cells=cpu.mem.slice(0xf00);
  maps.add(cells.join(''));
  assert.equal(cpu.v[14],17);
  assert.equal(cells[120],2);
  assert.equal(cells.filter(v=>v===1).length,49);
  const routes=new Map([[17,[]]]);
  for(const [p,route] of routes){
    if(p===120)continue;
    dirs.forEach((d,i)=>{
      if(!cells[p+d]&&!routes.has(p+d)||p+d===120)
        routes.set(p+d,[...route,i]);
    });
  }
  assert.equal(routes.size,32);
  assert.ok(routes.has(120));
  tap(8); // Starting position is backed against the perimeter.
  assert.equal(cpu.v[14],17);
  let p=17;
  for(const facing of routes.get(120)){
    for(let i=0;i<3 && cpu.v[13]!==facing;i++)tap(9);
    assert.equal(cpu.v[13],facing);
    p+=dirs[facing];
    tap(5);
    assert.equal(cpu.v[14],p===120?17:p);
    assert.ok(cpu.screen.some(Boolean));
  }
  assert.ok(cpu.sound>0);
  const next=cpu.mem[0xe64]*100+cpu.mem[0xe65];
  assert.ok(next-score>=100&&next-score<=160);
  assert.equal(cpu.mem[0xe63],0);
  score=next;
}
assert.ok(maps.size>1);
console.log('40 successful exits and resets across',maps.size,'unique layouts');

