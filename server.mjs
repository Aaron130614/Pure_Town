import {loadEnv} from './server/env.mjs';
loadEnv();

const {createApp,APP_NAME,APP_VERSION}=await import('./server/app.mjs');
const {networkInterfaces}=await import('node:os');
const path=await import('node:path');
const {spawn}=await import('node:child_process');

const env=process.env;
const port=Number(env.PORT||3210);
const host=env.HOST||'127.0.0.1';
const app=createApp({env,aiTown:env.PURETOWN_AI_TOWN!=='0',realTime:env.PURETOWN_REALTIME!=='0'});
const {server,store,engine}=app;

server.listen(port,host,()=>{
  console.log(`${APP_NAME} v${APP_VERSION} · AI 居民生活实验`);
  console.log(`本机地址 http://127.0.0.1:${port}/`);
  console.log(`数据目录 ${path.resolve(store.dir)}`);
  if(!store.db.users.length){
    console.log('首次使用：打开页面创建管理员账号（第一个注册的账号自动成为管理员）。');
  }
  if(!store.db.settings.api.baseUrl){
    console.log('尚未配置全局模型 API：可在网页「管理后台 → 全局模型」配置 Ollama / OpenAI 兼容接口，或让每位用户点顶栏「模型 API」配置自己的接口。');
  }
  if(host==='0.0.0.0')for(const nic of Object.values(networkInterfaces()).flat()){
    if(nic.family==='IPv4'&&!nic.internal)console.log(`局域网地址 http://${nic.address}:${port}/  （请只在可信网络中开放）`);
  }
  if(env.PURETOWN_OPEN==='1'){
    const url=`http://127.0.0.1:${port}/`;
    try{
      const child=process.platform==='win32'
        ?spawn('cmd',['/d','/c','start','',url],{stdio:'ignore',windowsHide:true})
        :process.platform==='darwin'
          ?spawn('open',[url],{stdio:'ignore'})
          :spawn('xdg-open',[url],{stdio:'ignore'});
      child.unref?.();
      child.on?.('error',()=>{});
    }catch{}
  }
});

// Local Ollama can take ~30s to load an 8B model. Warm it in the background
// so the first resident decision does not pay the full cold-start cost.
if(env.PURETOWN_WARMUP==='1'&&store.db.settings.api.baseUrl&&store.db.settings.api.model){
  const {resolveApi,testApi}=await import('./server/ai.mjs');
  const api=resolveApi(store.db,store,null);
  if(api){
    const started=Date.now();
    console.log('正在预热模型…');
    testApi(api).then(result=>{
      console.log(`模型已就绪（${result.latencyMs} ms，预热用时 ${Math.round((Date.now()-started)/1000)} 秒）。`);
    }).catch(error=>{
      console.error('模型预热失败：'+error.message);
    });
  }
}

let closing=false;
async function close(){
  if(closing)return;
  closing=true;
  try{engine.stop()}catch{}
  try{store.saveWorld()}catch{}
  server.close(()=>process.exit(0));
  setTimeout(()=>process.exit(0),1200).unref();
}
process.on('SIGINT',close);
process.on('SIGTERM',close);
server.on('error',error=>{
  console.error('服务启动失败：'+error.message);
  process.exit(1);
});
