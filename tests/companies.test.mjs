import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {Engine} from '../server/engine.mjs';
import {mainlineRelated} from '../shared/life.mjs';
import {companyDailyRevenue,CURRENCY} from '../shared/economy.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const waitFor=async(fn,timeout=12000)=>{
  const start=Date.now();
  while(Date.now()-start<timeout){
    if(await fn())return true;
    await sleep(100);
  }
  throw new Error('等待超时');
};
const API={endpoint:'http://mock.local/v1/chat/completions',model:'mock',key:'',style:'openai',timeout:5000};
const nameOf=messages=>(messages.find(m=>m.role==='system')?.content||'').match(/居民(.+?)。/)?.[1]||'';

function makeStore(t){
  const dir=mkdtempSync(join(tmpdir(),'puretown-companies-'));
  const store=new Store(dir,{PURETOWN_API_BASE:'http://mock.local/v1',PURETOWN_API_MODEL:'mock',PURETOWN_SECRET:'test-secret-for-company-test'});
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return store;
}

test('人物主线：旧存档里跑偏的居民回到初始身份，并获得开公司的想法',async t=>{
  const store=makeStore(t);
  const chat=async()=>({thought:'先看看。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const a=store.world.residents.find(r=>r.name==='阿澈');
  // 模拟旧存档：一个本来擅长编程的人，被一路带成了咖啡师和摄影爱好者。
  a.identity='擅长编程，但没找到喜欢自己的公司';
  a.job='街角咖啡师';
  a.interests=['摄影','拍摄星空'];
  a.goal='今晚拍星空';
  a.personality='外向，最近迷上了摄影';
  a.selfChanges=[];
  delete a.core;
  delete a.companyAmbition;
  const engine2=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine2.stop());
  assert.equal(a.job,'程序员','应回到编程主线');
  assert.ok(a.interests.includes('编程'));
  assert.ok(!a.interests.includes('摄影'),'跑偏的摄影兴趣应被清掉');
  assert.ok(/编程工作室/.test(a.companyAmbition||''),'应获得与主线一致的开公司想法');
  assert.equal(a.core?.field||a.core?.fields?.[0],'编程');
  assert.ok(String(a.personality).includes('代码'));
});

test('主线约束：AI 不能突然转行或开不相关的公司，但可以开主线内的公司',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'我想改行做摄影。',place:'home',activity:'工作',action:'试着拍一组照片',duration:20,mood:'认真',job:'摄影师',company:{action:'found',name:'光影摄影',type:'摄影工作室',product:'写真',price:25,place:'cafe'}};
    if(nameOf(messages)==='小满')return {thought:'我想开自己的咖啡馆。',place:'home',activity:'工作',action:'筹备自己的咖啡馆',duration:20,mood:'兴奋',company:{action:'found',name:'小满的咖啡馆',type:'咖啡馆',product:'咖啡与甜点',price:18,place:'cafe',sign:'小满咖啡屋'}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  a.nextThinkAt=world.clock;
  b.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>world.companies.some(c=>c.ownerId===b.id)&&a.activity==='work'&&b.activity==='work');
  engine.stop();
  assert.equal(world.companies.some(c=>c.ownerId===a.id),false,'设计主线不能突然开摄影公司');
  assert.equal(a.job,'插画师','设计主线不能突然转行成摄影师');
  assert.equal(world.companies.find(c=>c.ownerId===b.id)?.type,'咖啡馆','咖啡师开咖啡馆属于主线内');
  assert.equal(world.companies.find(c=>c.ownerId===b.id)?.sign?.text,'小满咖啡屋','开公司时可以自己定招牌文字');
  assert.ok(world.events.some(e=>e.type==='company'&&/亲手.*挂上了招牌「小满咖啡屋」/.test(e.text)),'创始人要亲手挂上招牌');
  assert.equal(world.events.some(e=>e.type==='job'&&e.actorIds?.includes(a.id)),false);
  // 纯函数边界。
  const core={fields:['编程'],identity:'程序员',job:'程序员',interests:['编程','写代码'],goal:'开编程工作室',companyType:'编程工作室',product:'软件',ambition:'开编程工作室'};
  assert.equal(mainlineRelated(core,'摄影师'),false);
  assert.equal(mainlineRelated(core,'独立开发者'),true);
  assert.equal(mainlineRelated(core,'开一家编程工作室'),true);
});

