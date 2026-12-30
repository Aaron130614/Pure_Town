import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {Engine} from '../server/engine.mjs';
import {compactPersonalityText} from '../shared/life.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

test('性格精简兜底：去重、保留核心与最近变化、限制长度',()=>{
  assert.equal(compactPersonalityText('外向；更主动；外向；更主动'),'外向；更主动');
  const raw='外向，爱交朋友；'+Array.from({length:12},(_,i)=>`第${i}个变化`).join('；');
  const out=compactPersonalityText(raw,40);
  assert.ok(out.length<=40,'压缩后不应超过长度上限');
  assert.ok(out.startsWith('外向，爱交朋友'),'应保留最开始的性格核心');
  assert.ok(out.includes('第11个变化'),'应优先保留最近的变化');
  assert.equal(out.includes('第0个变化'),false,'中间的旧变化应被裁掉');
  assert.equal(compactPersonalityText(''),'');
});

test('性格过长时会自动精简：调用模型整理，并记录一条“自我整理”',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'puretown-personality-'));
  let compactSystem='';
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('整理成一段简洁')){compactSystem=system;return {personality:'温和、爱画画，最近更愿意主动打招呼'};}
    return {thought:'今天休息。',place:'home',activity:'relax',duration:60,mood:'平静',talkTo:null};
  };
  const store=new Store(dir,{PURETOWN_SECRET:'test-secret-for-personality-test'});
  const engine=new Engine({store,chat,resolve:()=>({endpoint:'http://mock.local/v1/chat/completions',model:'mock',key:'',style:'openai',timeout:5000}),concurrency:2});
  t.after(()=>{engine.stop();rmSync(dir,{recursive:true,force:true})});
  engine.seedDemo();
  const world=store.world;
  const target=world.residents[0];
  target.personality='很长的性格'.repeat(40);
  target.lastPersonalityCompactAt=0;
  for(const r of world.residents){r.nextThinkAt=world.clock+999999;r.status='idle';r.chatId=null;r.moving=null;r.activity='relax';}
  world.paused=false;
  engine.start();
  const deadline=Date.now()+6000;
  while(Date.now()<deadline&&target.personality.length>120)await sleep(100);
  assert.ok(compactSystem.includes('整理成一段简洁'),'应调用性格精简提示词');
  assert.ok(target.personality.length<=120,'性格应被压缩');
  assert.match(target.personality,/温和|爱画画/);
  assert.ok(target.lastPersonalityCompactAt>0,'应记录整理时间');
  assert.ok(target.selfChanges.some(c=>c.by==='自我整理'&&c.kind==='personality'),'应记录自我整理');
  assert.ok(world.events.some(e=>e.type==='self'&&e.text.includes('整理')));
});
