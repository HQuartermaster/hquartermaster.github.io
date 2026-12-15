const fs=require('fs'),es=require('esbuild')
process.chdir(__dirname)
const load=p=>fs.readFileSync(p,'utf8')
const cfg=JSON.parse(load('aircraft.json'))
const assets=Object.fromEntries(['aircraft.json','scene.json',cfg.model,cfg.blend].filter(Boolean).map(p=>[p,fs.readFileSync(p).toString('base64')]))
const js=es.buildSync({entryPoints:['main.js'],absWorkingDir:__dirname,bundle:true,minify:true,write:false,legalComments:'inline'}).outputFiles[0].text
fs.writeFileSync('Hangar.html',load('index.html').replace(/<script type="module".*?<\/script>/,()=>'<!-- '+load(require('path').join(require.resolve('three'),'../../LICENSE'))+' --><script>window.ASSETS='+JSON.stringify(assets)+';</script><script>'+js.replaceAll('</script','<\\/script')+'</script>'))
