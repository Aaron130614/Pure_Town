import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {Engine} from '../server/engine.mjs';
import {AI_TOWN} from '../shared/towns.mjs';
import {appearanceSignature} from '../shared/appearance.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const waitFor=async(fn,timeout=12000)=>{
  const start=Date.now();
  while(Date.now()-start<timeout){
    if(await fn())return true;
    await sleep(100);
  }
  throw new Error('等待超时');
};
function makeStore(t){
  const dir=mkdtempSync(join(tmpdir(),'puretown-towns-'));
  const store=new Store(dir,{PURETOWN_API_BASE:'http://mock.local/v1',PURETOWN_API_MODEL:'mock',PURETOWN_SECRET:'test-secret-for-towns'});
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return store;
}
const nameOf=messages=>(messages.find(m=>m.role==='system')?.content||'').match(/居民(.+?)。/)?.[1]||'';

test('AI 星港镇自动建立，居民由 AI 创建且玩家无法修改/对话',async t=>{
  const store=makeStore(t);
  const chat=async()=>({thought:'先看看。',place:'xing',activity:'relax',action:'在星港镇散步',duration:60,mood:'平静'});
  const engine=new Engine({store,chat,resolve:()=>null,concurrency:1,aiTown:true});
  t.after(()=>engine.stop());
  const world=store.world;
  assert.ok(world.towns.some(x=>x.id===AI_TOWN.id),'应建立星港镇');
  const ai=world.residents.filter(r=>r.townId===AI_TOWN.id);
  assert.equal(ai.length,6,'首批 AI 居民应有 6 位');
  assert.ok(ai.every(r=>r.aiManaged&&r.aiCreated&&r.ownerId==='ai-town'),'AI 居民没有玩家主人');
  assert.ok(ai.every(r=>r.location===`${AI_TOWN.id}-home`&&r.homeId===`${AI_TOWN.id}-home`),'AI 居民住在星港镇的真实地点');
  assert.equal(new Set(ai.map(r=>appearanceSignature(r.appearance))).size,ai.length,'AI 居民外观不能相同');
  await assert.rejects(()=>engine.userTalk(ai[0].id,'你好'),/AI 完全自主/);
  const state={world,db:store.db};
  assert.ok(state.world.towns.some(x=>x.id===AI_TOWN.id));
});

test('纯纯镇居民可以乘跨海大桥去星港镇，并留下跨镇来往记录',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'去星港镇看看。',place:'xing',activity:'travel',action:'乘跨海大桥去星港镇',duration:20,mood:'期待',travel:{to:'xing',via:'bridge'}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'休息',duration:60,mood:'平静'};
  };
  const API={endpoint:'http://mock.local/v1/chat/completions',model:'mock',key:'',style:'openai',timeout:5000};
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1,aiTown:true});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  for(const r of world.residents){r.location=r.townId===AI_TOWN.id?AI_TOWN.id+'-home':'home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  a.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>a.location===AI_TOWN.id+'-dock'||a.location===AI_TOWN.id+'-station');
  engine.stop();
  assert.ok(a.location===AI_TOWN.id+'-dock'||a.location===AI_TOWN.id+'-station','阿澈应抵达星港镇');
  assert.ok(world.events.some(e=>e.type==='travel'&&e.text.includes('阿澈')&&e.text.includes('跨海大桥')));
  const mainCount=world.residents.filter(r=>r.townId!=='xing').length;
  assert.ok(mainCount>=6,'主镇居民仍在');
});


test('拓镇与自动移民已关闭：只保留星港镇',async t=>{
  const store=makeStore(t);
  const chat=async()=>({thought:'先待着。',place:'home',activity:'relax',action:'休息',duration:60,mood:'平静'});
  const API={endpoint:'http://mock.local/v1/chat/completions',model:'mock',key:'',style:'openai',timeout:5000};
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1,aiTown:true});
  t.after(()=>engine.stop());
  const world=store.world;
  for(const r of world.residents){r.nextThinkAt=world.clock+99999}
  world.paused=false;
  const town=world.towns.find(x=>x.id===AI_TOWN.id);
  town.nextResidentAt=world.clock;world.aiExpansionAt=world.clock;
  engine.start();
  await sleep(700);
  engine.stop();
  assert.equal(world.towns.filter(x=>x.id!=='chun').length,1,'只保留星港镇');
  assert.equal(world.residents.filter(r=>r.townId===AI_TOWN.id).length,6,'星港镇仍是最初 6 位');
  assert.equal(world.residents.some(r=>r.aiGenerated),false,'不再自动生成新居民');
});