test('模型明确说要开公司但漏填 company 字段时，会按人物主线自动落地',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='小满')return {thought:'我想开自己的咖啡馆。',place:'cafe',activity:'创业',action:'筹备开一家自己的咖啡馆',duration:20,mood:'兴奋'};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const b=world.residents.find(r=>r.name==='小满');
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  b.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>world.companies.some(c=>c.ownerId===b.id));
  engine.stop();
  const company=world.companies.find(c=>c.ownerId===b.id);
  assert.equal(company.type,'咖啡馆');
  assert.match(company.name,/小满的咖啡馆/);
  assert.equal(company.sign?.text,company.name,'没写 sign 时默认用公司名做招牌');
  assert.equal(company.sign?.hungBy,b.id,'招牌由创始人自己挂上');
});

test('公司可以在其他创业空间开分店，分店提高营收',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'去纸页创业开一家分店。',place:'home',activity:'relax',action:'筹备设计事务所的分店',duration:20,mood:'兴奋',company:{action:'expand',place:'bookstore'}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const company={id:'test-company-1',name:'阿澈设计事务所',type:'设计工作室',product:'插画/海报',price:24,ownerId:a.id,locationId:'cafe',status:'active',reputation:2,level:1,capital:20,totalRevenue:0,totalSales:0,branches:[],foundedClock:world.clock,foundedAt:Date.now(),lastSettleDay:null};
  world.companies.push(company);a.companyId=company.id;a.money=100;
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  a.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>company.branches.includes('bookstore'));
  engine.stop();
  assert.deepEqual(company.branches,['bookstore']);
  assert.equal(a.money,60,'开分店花 40 纯纯币');
  assert.ok(world.events.some(e=>e.type==='company'&&/分店/.test(e.text)));
});

test('旧公司缺少招牌时，加载世界会按公司名自动补挂',t=>{
  const store=makeStore(t);
  const chat=async()=>({thought:'先看看。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const a=store.world.residents.find(r=>r.name==='阿澈');
  store.world.companies.push({id:'legacy-company',name:'阿澈设计事务所',type:'设计工作室',product:'插画',price:24,ownerId:a.id,locationId:'cafe',status:'active',reputation:2,level:1,capital:20,totalRevenue:0,totalSales:0,branches:[],foundedClock:store.world.clock,foundedAt:Date.now(),lastSettleDay:null});
  a.companyId='legacy-company';
  new Engine({store,chat,resolve:()=>API,concurrency:1});
  const company=store.world.companies.find(c=>c.id==='legacy-company');
  assert.equal(company.sign?.text,'阿澈设计事务所');
  assert.equal(company.sign?.hungBy,a.id,'补挂的招牌仍记在创始人名下');
});

test('老板可以给公司投广告，推广期内每日市场营收提高',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'给公司投一轮广告。',place:'home',activity:'work',action:'给公司投放广告',duration:20,mood:'认真',company:{action:'promote',amount:40}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const company={id:'test-company-promo',name:'阿澈设计事务所',type:'设计工作室',product:'插画/海报',price:24,ownerId:a.id,locationId:'cafe',status:'active',reputation:2,level:1,capital:20,totalRevenue:0,totalSales:0,branches:[],investors:[],sign:{text:'阿澈设计事务所',hungClock:world.clock,hungBy:a.id},promoUntil:0,promoBoost:0,foundedClock:world.clock,foundedAt:Date.now(),lastSettleDay:null};
  world.companies.push(company);a.companyId=company.id;a.money=100;
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  a.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>company.promoUntil>world.clock&&a.money===60);
  engine.stop();
  assert.equal(company.promoBoost,0.2,'40 币广告 = +20% 每日市场营收');
  assert.ok(company.promoUntil>=world.clock+700&&company.promoUntil<=world.clock+740,'广告持续约 12 个模拟小时');
  assert.ok(world.transactions.some(t=>t.type==='company-promo'&&t.from===a.id&&t.amount===40));
  assert.ok(world.events.some(e=>e.type==='company'&&/投放广告/.test(e.text)));
  const expected=companyDailyRevenue(company,20*60);
  const base=companyDailyRevenue({...company,promoUntil:0},20*60);
  assert.ok(expected>base,'推广期每日市场营收应高于未推广');
  const day=Math.floor(world.clock/1440)+1;
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;r.lastRentDay=day;}
  world.clock=20*60-1;
  world.paused=false;
  engine.start();
  await waitFor(()=>company.totalRevenue>0);
  engine.stop();
  assert.equal(company.totalRevenue,expected,'广告提升后的市场营收到账');
  assert.equal(a.money,60+expected-CURRENCY.companyRentPerDay,'老板拿到提升后的每日市场营收并扣店铺租金');
});

