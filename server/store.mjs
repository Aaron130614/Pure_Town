import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID,scryptSync} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync,chmodSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {INITIAL_BUILDINGS} from '../shared/layout.mjs';

export const newId=()=>randomUUID();

function sleepSync(ms){
  try{Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,ms)}catch{const end=Date.now()+ms;while(Date.now()<end){}}
}
function readJSON(file,fallback){
  const tryRead=p=>{try{return JSON.parse(readFileSync(p,'utf8'))}catch{return null}};
  if(existsSync(file)){const v=tryRead(file);if(v)return v;}
  if(existsSync(file+'.bak')){const v=tryRead(file+'.bak');if(v)return v;}
  return structuredClone(fallback);
}
function writeJSON(file,value){
  const temp=file+'.tmp';
  const data=JSON.stringify(value);
  writeFileSync(temp,data,{mode:0o600});
  let lastErr=null;
  for(let i=0;i<6;i++){
    try{renameSync(temp,file);lastErr=null;break}
    catch(err){lastErr=err;if(!['EPERM','EACCES','EBUSY'].includes(err?.code))break;sleepSync(30*(i+1));}
  }
  if(lastErr){
    try{writeFileSync(file,data,{mode:0o600})}
    catch(err){console.error('[store] 保存失败，继续运行：',err?.code||err?.message||err);}
  }
  try{writeFileSync(file+'.bak',data,{mode:0o600})}catch{}
}

export function emptyApi(){return {baseUrl:'',model:'',apiKeyEnc:'',style:'openai'}}

export function emptyDb(env={}){
  return {
    version:5,
    users:[],
    sessions:[],
    settings:{
      allowRegistration:env.PURETOWN_ALLOW_REGISTRATION!=='0',
      maxResidentsPerUser:Math.max(1,Math.min(48,parseInt(env.PURETOWN_MAX_RESIDENTS)||1)),
      aiConcurrency:Math.max(1,Math.min(8,parseInt(env.PURETOWN_AI_CONCURRENCY)||1)),
      api:emptyApi()
    }
  };
}

export function emptyWorld(){
  return {
    version:5,
    clock:8*60,
    paused:true,
    speed:1,
    serial:0,
    residents:[],
    conversations:[],
    events:[],
    notices:[],
    diarySeq:0,
    buildings:structuredClone(INITIAL_BUILDINGS),
    families:[],
    staffing:{},
    transactions:[],
    companies:[],
    playerChats:{}
  };
}

export class Store{
  constructor(dataDir,env={}){
    this.dir=resolve(dataDir||'./data');
    mkdirSync(this.dir,{recursive:true,mode:0o700});
    this.dbFile=join(this.dir,'db.json');
    this.worldFile=join(this.dir,'world.json');
    this.secret=this.#loadSecret(env);
    this.key=scryptSync(this.secret,'puretown-api-key-v1',32);
    const envApi={
      baseUrl:env.PURETOWN_API_BASE||'',
      model:env.PURETOWN_API_MODEL||'',
      apiKeyEnc:env.PURETOWN_API_KEY?this.encrypt(env.PURETOWN_API_KEY):'',
      style:env.PURETOWN_API_STYLE==='ollama'?'ollama':'openai'
    };
    this.db=readJSON(this.dbFile,emptyDb(env));
    this.db.version=5;
    this.db.users??=[];
    this.db.sessions??=[];
    this.db.settings??={allowRegistration:true,maxResidentsPerUser:1,aiConcurrency:1,api:emptyApi()};
    this.db.settings.maxResidentsPerUser=Math.max(1,Math.min(48,parseInt(env.PURETOWN_MAX_RESIDENTS)||parseInt(this.db.settings.maxResidentsPerUser)||1));
    this.db.settings.aiConcurrency=Math.max(1,Math.min(8,parseInt(this.db.settings.aiConcurrency)||parseInt(env.PURETOWN_AI_CONCURRENCY)||1));
    this.db.settings.api??=emptyApi();
    if(!this.db.settings.api.baseUrl&&envApi.baseUrl){
      this.db.settings.api.baseUrl=envApi.baseUrl;
      this.db.settings.api.model=envApi.model;
      this.db.settings.api.apiKeyEnc=envApi.apiKeyEnc;
      this.db.settings.api.style=envApi.style;
    }
    this.world=readJSON(this.worldFile,emptyWorld());
    this.world.version=5;
    this.world.paused=true; // never resume paid model calls by accident after a restart
    for(const key of ['residents','conversations','events','notices','buildings','families']){
      if(!Array.isArray(this.world[key]))this.world[key]=[];
    }
    this.world.buildings=this.world.buildings.length?this.world.buildings:structuredClone(INITIAL_BUILDINGS);
    this.world.clock??=8*60;
    this.world.speed??=1;
    this.world.serial??=0;
    this.world.diarySeq??=0;
    this.world.playerChats??={};
    this.world.staffing??={};
    this.world.transactions??=[];
    this.world.companies??=[];
    if(this.world.player)delete this.world.player;
    this.saveDb();
    this.saveWorld();
  }
  #loadSecret(env){
    const fromEnv=env.PURETOWN_SECRET;
    if(fromEnv)return fromEnv;
    const file=join(this.dir,'secret.key');
    if(existsSync(file)){
      const text=readFileSync(file,'utf8').trim();
      if(text)return text;
    }
    const value=randomBytes(32).toString('base64url');
    writeFileSync(file,value,{mode:0o600});
    try{chmodSync(file,0o600)}catch{}
    return value;
  }
  encrypt(text){
    if(!text)return '';
    const iv=randomBytes(12);
    const cipher=createCipheriv('aes-256-gcm',this.key,iv);
    const enc=Buffer.concat([cipher.update(String(text),'utf8'),cipher.final()]);
    return 'v1:'+iv.toString('base64url')+':'+cipher.getAuthTag().toString('base64url')+':'+enc.toString('base64url');
  }
  decrypt(value){
    if(!value)return '';
    if(!String(value).startsWith('v1:'))return String(value);
    const [,iv,tag,enc]=String(value).split(':');
    try{
      const decipher=createDecipheriv('aes-256-gcm',this.key,Buffer.from(iv,'base64url'));
      decipher.setAuthTag(Buffer.from(tag,'base64url'));
      return Buffer.concat([decipher.update(Buffer.from(enc,'base64url')),decipher.final()]).toString('utf8');
    }catch{return ''}
  }
  saveDb(){writeJSON(this.dbFile,this.db)}
  saveWorld(){writeJSON(this.worldFile,this.world)}
  userBySession(token){
    const hash=createHash('sha256').update(String(token||'')).digest('hex');
    const now=Date.now();
    const session=this.db.sessions.find(s=>s.hash===hash&&s.expiresAt>now);
    if(!session)return null;
    const user=this.db.users.find(u=>u.id===session.userId);
    return user||null;
  }
  addSession(token,userId,days=30){
    const hash=createHash('sha256').update(token).digest('hex');
    this.db.sessions=this.db.sessions.filter(s=>s.expiresAt>Date.now());
    this.db.sessions.push({hash,userId,expiresAt:Date.now()+days*86400000});
    this.saveDb();
  }
  removeSession(token){
    const hash=createHash('sha256').update(String(token||'')).digest('hex');
    this.db.sessions=this.db.sessions.filter(s=>s.hash!==hash);
    this.saveDb();
  }
}
