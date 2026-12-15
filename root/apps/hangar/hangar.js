import * as T from 'three'
export function hangar(scene,cfg){
 const group=new T.Group();scene.add(group);group.position.y=-2.19
 const wall=cfg.width/2,H=cfg.height,back=cfg.depth/2,front=-46
 const overhead=new T.Group();group.add(overhead)
 const mats=new Map(),unit=new T.BoxGeometry(),batch=new Map()
 function box(x,y,z,w,h,d,c,lit=false,rot=0){
  const k=c+'_'+lit
  if(!mats.has(k))mats.set(k,lit?new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(c===0xe7f8ff?2.25:1.37)}):new T.MeshStandardMaterial({color:c,roughness:.68,metalness:.24}))
  const m=mats.get(k),obj=new T.Object3D();obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.z=rot;obj.updateMatrix()
  if(y>H-2 && z>front && z<32){let obj=new T.Mesh(unit,m);obj.position.copy(new T.Vector3(x,y,z));obj.scale.set(w,h,d);overhead.add(obj);return}
  if(!batch.has(m))batch.set(m,[])
  batch.get(m).push(obj.matrix)
 }
 const sky=new T.Mesh(new T.SphereGeometry(390,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p;
 void main(){vec3 d=normalize(p);float h=max(0.,d.y);
 vec3 color=mix(vec3(1.,.32,.094),vec3(.59,.19,.25),smoothstep(.0,.16,h));
 color=mix(color,vec3(.045,.068,.19),smoothstep(.09,.45,h));
 color+=vec3(1.,.34,.13)*pow(max(0.,dot(d,normalize(vec3(-.81,.06,-1.)))),38.);
 gl_FragColor=vec4(color,1.);
 #include <colorspace_fragment>
 }`}))
 scene.add(sky);scene.fog=new T.FogExp2(0x475878,.004)
 const glow=document.createElement('canvas');glow.width=glow.height=128
 const ctx=glow.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [u,a] of [[0,1],[.09,.72],[.22,.28],[.5,.075],[1,0]])g.addColorStop(u,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,128,128);const map=new T.CanvasTexture(glow)
 function halo(x,y,z,c,r,opacity=.8){
  const sp=new T.Sprite(new T.SpriteMaterial({color:c,map,transparent:true,depthWrite:false,blending:T.AdditiveBlending,opacity}));sp.position.set(x,y,z);sp.scale.setScalar(r);group.add(sp);return sp
 }
 for(let i=0;i<16;i++)box(0,.016,-7.5-i*2.45,.12,.009,1.18,0xdca248)
 const shade=document.createElement('canvas');shade.width=shade.height=256
 const sc=shade.getContext('2d'),fade=sc.createRadialGradient(128,128,0,128,128,128)
 fade.addColorStop(0,'rgba(1,6,14,.96)');fade.addColorStop(.36,'rgba(1,6,14,.69)');fade.addColorStop(1,'rgba(1,6,14,0)');sc.fillStyle=fade;sc.fillRect(0,0,256,256)
 const shadowTex=new T.CanvasTexture(shade)
 function shadeAt(x,z,w,d,a){
  const obj=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:a}))
  obj.rotation.x=-Math.PI/2;obj.position.set(x,.004,z);group.add(obj);return obj
 }
 shadeAt(0,0,18,5.7,.72);shadeAt(-2.8,0,7,11,.57)
 const contacts=[]
 const concrete=document.createElement('canvas');concrete.width=concrete.height=1024
 const ct=concrete.getContext('2d'),im=ct.createImageData(1024,1024)
 let seed=234;function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
 for(let i=0;i<im.data.length;i+=4){let k=113+rnd()*21;im.data.set([k,k+5,k+10,255],i)}
 ct.putImageData(im,0,0);ct.fillStyle='#464f59';ct.fillRect(0,0,2,1024);ct.fillRect(0,0,1024,2)
 const tex=new T.CanvasTexture(concrete);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(10,13);tex.anisotropy=8
 const ground=new T.Mesh(new T.PlaneGeometry(64,78),new T.MeshStandardMaterial({map:tex,color:0x536881,metalness:.28,roughness:.72}))
 ground.rotation.x=-Math.PI/2;ground.position.z=-7;ground.receiveShadow=true;group.add(ground)
 box(0,-.12,-73,360,.2,220,0x253246)
 const yellow=0xffb235,steel=0x384c69,navy=0x132039,white=0xe7f8ff
 for(const s of [-1,1]){
  box(0,.009,s*6.4,19,.012,.125,yellow)
  box(s*9.5,.009,0,.125,.012,12.85,yellow)
  for(let i=0;i<7;i++)box(s*9.15,.018,i*2-6,.58,.01,.08,0xced8de)
  for(let i=0;i<5;i++)box(s*(9.9+i*.48),.014,0,.25,.01,1.1,yellow)
  for(let z=-44;z<31;z+=2){
   box(s*(wall-.23),H/2,z,.13,H,.14,0x536070)
   box(s*(wall-.29),5.4,z, .1,2.4,1.7,0x405874)
  }
  box(s*wall,H/2,-7,.3,H,78,navy)
  for(let z=-45;z<=31;z+=5){
   box(s*(wall-.36),H/2,z,.75,H,.48,steel)
   box(s*(wall-.82),2,z,.25,4,.65,0xd5872b)
   box(s*(wall-.9),8,z+2,.2,.14,3.5,0x5092b9,true)
   box(s*(wall-1),11,z,1,1,1,steel)
   box(s*(wall-3),H-2.2,z,.48,6,.5,steel,false,s*-.8)
  }
  box(s*wall*.5,H-.4,front,wall,.7,.8,steel)
  for(let i=0;i<7;i++){
   const z=-42+i*11
   box(s*28,6,z,1,12,1.5,navy)
   box(s*28,2,z,1.15,4,1.65,yellow)
   box(s*25,11,z,9,.7,1.5,navy,false,s*.75)
   box(s*27.44,7,z,.12,4,.28,0x448bad,true)
  }
  const edge=cfg.opening/2
  box(s*(wall+edge)/2,H/2,front,wall-edge,H,1,steel)
  box(s*edge,H/2,front,.7,H,1.6,navy)
  box(s*edge,2,front+.87,.68,4,.1,yellow)
  box(s*(edge-.4),H*.53,front+.7,.16,H*.46,.12,white,true)
  for(let j=0;j<14;j++)box(s*(edge+1+j*1.18),H/2,front+.6,.1,H,.22,navy)
 }
 for(let x=-30;x<31;x+=5){
  box(x,8,back,.54,16,1,steel);box(x+2.5,8.4,back-.66,3.9,.12,.2,white,true)
  box(x+2.5,5.7,back-.4,4.4,2,.1,0x50667b)
 }
 box(0,H/2,back+.5,64,H,.5,navy)
 box(0,H-1.6,front,64,3.2,.9,navy)
 for(let i=-15;i<=15;i+=5){box(i,H-3,front+.51,3.5,.12,.2,white,true);halo(i,H-3,front+.75,0x91cfff,4)}
 for(let z=-45;z<31;z+=6){
  box(0,H-.5,z,64,.6,.55,steel)
  for(let x=-25;x<=25;x+=10)box(x,H-.85,z,6,.08,.32,white,true)
 }
 for(let i=0;i<22;i++){
  let x=i*8-92,h=1+rnd()*6
  box(x,h/2,-118,8,h,13,0x536175)
  for(let j=0;j<4;j++)box(x+j*1.7-3,h*.66,-111,.94,.36,.1,rnd()>.4?0xffd294:0x99c8ed,true)
 }
 for(let i=-12;i<13;i++){
  for(let z of [-51,-66,-85]){
   let x=i*5,co=z===-51?0x53aeff:0xffba60
   box(x,.14,z,.12,.22,.12,co,true);halo(x,.25,z,co,1.7)
  }
  box(i*9,.006,-58,4,.01,.27,white)
 }
 for(let x of [-48,-5,8,30]){
  box(x,5,-68,.19,10,.19,navy);box(x,10,-68,2,.5,.28,steel)
  for(let j=-1;j<=1;j++){box(x+j*.56,10,-67.8,.44,.34,.12,white,true);halo(x+j*.56,10,-67.5,0xffedd0,3)}
 }
 const tx=-13,tz=-87
 box(tx,3.6,tz,2.6,7.2,3.2,steel);box(tx,7.2,tz,6,.65,5,navy);box(tx,8.2,tz,5.4,1.65,4.8,0xffc57a,true)
 for(let i=-2;i<=2;i++)box(tx+1.25*i,8.2,tz+2.43,.12,1.8,.1,navy)
 box(tx,9.2,tz,6.6,.46,5.8,navy);box(tx,10.3,tz,.12,2.4,.12,navy);halo(tx,11.5,tz,0xff3311,2)
 for(let z of [-36,-24,-12,12,24]){
  for(const s of [-1,1]){
   box(s*22.8,6,z,.8,12,1.1,steel)
   box(s*22,2,z,.89,4,1.2,yellow)
   box(s*22,7.2,z+.61,.22,4.6,.08,white,true)
   box(s*22.35,7.2,z,.08,4.6,.25,white,true)
   for(let i=0;i<4;i++)box(s*22,.7+i*.8,z+.615,.86,.26,.05,navy,false,.4)
   box(s*20.3,10.9,z,7,.64,.9,steel,false,s*-.74)
  }
  box(0,H-1.3,z,36,.44,.58,navy)
  for(let x=-16;x<=16;x+=4)box(x,H-1.57,z,2.7,.12,.26,white,true)
 }
 const sign=document.createElement('canvas');sign.width=768;sign.height=512
 const pen=sign.getContext('2d');pen.fillStyle='#ffc14c';pen.font='italic 900 350px Arial';pen.textAlign='center';pen.fillText('01',384,410)
 pen.font='bold 72px Arial';pen.fillStyle='#c4d8e4';pen.fillText('H A N G A R',384,108)
 const stencil=new T.Mesh(new T.PlaneGeometry(7.5,5),new T.MeshBasicMaterial({map:new T.CanvasTexture(sign),transparent:true,depthWrite:false}))
 stencil.position.set(-18.7,6.5,front+1.1);group.add(stencil)
 for(const [mat,arr] of batch){let mesh=new T.InstancedMesh(unit,mat,arr.length);arr.forEach((m,i)=>mesh.setMatrixAt(i,m));group.add(mesh)}
 const roof=new T.Mesh(new T.PlaneGeometry(64,78),new T.MeshBasicMaterial({color:0x142033}));roof.rotation.x=Math.PI/2;roof.position.set(0,H,-7);group.add(roof)
 const ambient=new T.HemisphereLight(0xddeaff,0x8692ae,.81);scene.add(ambient)
 const sun=new T.DirectionalLight(0xffebd8,2.05);sun.position.set(5,13,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:.2,far:40});sun.shadow.normalBias=.015;sun.shadow.bias=-.0002;scene.add(sun)
 const rim=new T.DirectionalLight(0xffad70,1.25);rim.position.set(-5,4,-9);scene.add(rim)
 for(let x of [-9,9]){let l=new T.PointLight(0xb6dfff,215,24);l.position.set(x,8,0);scene.add(l)}
 return {group,halo,shadeAt,overhead}
}