test('居民可以入股别人的公司，并按持股比例分享每日市场营收',async t=>{
  const store=makeStore(t);
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {say:'好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='小满')return {thought:'看好阿澈的工作室，买一点股份。',place:'home',activity:'relax',action:'研究入股阿澈的工作室',duration:20,mood:'认真',company:{action:'buyShares',target:'阿澈设计事务所',amount:40}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  const company={id:'test-company-2',name:'阿澈设计事务所',type:'设计工作室',product:'插画/海报',price:24,ownerId:a.id,locationId:'cafe',status:'active',reputation:2,level:1,capital:20,totalRevenue:0,totalSales:0,branches:[],investors:[],foundedClock:world.clock,foundedAt:Date.now(),lastSettleDay:null};
  world.companies.push(company);a.companyId=company.id;a.money=100;b.money=100;
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  b.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>company.investors?.length===1&&b.money===60);
  engine.stop();
  const inv=company.investors[0];
  assert.equal(inv.id,b.id);
  assert.equal(inv.amount,40);
  assert.equal(inv.stake,0.2,'40 币 = 20% 股份');
  assert.equal(a.money,140,'入股的钱付给老板');
  assert.ok(world.transactions.some(t=>t.type==='company-equity'&&t.from===b.id&&t.to===a.id&&t.amount===40));
  // 让世界到 20:00，检查每日市场营收按 80/20 分给老板和股东。
  const day=Math.floor(world.clock/1440)+1;
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;r.lastRentDay=day;}
  const customersBefore=company.customers;
  world.clock=20*60-1;
  world.paused=false;
  engine.start();
  await waitFor(()=>world.transactions.some(t=>t.type==='company-revenue'));
  engine.stop();
  const revenue=company.totalRevenue;
  const investorShare=Math.round(revenue*0.2);
  assert.equal(b.money,60+investorShare,'股东拿到 20% 分红');
  assert.equal(a.money,140+revenue-investorShare-CURRENCY.companyRentPerDay,'老板拿剩余 80%，并扣店铺租金');
  assert.ok(world.transactions.some(t=>t.type==='company-rent'&&t.from===a.id),'应扣店铺租金');
  assert.ok(world.transactions.some(t=>t.type==='company-revenue'&&t.to===b.id&&/股东分红/.test(t.note)));
  assert.ok(world.events.some(e=>e.type==='company'&&/股东/.test(e.text)));
  assert.equal(company.totalRevenue,revenue,'公司总营收仍按全额计入');
  assert.ok(revenue>0);
  assert.equal(companyDailyRevenue({...company,reputation:2,customers:customersBefore}),revenue);
});

test('关系进展加快，且对话带来的兴趣/目标/性格变化不能越过人物主线',async t=>{
  const store=makeStore(t);
  let mode='chat';
  const chat=async(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')){
      return {summary:'阿澈和小满聊了摄影和画画的事。',a:{memory:'我们聊了很久。',affinityDelta:0,trustDelta:0,label:'室友',newInterest:'摄影',growth:'',goalUpdate:'转行当摄影师',personalityUpdate:'开始迷上摄影',speakingUpdate:''},b:{memory:'我们聊了很久。',affinityDelta:0,trustDelta:0,label:'室友',newInterest:'',growth:'',goalUpdate:'',personalityUpdate:'',speakingUpdate:''}};
    }
    if(system.includes('面对面说话'))return {say:mode==='chat'?'你好，今天过得怎么样？':'嗯。',end:false};
    if(nameOf(messages)==='阿澈')return {thought:'想和小满聊聊。',place:'home',activity:'social',action:'去和小满聊天',duration:30,mood:'期待',talkTo:'小满'};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  for(const r of world.residents){r.location='home';r.status='idle';r.chatId=null;r.moving=null;r.plan=null;r.activity=null;r.nextThinkAt=world.clock+99999;}
  a.relations[b.id]={label:'室友',affinity:33,trust:20};
  b.relations[a.id]={label:'室友',affinity:33,trust:20};
  a.nextThinkAt=world.clock;
  world.paused=false;
  engine.start();
  await waitFor(()=>a.relations[b.id]?.label==='朋友'&&a.relations[b.id]?.affinity>=36,20000);
  engine.stop();
  assert.ok(a.relations[b.id].affinity>=36,'一次聊天至少有基础好感 +3');
  assert.equal(a.relations[b.id].label,'朋友','好感达到 35 后自动从室友升级为朋友');
  assert.ok(!a.interests.includes('摄影'),'专业主线外的兴趣不能加进来');
  assert.ok(!String(a.goal).includes('摄影师'),'目标不能被改成转行摄影');
  assert.ok(!String(a.personality).includes('摄影'),'性格里不能突然出现摄影主线');
});
