import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {inkMaterial,comic} from './ink.js'
import {hangar} from './hangar.js'
const $=sel=>document.querySelector(sel), el=(tag,parent,text='')=>{const e=document.createElement(tag);parent.append(e);e.textContent=text;return e}
const assets=window.ASSETS||{}
async function read(path){
 if(assets[path])return Uint8Array.from(atob(assets[path]),c=>c.charCodeAt(0)).buffer
 const r=await fetch(path);if(!r.ok)throw Error(path+' missing');return r.arrayBuffer()
}
async function config(name){return JSON.parse(new TextDecoder().decode(await read(name+'.json')))}
async function start(){
const [plane,room]=await Promise.all([config('aircraft'),config('scene')])
$('h1').textContent=plane.name;$('#type').textContent=plane.type;$('#sub').textContent=plane.subtitle
const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.prepend(renderer.domElement)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(36,1,.06,500)
const env=hangar(scene,room.hangar)
env.group.traverse(o=>{if(o.material?.isMeshStandardMaterial)o.material=inkMaterial(o.material)})
const render=comic(renderer,scene,camera)
const orbit=new OrbitControls(camera,renderer.domElement)
orbit.enablePan=false;orbit.enableDamping=true;orbit.dampingFactor=.1;orbit.maxPolarAngle=1.636;orbit.minDistance=9
let goal=null
function fit(){return 1}
function resize(){renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.fov=2*Math.atan(Math.tan(Math.PI/10)*Math.max(1,1.34/camera.aspect))*180/Math.PI;camera.updateProjectionMatrix();orbit.maxDistance=23.6}
resize();camera.position.fromArray(room.views.Orbit).multiplyScalar(fit());orbit.update()
window.addEventListener('resize',()=>{resize();preset('Orbit')})
function preset(n){goal=new T.Vector3().fromArray(room.views[n]).multiplyScalar(fit()).clampLength(9,orbit.maxDistance);document.querySelectorAll('#views button').forEach(e=>e.classList.toggle('sel',e.textContent===n))}
for(const name in room.views){el('button',$('#views'),name).onclick=()=>preset(name)}
preset('Orbit')
orbit.addEventListener('start',()=>{goal=null;document.querySelectorAll('.sel').forEach(e=>e.classList.remove('sel'))})
const model=await read(plane.model),glb=await new GLTFLoader().parseAsync(model,'')
const aircraft=new T.Group();scene.add(aircraft);aircraft.add(glb.scene)
const scale=15.2/plane.span;aircraft.scale.setScalar(scale);glb.scene.position.fromArray(plane.center).negate()
const floor=(plane.floor-plane.center[1])*scale;env.group.position.y=floor
glb.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material=inkMaterial(o.material,true)}})
const contacts=(plane.contacts||[]).map(([x,z,w,d])=>env.shadeAt((x-plane.center[0])*scale,(z-plane.center[2])*scale,w*scale,d*scale,1))
const channels={}
for(const [name,id] of Object.entries(plane.clips)){
 const clip=T.AnimationClip.findByName(glb.animations,id)
 if(!clip)throw Error('Missing animation '+id)
 const mix=new T.AnimationMixer(glb.scene),action=mix.clipAction(clip);action.play();action.paused=true
 channels[name]=u=>{action.time=clip.duration*u;mix.update(0)}
}
// Optional alternative for models with pivoted nodes instead of clips.
const bindings=(plane.bindings||[]).map(spec=>{
 const node=glb.scene.getObjectByName(spec.part)
 let obj=node
 if(!obj)glb.scene.traverse(n=>{if(n.userData.part===spec.part)obj=n})
 if(!obj)throw Error('Missing part '+spec.part)
 const rest=obj.quaternion.clone(),origin=obj.position.clone()
 const axis=new T.Vector3(...(spec.axis||[0,1,0])).normalize(),q=new T.Quaternion()
 const offset=new T.Vector3(...(spec.offset||[0,0,0]))
 return values=>{
  const u=values[spec.control]
  obj.quaternion.copy(rest).multiply(q.setFromAxisAngle(axis,T.MathUtils.degToRad((spec.degrees||0)*u)))
  obj.position.copy(origin).addScaledVector(offset,u)
 }
})
const effects=(plane.exhausts||[]).map(info=>{
 const root=new T.Group();glb.scene.add(root);root.position.fromArray(info.position)
 root.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(...info.direction).normalize())
 const light=new T.PointLight(0xff763e,0,7);root.add(light);light.position.z=.62
 const disc=new T.Mesh(new T.CircleGeometry(1,64),new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 v;void main(){float r=length(v-.5)*2.;gl_FragColor=vec4(mix(vec3(3.,2.1,1.2),vec3(1.,.27,.035),smoothstep(.25,1.,r)),1.);}`}))
 disc.position.z=.018;root.add(disc)
 const plume=new T.Mesh(new T.CylinderGeometry(.27,1,1,40,20,true).rotateX(Math.PI/2).translate(0,0,.5),new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:{value:0}},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform float time;varying vec2 v;void main(){float u=v.y;float a=pow(1.-u,1.55)*(.54+.12*sin(u*27.-time*18.+sin(v.x*44.)));gl_FragColor=vec4(mix(vec3(1.,.54,.18),vec3(.16,.47,1.),smoothstep(0.,.68,u)),a);}`}))
 root.add(plume)
 const sp=env.halo(0,0,0,0xff7930,3);root.add(sp);sp.position.z=.19
 return (v,t)=>{root.visible=v>.001;const r=info.radius*(.97+.333*v);light.intensity=v*42;disc.scale.setScalar(r);plume.scale.set(r,r,v*3.8);plume.material.uniforms.time.value=t;sp.material.opacity=.25+v*.75;sp.scale.setScalar(1+v*3)}
})
const held=new Set(),buttons={},values={gear:0,thrust:0,rudder:0,pitch:0,roll:0};let gear=0
function down(code){if(!held.has(code)&&(code===room.controls.thrust[1]||code===room.controls.thrust[2]))values.thrust=T.MathUtils.clamp(values.thrust+(code===room.controls.thrust[1]?.025:-.025),0,1);if(code===room.controls.gear[1]&&!held.has(code))gear=1-gear;held.add(code)}
function up(code){held.delete(code)}
for(const [id,[label,...codes]] of Object.entries(room.controls)){
 const section=el('section',$('footer')),cap=el('div',section,label);cap.className='caption'
 if(id==='thrust')el('b',cap,'0%').id='percent'
 const row=el('div',section);row.className='keys'
 for(const c of codes){
  const btn=buttons[c]=el('button',row,({ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'})[c]||c.replace('Key',''))
  btn.title=label+' · '+c.replace('Key','')
  btn.onpointerdown=e=>{btn.setPointerCapture(e.pointerId);down(c)}
  btn.onlostpointercapture=btn.onpointercancel=btn.onpointerup=()=>up(c)
  btn.onclick=e=>{if(e.detail===0){down(c);setTimeout(()=>up(c),220)}}
 }
 if(id==='thrust')el('div',el('div',row)).parentNode.id='meter'
 if(id==='gear')el('span',row,'DOWN').id='state'
}
onkeydown=e=>{if(buttons[e.code]&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();if(!e.repeat)down(e.code)}if(e.code==='Escape')$('#menu').hidden=true}
onkeyup=e=>up(e.code);onblur=()=>held.clear()
const menu=$('#menu')
$('#download').onclick=()=>menu.hidden=!menu.hidden
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#download,#menu'))menu.hidden=true})
for(const file of [plane.model,plane.blend].filter(Boolean)){
 const link=el('a',menu,file===plane.model?'Animated GLB':'Rigged Blender · .blend')
 link.download=file.split('/').pop();link.href=URL.createObjectURL(new Blob([file===plane.model?model:await read(file)],{type:'application/octet-stream'}));link.onclick=()=>menu.hidden=true
}
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
const clock=new T.Clock(),axis=id=>Number(held.has(room.controls[id][1]))-Number(held.has(room.controls[id][2]))
function frame(){
 const dt=Math.min(clock.getDelta(),.08)
 values.thrust=T.MathUtils.clamp(values.thrust+axis('thrust')*dt*.45,0,1)
 values.gear+=T.MathUtils.clamp(gear-values.gear,-dt*.59,dt*.59)
 for(const id of ['rudder','pitch','roll'])values[id]=T.MathUtils.damp(values[id],axis(id),9,dt)
 for(const [id,fn] of Object.entries(channels))fn(id==='slats'?Math.abs(values.roll)*.42:id==='gear'||id==='thrust'?values[id]:.5+.5*values[id])
 for(const update of bindings)update(values)
 for(const c of contacts)c.material.opacity=Math.max(0,1-values.gear*5)
 for(const fx of effects)fx(values.thrust,clock.elapsedTime)
 for(const c in buttons)buttons[c].classList.toggle('on',held.has(c))
 $('#percent').textContent=$('#meter div').style.width=Math.round(values.thrust*100)+'%'
 $('#state').textContent=values.gear===gear?(gear?'UP':'DOWN'):(gear?'↑':'↓')
 if(goal){const sp=new T.Spherical().setFromVector3(camera.position),to=new T.Spherical().setFromVector3(goal),u=1-Math.exp(-dt*6)
 sp.theta+=Math.atan2(Math.sin(to.theta-sp.theta),Math.cos(to.theta-sp.theta))*u;sp.phi+=(to.phi-sp.phi)*u;sp.radius+=(to.radius-sp.radius)*u;camera.position.setFromSpherical(sp);if(camera.position.distanceTo(goal)<.01)goal=null}
 orbit.update();camera.position.y=Math.max(floor+.35,camera.position.y);camera.lookAt(0,0,0)
 env.overhead.visible=camera.position.y<room.hangar.height+floor-2.4;render();requestAnimationFrame(frame)
}
frame();$('#loading').remove()
}
start().catch(e=>{$('#loading').textContent='Viewer error • '+e.message;console.error(e)})
