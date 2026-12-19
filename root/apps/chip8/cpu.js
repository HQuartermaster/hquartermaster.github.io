// CHIP-8, modern SCHIP and XO-CHIP. Octo programs can override interpreter quirks.
const font = 'f0909090f02060202070f010f080f0f010f010f09090f01010f080f010f0f080f090f0f010204040f090f090f0f090f010f0f090f09090e090e090e0f0808080f0e0909090e0f080f080f0f080f08080';
class Chip8 {
  constructor(rom,options={}) {
    this.mode=options.mode||'CHIP-8';
    this.xo=this.mode==='XO-CHIP';
    this.extended=this.xo||this.mode==='SCHIP';
    const schip=this.mode==='SCHIP';
    this.clip=options.clip??schip;
    this.shiftX=options.shiftX??schip;
    this.jumpX=options.jumpX??schip;
    this.keepI=options.keepI??schip;
    this.flags=new Uint8Array(this.xo?16:8);
    if(options.flags)this.flags.set(options.flags.slice(0,this.flags.length));
    this.plane=1;
    this.pattern=new Uint8Array(16);
    this.pitch=64;
    this.halted=false;
    this.mem = new Uint8Array(this.xo?65536:4096);
    this.mem.set(font.match(/../g).map(h => parseInt(h,16)), 80);
    // Expand the 4x5 font to a 8x10 font, including A-F.
    for(let j=0;j<80;j++){
      let row=0;
      for(let k=0;k<4;k++)if(this.mem[80+j]&(128>>k))row|=192>>(2*k);
      this.mem[160+2*j]=this.mem[161+2*j]=row;
    }
    this.mem.set(rom,512);
    this.pc = 512;
    this.v = new Uint8Array(16);
    this.keys = new Uint8Array(16);
    this.resolution(false);
    this.stack = [];
    this.i = this.delay = this.sound = 0;
    this.wait = -1;
    this.dirty = true;
  }
  key(k,down) {
    if (down && !this.keys[k] && this.wait >= 0) {
      this.v[this.wait] = k;
      this.wait = -1;
    }
    this.keys[k] = +down;
  }
  frame(cycles) {
    if (this.delay) this.delay--;
    if (this.sound) this.sound--;
    while (cycles-- > 0 && this.wait < 0 && !this.halted) this.step();
  }
  resolution(high){
    this.width=high?128:64;
    this.height=this.width/2;
    this.screen=new Uint8Array(this.width*this.height);
    this.dirty=true;
  }
  scroll(dx,dy){
    const {width:w,height:h,screen,plane}=this;
    const old=screen.slice();
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const sx=x-dx,sy=y-dy,p=y*w+x;
      const src=sx>=0&&sy>=0&&sx<w&&sy<h?old[sy*w+sx]:0;
      screen[p]=(screen[p]&~plane)|(src&plane);
    }
    this.dirty=true;
  }
  draw(x,y,n) {
    const {width:w,height:h,screen}=this;
    const wide=!n&&this.extended, rows=wide?16:n;
    let ptr=this.i;
    x%=w;y%=h;
    this.v[15]=0;
    for(let bit=1;bit<=2;bit*=2){
      if(!(this.plane&bit))continue;
      for(let r=0;r<rows;r++)for(let j=0;j<=(wide?1:0);j++){
        const byte=this.mem[ptr++&(this.mem.length-1)];
        for(let k=0;k<8;k++)if(byte&(128>>k)){
          const col=x+j*8+k;
          if(this.clip&&(col>=w||y+r>=h))continue;
          const p=((y+r)%h)*w+col%w;
          if(screen[p]&bit)this.v[15]=1;
          screen[p]^=bit;
        }
      }
    }
    this.dirty=true;
  }
  skip(){
    const long=this.xo&&this.mem[this.pc]===0xf0&&this.mem[this.pc+1]===0;
    this.pc+=long?4:2;
  }
  step() {
    const {mem,v,pc} = this;
    if (pc>mem.length-2) throw Error('PC out of range');
    const op = mem[pc]*256+mem[pc+1], addr=op&4095, kk=op&255;
    const x=(op>>8)&15, y=(op>>4)&15, n=op&15, a=v[x], b=v[y];
    this.pc+=2;
    const invalid=()=>{throw Error('Invalid opcode '+op.toString(16))};
    switch (op>>12) {
      case 0:
        if(op===0xe0){for(let j=0;j<this.screen.length;j++)this.screen[j]&=~this.plane;this.dirty=true}
        else if(op===0xee) this.pc=this.stack.pop() ?? invalid();
        else if(!this.extended)invalid();
        else if(op===0xfd){this.halted=true;this.sound=0}
        else if(op===0xfe||op===0xff)this.resolution(op===0xff);
        else if(op===0xfb||op===0xfc)this.scroll(op===0xfb?4:-4,0);
        else if((op&0xfff0)===0xc0)this.scroll(0,n);
        else if(this.xo&&(op&0xfff0)===0xd0)this.scroll(0,-n);
        else invalid();
        break;
      case 1: this.pc=addr; break;
      case 2:
        if(this.stack.length>=16) throw Error('Stack overflow');
        this.stack.push(this.pc); this.pc=addr; break;
      case 3: if(a===kk)this.skip(); break;
      case 4: if(a!==kk)this.skip(); break;
      case 5:
        if(!n){if(a===b)this.skip();break}
        if(!this.xo||(n!==2&&n!==3))invalid();
        for(let j=0;j<=Math.abs(x-y);j++){
          const r=x+(x<=y?j:-j),ptr=(this.i+j)&65535;
          if(n===2)mem[ptr]=v[r];else v[r]=mem[ptr];
        }
        break;
      case 6: v[x]=kk; break;
      case 7: v[x]+=kk; break;
      case 8:
        switch(n){
          case 0: v[x]=b; break;
          case 1: v[x]|=b; break;
          case 2: v[x]&=b; break;
          case 3: v[x]^=b; break;
          case 4: v[x]=a+b; v[15]=+(a+b>255); break;
          case 5: v[x]=a-b; v[15]=+(a>=b); break;
          case 6: v[x]=(this.shiftX?a:b)>>1; v[15]=(this.shiftX?a:b)&1; break;
          case 7: v[x]=b-a; v[15]=+(b>=a); break;
          case 14: v[x]=(this.shiftX?a:b)<<1; v[15]=(this.shiftX?a:b)>>7; break;
          default: invalid();
        }
        break;
      case 9: if(n)invalid(); if(a!==b)this.skip(); break;
      case 10: this.i=addr; break;
      case 11: this.pc=addr+v[this.jumpX?x:0]; break;
      case 12: v[x]=(Math.random()*256)&kk; break;
      case 13: this.draw(a,b,n); break;
      case 14:
        if(kk!==158 && kk!==161)invalid();
        if(Boolean(this.keys[a&15])===(kk===158))this.skip();
        break;
      case 15:
        switch(kk){
          case 0:
            if(!this.xo||x||this.pc>65534)invalid();
            this.i=mem[this.pc]*256+mem[this.pc+1];this.pc+=2;break;
          case 1: if(!this.xo||x>3)invalid();this.plane=x;break;
          case 2:
            if(!this.xo||x)invalid();
            for(let j=0;j<16;j++)this.pattern[j]=mem[(this.i+j)&65535];
            break;
          case 0x3a: if(!this.xo)invalid();this.pitch=a;break;
          case 0x30: if(!this.extended)invalid();this.i=160+(a&15)*10;break;
          case 0x75: case 0x85:
            if(!this.extended||x>=this.flags.length)invalid();
            if(kk===0x75){this.flags.set(v.subarray(0,x+1));this.flagsChanged=true}
            else v.set(this.flags.subarray(0,x+1));
            break;
          case 7: v[x]=this.delay; break;
          case 10: this.wait=x; break;
          case 21: this.delay=a; break;
          case 24: this.sound=a; break;
          case 30: this.i=(this.i+a)&(mem.length-1); break;
          case 41: this.i=80+5*(a&15); break;
          case 51:
            mem[this.i]=a/100; mem[this.i+1]=(a/10|0)%10; mem[this.i+2]=a%10;
            break;
          case 85: case 101:
            for(let j=0;j<=x;j++){
              const ptr=(this.i+j)&(mem.length-1);
              if(kk===85)mem[ptr]=v[j]; else v[j]=mem[ptr];
            }
            if(!this.keepI)this.i=(this.i+x+1)&(mem.length-1);
            break;
          default: invalid();
        }
    }
  }
}
if(typeof module!=='undefined') module.exports=Chip8;
