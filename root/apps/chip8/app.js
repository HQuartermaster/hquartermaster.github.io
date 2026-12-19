const $=s=>document.querySelector(s);
const surface=document.createElement('canvas');
surface.width=384; surface.height=240;
const c=surface.getContext('2d');
const bright='#85ff99', dim='#45ba6b';
let programs=[], selected=0, cpu, powered=true, dirty=true, error='', audio, gain;
let render=()=>{}, last=0, accumulator=0;
const bindings='1234QWERASDFZXCV';
const codes='123C456D789EA0BF';
const held=new Map();
const keyMotion=new WeakMap();

// Five columns per glyph, low bit at the top.
const glyphs={};
'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!/-._:<>'.split('').forEach((ch,i)=>{
  glyphs[ch]=(`7e0909097e 7f49494936 3e41414122 7f4141221c 7f49494941 7f09090901
  3e4149497a 7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f020c027f
  7f0408107f 3e4141413e 7f09090906 3e4151215e 7f09192946 2649494932 01017f0101
  3f4040403f 1f2040201f 7f2018207f 6314081463 0304780403 6151494543
  3e5149453e 00427f4000 6251494946 2241494936 1814127f10 2745454539 3e49494932
  0171090503 3649494936 264949493e 00005f0000 6010080403 0808080808 0060600000
  4040404040 0036360000 0814224100 0041221408`).split(/\s+/)[i].match(/../g).map(h=>parseInt(h,16));
});
function label(str,x,y,color=bright,s=2){
  c.fillStyle=color;
  for(const ch of str.toUpperCase()){
    glyphs[ch]?.forEach((bits,u)=>{
      for(let j=0;j<7;j++)if(bits>>j&1)c.fillRect(x+u*s,y+j*s,s,s);
    });
    x+=6*s;
  }
}
function menu(){
  dirty=true;
  c.clearRect(0,0,384,240);
  label('PROGRAM LIBRARY',53,22);
  c.fillStyle=bright;
  c.fillRect(24,21,10,4);c.fillRect(24,24,21,13);
  c.clearRect(26,26,17,2);
  const num=n=>String(n).padStart(2,'0');
  label(num(programs.length)+' ROMS',278,22,dim);
  c.fillStyle=dim;
  for(const y of [46,196])for(let x=24;x<360;x+=6)c.fillRect(x,y,4,1);
  const start=Math.max(0,selected-5);
  programs.slice(start,start+6).forEach((p,i)=>{
    const y=58+23*i, active=start+i===selected;
    if(active){c.fillStyle=bright;c.fillRect(21,y-4,342,21)}
    const ink=active?'#000':bright;
    label(active?'>':' ',27,y,ink);
    label(p.title.slice(0,18),47,y,ink);
    label((p.mode||'CHIP-8').padStart(7),267,y,active?ink:dim);
  });
  if(error){c.clearRect(0,50,384,145);label(error,28,100)}
  else if(!programs.length)label('LOADING...',28,100);
  c.fillStyle=dim;
  for(let j=0;j<2;j++){
    const x=34+j*16;
    c.fillRect(x,208,2,13);
    for(let k=0;k<4;k++)c.fillRect(x-k*2,j?219-2*k:208+2*k,2+4*k,2);
  }
  label('SELECT',65,208,dim);
  label('ENTER',209,208);
  label('RUN',297,208,dim);
  document.querySelectorAll('[data-mode]').forEach(el=>el.classList.toggle('lit',el.dataset.mode===(programs[selected]?.mode||'CHIP-8')));
  $('[role=status]').textContent=error||programs[selected]?.title||'Loading';
}
// Keep the last lit time independent of the CPU's XOR framebuffer.
// Bridge one missing refresh, then let moving sprites fade in about 70 ms.
const lastLit=new Float64Array(8192);
const lastColor=new Uint8Array(8192), inks=["#000","#45bc65","#228338","#85ff99"];
let fading=false;
function drawGame(t){
  c.clearRect(0,0,384,240);
  c.fillStyle=bright;
  fading=false;
  const scale=352/cpu.width;
  cpu.screen.forEach((on,i)=>{
    const age=t-lastLit[i];
    if(!on && age>85)return;
    if(!on)fading=true;
    c.globalAlpha=on?1:Math.exp(-Math.max(0,age-18)/17);
    if(cpu.xo)c.fillStyle=inks[on||lastColor[i]];
    const x=i%cpu.width,y=Math.floor(i/cpu.width);
    const l=Math.floor(x*scale),top=Math.floor(y*scale);
    c.fillRect(16+l,32+top,Math.floor((x+1)*scale)-l,Math.floor((y+1)*scale)-top);
  });
  c.globalAlpha=1;
  cpu.dirty=false;dirty=true;
}
// Each note has its own envelope, so a new attack can overlap a quiet tail.
let voice;
function sound(on){
  if(!gain)return;
  const now=audio.currentTime;
  const patterned=on && cpu?.xo && cpu.pattern.some(Boolean);
  const key=patterned?cpu.pattern.join(','):'soft';
  if(voice&&(!on||voice.key!==key)){
    const release=voice.patterned ? .012 : .11;
    voice.level.gain.cancelAndHoldAtTime(now);
    voice.level.gain.setTargetAtTime(0,now,release);
    for(const node of voice.nodes)node.stop(now+release*6);
    voice=null;
  }
  if(!on)return;
  if(!voice){
    const level=audio.createGain();
    level.connect(gain);
    level.gain.setValueAtTime(0,now);
    const nodes=[];
    if(patterned){
      // Preserve XO's original sample sequence, pitch and timing.
      const buffer=audio.createBuffer(1,128,8000);
      const samples=buffer.getChannelData(0);
      for(let i=0;i<128;i++)samples[i]=cpu.pattern[i>>3]&(128>>(i&7))?1:-1;
      const src=audio.createBufferSource();
      src.buffer=buffer;src.loop=true;src.connect(level);
      nodes.push(src);
      level.gain.linearRampToValueAtTime(.095,now+.006);
    }else{
      // A quiet open fifth with a soft octave partial and a rounded attack.
      for(const [hz,weight] of [[220,.76],[330,.28],[440,.12]]){
        const osc=audio.createOscillator(),mix=audio.createGain();
        osc.type='sine';osc.frequency.value=hz;mix.gain.value=weight;
        osc.connect(mix).connect(level);nodes.push(osc);
      }
      level.gain.linearRampToValueAtTime(.16,now+.014);
      level.gain.setTargetAtTime(.065,now+.014,.18);
    }
    for(const node of nodes)node.start(now);
    voice={key,patterned,level,nodes};
  }
  if(patterned)voice.nodes[0].playbackRate.value=.5*2**((cpu.pitch-64)/48);
}
function unlock(){
  if(!window.AudioContext)return;
  if(!audio){
    audio=new AudioContext();
    const low=audio.createBiquadFilter(),dc=audio.createBiquadFilter();
    low.type='lowpass';low.frequency.value=2400;low.Q.value=.3;
    dc.type='highpass';dc.frequency.value=35;
    gain=audio.createGain();gain.gain.value=.8;
    gain.connect(dc).connect(low).connect(audio.destination);
  }
  if(audio.state==='suspended')audio.resume();
}

