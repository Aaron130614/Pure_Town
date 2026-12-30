import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';

// A tiny .env reader, so the app starts with `npm start` even when no
// environment file is present and on Windows without extra flags.
export function loadEnv(cwd=process.cwd()){
  for(const name of ['.env','.env.local']){
    const file=resolve(cwd,name);
    if(!existsSync(file))continue;
    let text='';
    try{text=readFileSync(file,'utf8')}catch{continue}
    for(const raw of text.split(/\r?\n/)){
      const line=raw.trim();
      if(!line||line.startsWith('#'))continue;
      const eq=line.indexOf('=');
      if(eq<1)continue;
      const key=line.slice(0,eq).trim();
      let value=line.slice(eq+1).trim();
      if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'"))){
        value=value.slice(1,-1);
      }
      if(process.env[key]===undefined)process.env[key]=value;
    }
  }
}
