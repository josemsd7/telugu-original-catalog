import {readFile,writeFile,rename} from 'node:fs/promises';
import {refreshSynopses} from './src/synopsis.mjs';
const file=new URL('./data/synopses.json',import.meta.url);
let previous={};try{previous=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
const [{movies},{series}]=await Promise.all(['catalog.json','series.json'].map(async name=>JSON.parse(await readFile(new URL('./data/'+name,import.meta.url),'utf8'))));
const data=await refreshSynopses(previous,movies,series);
await writeFile(new URL(file.href+'.tmp'),JSON.stringify(data,null,2)+'\n');
await rename(new URL(file.href+'.tmp'),file);
console.log(JSON.stringify({attempted:data.attempted,pending:data.pending,withSynopses:Object.values(data.entries).filter(x=>x.synopsis).length,warnings:data.warnings.length}));
