import * as T from 'three'
// Diffuse inks with a fixed cel palette. No environment or specular contribution.
export function inkMaterial(src,air=false){
 const c=src.color.clone()
 if(air){
  if(src.name.includes('Airframe'))c.set(0x99abb8)
  if(src.name.includes('graphite'))c.set(0x637789)
  if(src.name.includes('canopy'))c.set(0x14485f)
  if(src.name.includes('Radome'))c.set(0xd6d8ce)
 }
 const mat=new T.MeshLambertMaterial({map:src.map,color:c,side:src.side})
 mat.name=src.name
 mat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  float d=dot(normalize(wn),normalize(vec3(.38,.88,.44)));
  float lit=smoothstep(.06,.085,d)*.46+smoothstep(.56,.595,d)*.42+smoothstep(.88,.9,d)*.22;
  vec3 fill=mix(vec3(.17,.26,.43),vec3(1.06,1.04,.97),lit);
  vec3 diffuseInk=diffuseColor.rgb*fill;
  vec3 rim=vec3(1.,.43,.14)*smoothstep(.58,.65,dot(wn,normalize(vec3(-.28,.32,-1.))));
  outgoingLight=diffuseInk*.85+outgoingLight*.19+vec3(.003,.006,.014);
  `+(air?`
   outgoingLight+=rim*.51;
   if(dot(normal,normalize(vViewPosition))<.135) outgoingLight*=.14;
   `:'')+`
   #include <opaque_fragment>`)
 }
 mat.customProgramCacheKey=()=>air?'air':'bay'
 return mat
}
export function comic(renderer,scene,camera){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)})
 const blurA=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}),blurB=blurA.clone()
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2),quad=new T.Mesh(new T.PlaneGeometry(2,2));quad.frustumCulled=false
 const res=new T.Vector2()
 const vars={size:{value:res},base:{value:target.texture},depthTex:{value:target.depthTexture},bloom:{value:blurB.texture},first:{value:blurA.texture},dpi:{value:renderer.getPixelRatio()}}
 const shader=frag=>new T.ShaderMaterial({uniforms:vars,depthWrite:false,depthTest:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`varying vec2 v;uniform vec2 size; uniform float dpi;uniform sampler2D base,depthTex,bloom,first;
 `+frag})
 const bright=shader(`void main(){vec3 c=vec3(0.);
 for(int i=-6;i<=6;i++){
 float x=float(i);vec3 s=texture2D(base,v+vec2(x*2.6*dpi/size.x,0.)).rgb;
 c+=s*smoothstep(.8,1.22,max(s.r,max(s.g,s.b)))*exp(-x*x*.06)*.14;}
 gl_FragColor=vec4(c,1.);}`)
 const blur=shader(`void main(){vec3 c=vec3(0.);
 for(int i=-6;i<=6;i++){float y=float(i);c+=texture2D(first,v+vec2(0.,y*2.6*dpi/size.y)).rgb*exp(-y*y*.06)*.14;}
 gl_FragColor=vec4(c,1.);}`)
 const finish=shader(`
 float z(vec2 uv){return .06/(1.00012-texture2D(depthTex,uv).x);}
 float lum(vec3 c){return dot(c,vec3(.22,.63,.15));}
 void main(){
 vec2 px=vec2(1.12*dpi)/size;
 vec2 x=vec2(px.x,0.),y=vec2(0.,px.y);
 vec3 col=texture2D(base,v).rgb;
 float center=z(v),l=z(v-x),r=z(v+x),a=z(v-y),b=z(v+y);
 float delta=max(abs(l+r-2.*center),abs(a+b-2.*center))/center;
 float edge=smoothstep(.007,.038,delta);
 float tone=lum(col);
 float diff=max(abs(lum(texture2D(base,v+x).rgb)-tone),abs(lum(texture2D(base,v+y).rgb)-tone));
 edge=max(edge,.65*smoothstep(.08,.28,diff));
 vec2 p=gl_FragCoord.xy/dpi;
 vec2 dots=fract(mat2(.866,.5,-.5,.866)*p/4.0)-.5;
 float pattern=1.-smoothstep(.18,.32,length(dots));
 col*=1.-pattern*.30*(1.-smoothstep(.09,.48,tone));
 col=mix(col,vec3(.002,.004,.011),edge*.95*(1.-smoothstep(.58,1.,tone)));
 col+=texture2D(bloom,v).rgb*.5;
 col*=1.-.28*dot(v-.5,v-.5);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`)
 return ()=>{
  renderer.getDrawingBufferSize(res)
  target.setSize(res.x,res.y);blurA.setSize(Math.ceil(res.x/2),Math.ceil(res.y/2));blurB.setSize(blurA.width,blurA.height)
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  for(const [dst,m] of [[blurA,bright],[blurB,blur],[null,finish]]){renderer.setRenderTarget(dst);quad.material=m;renderer.render(quad,ortho)}
 }
}