// Excite a few damped resonances with a short noise transient. The stem
// snaps first and then the key bottoms out. The return hits a lighter stop.
const keySamples=new Map();
function keyClick(button,up=false){
  if(!audio||!gain)return;
  const name=button.dataset.key;
  const keycap=name==='Power'?0.73:name==='Enter'||name==='Escape' ? .84 : 1;
  if(!keySamples.has(up)){
    const rate=audio.sampleRate;
    const buffer=audio.createBuffer(1,Math.ceil(rate*.095),rate);
    const data=buffer.getChannelData(0);
    function contact(start,amount,modes){
      let low=0;
      for(let i=Math.round(start*rate);i<data.length;i++){
        const t=i/rate-start;
        if(t<0)continue;
        low+=.4*(Math.random()*2-1-low);
        let x=.42*low*Math.exp(-t*620);
        for(const [hz,decay,level] of modes){
          x+=level*Math.exp(-t*decay)*Math.sin(2*Math.PI*hz*t);
        }
        data[i]+=.48*amount*x*Math.min(1,t*9000);
      }
    }
    if(up){
      contact(0,.62,[[980,170,.23],[2250,330,.19],[3680,540,.13]]);
      contact(.003,.26,[[575,125,.24],[1810,250,.16]]);
    }else{
      contact(0,.56,[[1630,240,.18],[3200,510,.34]]);
      contact(.006,1,[[287,87,.14],[521,120,.19],[1240,210,.13],[2360,310,.12]]);
      contact(.010,.24,[[493,88,.16],[1990,450,.21]]);
    }
    keySamples.set(up,buffer);
  }
  const node=audio.createBufferSource();
  node.buffer=keySamples.get(up);
  node.playbackRate.value=keycap*(.95+(name.charCodeAt(0)%7)*.014+Math.random()*.032);
  node.connect(gain);
  const start=keyMotion.get(button)?.audioStart||0;
  if(!up)keyMotion.get(button).audioStart=audio.currentTime;
  node.start(up?Math.max(audio.currentTime,start+.035):audio.currentTime);
}

