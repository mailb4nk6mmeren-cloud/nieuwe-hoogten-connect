import {mkdir,cp,readdir,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
await cp('public','dist',{recursive:true});
await build({entryPoints:['src/app.js'],bundle:true,format:'esm',target:['safari15','chrome110'],outfile:'dist/app.js',minify:true,legalComments:'eof'});
// Cache only fixed public presentation files, never API traffic or personal records.
async function walk(dir,prefix=''){let result=[];for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name),rel=prefix+entry.name;if(entry.isDirectory())result.push(...await walk(path,rel+'/'));else result.push(rel)}return result}
const assets=(await walk('dist')).filter(p=>!p.includes('OFL.txt')&&p!=='config.js').sort();
const hash=createHash('sha256');for(const p of assets)hash.update(await readFile(join('dist',p)));
const version=hash.digest('hex').slice(0,12);
await writeFile('dist/sw.js',`const CACHE='nh-connect-${version}';const ASSETS=${JSON.stringify(['./',...assets.map(x=>'./'+x)])};const allowed=new Set(ASSETS.map(p=>new URL(p,self.registration.scope).href));self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nh-connect-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',event=>{const req=event.request;if(req.method!=='GET'||!allowed.has(req.url))return;event.respondWith(fetch(req).catch(()=>caches.match(req).then(response=>response||Response.error())))});`);
console.log('Build gereed:',assets.length,'statische bestanden');
