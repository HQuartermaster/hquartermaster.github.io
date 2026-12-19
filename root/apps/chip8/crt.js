const shader = `
@group(0) @binding(0) var phosphor: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> time: f32;
@vertex fn vertex(@builtin(vertex_index) id:u32) -> @builtin(position) vec4f {
  let p = array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[id],0,1);
}
// Cache two separable Gaussian blurs at source resolution. Keep the original
// intensity in green and store tight and diffuse bloom in red and blue.
fn blur(uv:vec2f, direction:vec2f, horizontal:bool) -> vec4f {
  var sum = vec2f(0);
  var norm = vec2f(0);
  for(var i=-11;i<=11;i++){
    let f=f32(i);
    let w=exp(-f*f*vec2f(.24,.03125));
    let v=textureSampleLevel(phosphor,smp,uv+direction*f,0);
    sum+=select(v.rb,v.gg,horizontal)*w;
    norm+=w;
  }
  let value=sum/norm;
  return vec4f(value.x,textureSampleLevel(phosphor,smp,uv,0).g,value.y,1.);
}
@fragment fn across(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  return blur(pos.xy/vec2f(384,240),vec2f(1./384.,0),true);
}
@fragment fn down(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  return blur(pos.xy/vec2f(384,240),vec2f(0,1./240.),false);
}
@fragment fn fragment(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  let uv = pos.xy / vec2f(1152,720);
  let q = uv*2-1;
  let p = .5 + q*.5*(1+.062*q.yx*q.yx);
  let energy = textureSampleLevel(phosphor,smp,p,0).rgb;
  let beam = energy.g;
  let glow = energy.r*.59 + energy.b*.40;
  let scan = .90+.10*cos(p.y*1507.964);
  let sweep = (p.y-fract(time*.155)*1.2+.1);
  let roll = exp(-sweep*sweep*1200.)*.065+exp(-sweep*sweep*38000.)*.045;
  let noise = fract(52.982*fract(dot(pos.xy,vec2f(.06711,.005837))))-.5;
  let light = beam*scan;
  let base = vec3f(.008,.046,.023)+vec3f(.045,1,.29)*(roll+glow);
  let rgb = base+light*vec3f(.51,.90,.60)+noise*.032;
  return vec4f(rgb*(1.-.16*dot(q,q)),1);
}`;

async function crt(screen,source) {
  try {
    const adapter=await navigator.gpu?.requestAdapter();
    if(!adapter) throw Error('WebGPU unavailable');
    const d=await adapter.requestDevice();
    const fmt=navigator.gpu.getPreferredCanvasFormat();
    const m=d.createShaderModule({code:shader});
    const pipelineFor=(entryPoint,format)=>d.createRenderPipelineAsync({
      layout:'auto',vertex:{module:m,entryPoint:'vertex'},
      fragment:{module:m,entryPoint,targets:[{format}]}
    });
    const pipelines=await Promise.all([pipelineFor('across','rgba8unorm'),
      pipelineFor('down','rgba8unorm'),pipelineFor('fragment',fmt)]);
    const textures=pipelines.map(()=>d.createTexture({size:[384,240],format:'rgba8unorm',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT}));
    const views=textures.map(tex=>tex.createView());
    const clock=d.createBuffer({size:4,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
    const sampler=d.createSampler({magFilter:'linear',minFilter:'linear'});
    const groups=pipelines.map((pipeline,i)=>{
      const entries=[{binding:0,resource:views[i]},{binding:1,resource:sampler}];
      if(i===2)entries.push({binding:2,resource:{buffer:clock}});
      return d.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries});
    });
    const ctx=screen.getContext('webgpu');
    ctx.configure({device:d,format:fmt});
    let backup;
    d.lost.then(()=>{
      const fresh=screen.cloneNode();
      screen.replaceWith(fresh);
      backup=canvasCRT(fresh,source);
    });
    screen.dataset.renderer='WebGPU';
    return (t,dirty)=>{
      if(backup)return backup(t);
      if(dirty)d.queue.copyExternalImageToTexture({source},{texture:textures[0],premultipliedAlpha:true},[384,240]);
      d.queue.writeBuffer(clock,0,new Float32Array([t/1000]));
      const enc=d.createCommandEncoder();
      for(let i=dirty?0:2;i<3;i++){
        const view=i===2?ctx.getCurrentTexture().createView():views[i+1];
        const pass=enc.beginRenderPass({colorAttachments:[{view,loadOp:'clear',storeOp:'store'}]});
        pass.setPipeline(pipelines[i]);
        pass.setBindGroup(0,groups[i]);
        pass.draw(3);
        pass.end();
      }
      d.queue.submit([enc.finish()]);
    };
  } catch(e){
    console.warn(e);
    return canvasCRT(screen,source);
  }
}

function canvasCRT(screen,source){
  screen.dataset.renderer='Canvas';
  const ctx=screen.getContext('2d'), buffer=screen.cloneNode(), b=buffer.getContext('2d');
  const grain=document.createElement('canvas');
  grain.width=grain.height=150;
  const g=grain.getContext('2d'), noise=g.createImageData(150,150);
  for(let i=0;i<noise.data.length;i+=4){
    noise.data[i+1]=255; noise.data[i+3]=Math.random()*13;
  }
  g.putImageData(noise,0,0);
  const pat=ctx.createPattern(grain,'repeat');
  return (t,dirty=true)=>{
    if(dirty){
      b.fillStyle='#031108';b.fillRect(0,0,1152,720);
      b.shadowColor='#13ff59';b.shadowBlur=30;
      b.drawImage(source,0,0,1152,720);
      b.shadowBlur=10;
      b.drawImage(source,0,0,1152,720);
      b.shadowBlur=0;
      b.fillStyle='#00120940';
      for(let y=0;y<720;y+=3)b.fillRect(0,y,1152,1);
      ctx.fillStyle='#030b06';ctx.fillRect(0,0,1152,720);
      for(let y=0;y<720;y+=3){
        const dx=32*((y-360)/360)**2;
        ctx.drawImage(buffer,0,y,1152,3,dx,y,1152-2*dx,3);
      }
    }
    // Draw sweep and grain on the glass without modifying the cached frame.
    screen.style.setProperty('--sweep',((t/6400)%1*120-10)+'%');
    screen.parentElement.style.setProperty('--sweep',screen.style.getPropertyValue('--sweep'));
    if(dirty){ctx.fillStyle=pat;ctx.fillRect(0,0,1152,720)}
  };
}