function action(key){
  if(key==='Import'&&powered){sound(false);$('#romFile').click();return}
  if(key==='Power'){
    powered=!powered;
    document.body.classList.toggle('off',!powered);
    $('[data-key=Power]').setAttribute('aria-pressed',powered);
    selected=0;cpu=null;sound(false);menu();return;
  }
  if(!powered||!programs.length)return;
  if(key==='Escape'){cpu=null;error='';sound(false);menu();return}
  if(cpu)return;
  if(key==='Enter'){
    const p=programs[selected];
    cpu=new Chip8(p.bytes,p);
    error='';
    $('[role=status]').textContent=programs[selected].title+' running';
    accumulator=0;last=performance.now();lastLit.fill(-Infinity);drawGame(last);
  }else if(key==='ArrowUp'||key==='ArrowDown'){
    selected=(selected+programs.length+(key==='ArrowUp'?-1:1))%programs.length;
    menu();
  }
}
function press(id,button){
  if(held.has(id))return;
  unlock();
  held.set(id,button);
  clearTimeout(keyMotion.get(button)?.timer);
  keyMotion.set(button,{start:performance.now()});
  keyClick(button);
  button.classList.add('on');
  const key=button.dataset.key;
  if(key.length===1)cpu?.key(parseInt(key,16),true);
  else action(key);
}
function release(id){
  const button=held.get(id);held.delete(id);
  if(!button||[...held.values()].includes(button))return;
  // Keep short taps visible without extending the emulated keypress.
  keyClick(button,true);
  const motion=keyMotion.get(button);
  const remaining=110-(performance.now()-motion.start);
  const lift=()=>button.classList.remove('on');
  if(remaining>0)motion.timer=setTimeout(lift,remaining);
  else lift();
  if(button.dataset.key.length===1)cpu?.key(parseInt(button.dataset.key,16),false);
}
for(let i=0;i<16;i++){
  const button=document.createElement('button');
  button.dataset.key=codes[i];
  button.innerHTML=codes[i]+'<small>'+bindings[i]+'</small>';
  $('#keys').append(button);
}
document.querySelectorAll('main button').forEach(button=>{
  button.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();button.setPointerCapture(e.pointerId);press(e.pointerId,button);
  };
  button.onlostpointercapture=button.onpointercancel=button.onpointerup=e=>release(e.pointerId);
  button.onclick=e=>{if(!e.detail){press('click',button);release('click')}};
});
window.onkeydown=e=>{
  if(dialog.open||e.ctrlKey||e.metaKey||e.altKey)return;
  const idx=bindings.indexOf(e.code.replace(/^(Key|Digit)/,''));
  const key=idx>=0?codes[idx]:e.key;
  const button=[...document.querySelectorAll('button')].find(b=>b.dataset.key===key);
  if(!button||idx<0&&key.length===1)return;
  e.preventDefault();
  if(!e.repeat)press(e.code,button);
  else if(key.startsWith('Arrow'))action(key);
};
window.onkeyup=e=>release(e.code);
window.onblur=()=>{for(const id of held.keys())release(id);sound(false)};
document.onvisibilitychange=()=>{last=performance.now();if(document.hidden)sound(false)};
function loop(t){
  if(powered&&!dialog.open){
    if(cpu){
      accumulator+=Math.max(0,Math.min(t-last,100));
      try{
        let sounded=false;
        while(accumulator>=1000/60){
          cpu.frame(programs[selected].ticks||12);
          sounded ||= cpu.sound>0;
          accumulator-=1000/60;
          // Record every simulated refresh even if several run in a single RAF.
          const tick=t-accumulator;
          if(cpu.screen!==previousScreen){
            previousScreen=cpu.screen;lastLit.fill(-Infinity);
          }
          for(let j=0;j<cpu.screen.length;j++)if(cpu.screen[j]){
            lastLit[j]=tick;lastColor[j]=cpu.screen[j];
          }
          if(cpu.flagsChanged){
            const p=programs[selected];p.flags=Array.from(cpu.flags);cpu.flagsChanged=false;
            try{localStorage.setItem(flagKey(p),JSON.stringify(p.flags))}catch{}
          }
          if(cpu.halted){action('Escape');break}
        }
        if(cpu&&(cpu.dirty||fading))drawGame(t);
        sound(cpu && (sounded||cpu.sound>0) && !document.hidden);
      }catch(e){console.error(e);cpu=null;sound(false);error='ROM ERROR - ESC';menu()}
    }
    render(t,dirty);dirty=false;
  }
  last=t;requestAnimationFrame(loop);
}
async function load(){
  if(location.protocol==='file:'){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.onload=resolve;script.onerror=reject;script.src='offline.js';document.head.append(script);
    });
    return window.offline.map(p=>({...p,bytes:Uint8Array.from(atob(p.data),ch=>ch.charCodeAt(0))}));
  }
  const list=await (await fetch('programs/index.json')).json();
  return Promise.all(list.map(async p=>{
    const res=await fetch('programs/'+p.file);
    if(!res.ok)throw Error(p.file);
    const bytes=new Uint8Array(await res.arrayBuffer());
    if(!bytes.length||bytes.length>(p.mode==='XO-CHIP'?65024:3584))throw Error(p.file);
    return {...p,bytes};
  }));
}
function wear(){
  const tile=document.createElement('canvas');tile.width=tile.height=510;
  const g=tile.getContext('2d'),img=g.createImageData(510,510);
  for(let j=0;j<img.data.length;j+=4){
    const v=Math.random()*255;
    img.data.set([v,v,v,65],j);
  }
  g.putImageData(img,0,0);
  for(let i=0;i<260;i++){
    const x=Math.random()*510,y=Math.random()*510;
    g.fillStyle=i%4?'#130c0390':'#fff6';
    for(let j=0;j<12;j++){
      g.fillRect(x+Math.random()*10,y+Math.random()*5,Math.random()*1.9,Math.random()*1.7);
    }
  }
  document.body.style.setProperty('--wear','url('+tile.toDataURL()+')');
}
let previousScreen;
const dialog=$('dialog');
const storeKey='chip8.localROMs.v1';
const flagKey=p=>'chip8.flags.'+(p.local?'user.':'builtin.')+p.file;
function localGames(){
  try{return JSON.parse(localStorage.getItem(storeKey)||'[]')}catch{return []}
}
function unpack(p){return {...p,bytes:Uint8Array.from(atob(p.data),ch=>ch.charCodeAt(0))}}
const picker=$('#romFile');
const titleField=$('#romTitle'), modeField=$('#mode'), ticks=$('#ticks');
modeField.onchange=()=>{ticks.value={'CHIP-8':15,'SCHIP':100,'XO-CHIP':1000}[modeField.value]};
picker.onchange=()=>{
  const file=picker.files[0];if(!file)return;
  $('#filename').textContent=file.name+' · '+file.size+' bytes';
  titleField.value=file.name.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9 !._/:-]/g,' ').trim().slice(0,18)||'MY GAME';
  modeField.value=file.size>3584?'XO-CHIP':/\.sc8$/i.test(file.name)?'SCHIP':'CHIP-8';
  modeField.onchange();
  const ok=/\.(ch8|sc8)$/i.test(file.name)&&file.size>=2&&file.size<=65024;
  $('#save').disabled=!ok;
  $('#message').textContent=ok?'Saved in this browser only. Choose the mode your ROM needs.':'Choose a .ch8 or .sc8 file between 2 and 65,024 bytes.';
  dialog.showModal();
};
$('#cancel').onclick=()=>dialog.close();
dialog.onclose=()=>{picker.value='';last=performance.now()};
$('form').onsubmit=async e=>{
  e.preventDefault();
  const file=picker.files[0],mode=modeField.value,title=titleField.value.trim();
  if(!title){$('#message').textContent='Enter a name.';return}
  if(file.size>3584&&mode!=='XO-CHIP'){$('#message').textContent='This size requires XO-CHIP.';return}
  $('#save').disabled=true;
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!dialog.open)return;
    let data='';
    for(const b of bytes)data+=String.fromCharCode(b);
    const p={title,mode,ticks:Number(ticks.value),local:true,file:Date.now()+'.'+file.name,data:btoa(data)};
    localStorage.setItem(storeKey,JSON.stringify([...localGames(),p]));
    sound(false);cpu=null;error='';selected=programs.push({...p,bytes})-1;
    dialog.close();menu();
  }catch{$('#message').textContent='Could not save the ROM. Check browser storage permissions and free space.'}
  finally{$('#save').disabled=false}
};
wear();menu();
load().then(list=>{programs=list;
  for(const p of localGames())try{programs.push(unpack(p))}catch{}
  for(const p of programs)try{p.flags=JSON.parse(localStorage.getItem(flagKey(p))||'[]')}catch{}
  if(!programs.length)error='NO PROGRAMS';menu()})
.catch(e=>{console.error(e);error='LOAD ERROR';menu()});
crt($('#screen'),surface).then(fn=>{render=fn;requestAnimationFrame(loop)});




