const fs=require('node:fs');
process.chdir(__dirname);
const list=require('./programs/index.json').map(p=>({...p,ticks:Number(p.ticks),
  data:fs.readFileSync('programs/'+p.file).toString('base64')}));
fs.writeFileSync('offline.js','window.offline='+JSON.stringify(list)+';\n');
