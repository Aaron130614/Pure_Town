import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.mjs';
import {companyDemand,companyDailyRevenue,companyProjectRevenue,mealCost,economyStats,CURRENCY} from '../shared/economy.mjs';
import {addInterestUnique} from '../shared/life.mjs';
import {facilityForActivity} from '../shared/facilities.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const waitFor=async(fn,timeout=20000)=>{
  const start=Date.now();
  while(Date.now()-start<timeout){
    const value=await fn();
    if(value)return value;
    await sleep(120);
  }
  throw new Error('等待超时');
};
function nameOf(messages){
  const system=messages.find(m=>m.role==='system')?.content||'';
  return (system.match(/居民(.+?)。/)||[])[1]||'';
}
async function setup(t,chat){
  const dir=mkdtempSync(join(tmpdir(),'puretown-econ-'));
  const app=createApp({dataDir:dir,env:{PURETOWN_API_BASE:'http://mock.local/v1',PURETOWN_API_MODEL:'mock-model',PURETOWN_AUTO_RESUME:'0'},chat,concurrency:2,autostart:false});
  app.engine.start();
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+app.server.address().port;
  t.after(async()=>{
    app.engine.stop();
    await new Promise(resolve=>app.server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  });
  let cookie='';
  const admin=async(path,{method='GET',body}={})=>{
    const headers={};
    if(cookie)headers.cookie=cookie;
    if(body!==undefined)headers['Content-Type']='application/json';
    const res=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
    for(const item of res.headers.getSetCookie?.()||[])if(item.startsWith('puretown_session='))cookie=item.split(';')[0];
    let data={};try{data=await res.json()}catch{}
    return {status:res.status,body:data};
  };
  await admin('/api/auth/register',{method:'POST',body:{username:'admin',displayName:'实验员',password:'password123'}});
  app.engine.seedDemo();
  return {app,admin,base};
}

test('经济基础：公司营收、餐费与初始钱包',()=>{
  assert.equal(mealCost('eat','home'),4);
  assert.equal(mealCost('eat','cafe'),8);
  assert.equal(mealCost('cook','home'),4);
  assert.equal(mealCost('relax','cafe'),0);
  assert.ok(companyDemand(20)>companyDemand(100),'定价越高需求越低');
  const company={price:20,level:1,reputation:0};
  assert.ok(companyDailyRevenue(company)>0);
  assert.ok(companyProjectRevenue(company,120)>companyProjectRevenue(company,60));
  const branched={...company,branches:['bookstore']};
  assert.ok(companyDailyRevenue(branched)>companyDailyRevenue(company),'开分店应提高每日营收');
  assert.ok(companyProjectRevenue(branched,120)>companyProjectRevenue(company,120),'开分店应提高项目收入');
  const stats=economyStats({residents:[{money:10},{money:30}],transactions:[{type:'company-revenue',amount:8},{type:'company-sale',amount:5},{type:'meal',amount:2}],companies:[{status:'active',price:20}]});
  assert.equal(stats.avgMoney,20);
  assert.equal(stats.totalMoney,40);
  assert.equal(stats.totalEarned,13);
  assert.equal(stats.totalSpent,2);
  assert.equal(stats.companyCount,1);
});

test('存档迁移：现有居民获得钱包、人物主线和开公司想法，玩家镇民已删除',async t=>{
  const chat=(api,{messages})=>({thought:'先看看。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const {app,admin}=await setup(t,chat);
  const state=await admin('/api/state');
  assert.equal(state.status,200);
  assert.equal(state.body.residents.length,6);
  for(const r of state.body.residents){
    assert.equal(r.money,CURRENCY.startingResident);
    assert.equal(r.wage,undefined,'不再有固定时薪');
    assert.ok(r.mainline?.identity,`${r.name} 应有人物主线`);
    assert.ok(r.companyAmbition,`${r.name} 应有开公司的想法`);
  }
  assert.equal(state.body.player,undefined,'玩家镇民已删除');
  assert.equal(state.body.world.economy.totalMoney,state.body.residents.reduce((s,r)=>s+r.money,0));
  assert.equal(state.body.world.economy.currency.name,'纯纯币');
  assert.equal(state.body.world.economy.transactionCount,0);
  assert.ok(Array.isArray(state.body.world.economy.companies));
  assert.equal(app.store.world.residents.every(r=>r.money===CURRENCY.startingResident),true);
});

test('居民可以开公司、经营公司赚项目收入（不再有固定工资）',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {diary:'今天开公司。',say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'开自己的设计工作室，并开始做项目。',place:'home',activity:'工作',action:'经营自己的设计工作室，画完客户的海报',duration:60,mood:'专注',company:{action:'found',name:'阿澈的设计工作室',type:'设计工作室',product:'海报与插画',price:24,place:'home'}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  a.money=200;a.location='home';a.status='idle';a.action='';a.nextThinkAt=world.clock;
  for(const r of world.residents)if(r.id!==a.id)r.nextThinkAt=world.clock+100000;
  app.engine.setSpeed(4);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.events.some(e=>e.type==='company'&&/项目收入/.test(e.text));
  });
  app.engine.setPaused(true);
  const s=await admin('/api/state');
  const after=s.body.residents.find(r=>r.id===a.id);
  assert.ok(after.company,'应绑定自己的公司');
  assert.equal(after.company.type,'设计工作室');
  assert.ok(after.money>180,`开公司花 20 启动资金，经营项目应回本一部分，实际 ${after.money}`);
  assert.ok(s.body.world.economy.transactions.some(t=>t.type==='company-setup'&&t.from===a.id));
  assert.ok(s.body.world.economy.transactions.some(t=>t.type==='company-project'&&t.to===a.id));
  assert.ok(!s.body.world.economy.transactions.some(t=>t.type==='wage'),'不应再有工资交易');
  assert.ok(s.body.events.some(e=>e.type==='company'&&/项目收入/.test(e.text)));
});

test('居民可以自由购买和赠予，钱不够时不会扣款',async t=>{
  let mode='buy';
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {diary:'今天花了点钱。',say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈'&&mode==='buy')return {thought:'买点东西，再送小满一点。',place:'home',activity:'整理东西',action:'在家整理东西',duration:20,mood:'轻松',purchase:{item:'一张明信片',amount:8},gift:{to:'小满',amount:5}};
    if(nameOf(messages)==='阿澈'&&mode==='poor')return {thought:'钱不够还想买。',place:'home',activity:'整理东西',action:'在家整理东西',duration:20,mood:'无奈',purchase:{item:'贵东西',amount:99999}};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  a.money=100;b.money=160;a.status='idle';a.nextThinkAt=world.clock;a.location='home';
  b.location='home';b.status='idle';b.nextThinkAt=world.clock+100000;
  for(const r of world.residents)if(r.id!==a.id)r.nextThinkAt=world.clock+100000;
  app.engine.setSpeed(4);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.world.economy.transactions.some(t=>t.type==='purchase'&&t.from===a.id);
  });
  let s=await admin('/api/state');
  assert.equal(s.body.residents.find(r=>r.id===a.id).money,87,'100 - 8 购买 - 5 赠予 = 87');
  assert.equal(s.body.residents.find(r=>r.id===b.id).money,165,'小满收到 5 币');
  assert.ok(s.body.world.economy.transactions.some(t=>t.type==='gift'&&t.from===a.id&&t.to===b.id&&t.amount===5));
  assert.ok(s.body.events.some(e=>e.type==='spend'&&e.text.includes('明信片')));
  assert.ok(s.body.events.some(e=>e.type==='gift'&&e.text.includes('小满')));
  // 钱不够的购买不会扣款
  app.engine.setPaused(true);
  a.money=3;a.status='idle';a.nextThinkAt=world.clock;a.location='home';mode='poor';
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const st=await admin('/api/state');
    const res=st.body.residents.find(r=>r.id===a.id);
    return res?.action==='在家整理东西'||res?.lastAction==='在家整理东西';
  });
  app.engine.setPaused(true);
  s=await admin('/api/state');
  assert.equal(s.body.residents.find(r=>r.id===a.id).money,3,'买不起时不应扣钱');
  assert.ok(!s.body.world.economy.transactions.some(t=>t.note?.includes('贵东西')));
});

test('用户只能对话引导：居民可以拒绝，用户不能直接买/送/移动',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('用户（访客）'))return {say:'建议我听到了，但我现在想先自己待着。',end:true};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const b=world.residents.find(r=>r.name==='小满');
  const before={location:b.location,action:b.action,money:b.money,job:b.job};
  const res=await admin('/api/user/chat',{method:'POST',body:{residentId:b.id,message:'建议你去咖啡店工作，再送我一点钱。'}});
  assert.equal(res.status,200,JSON.stringify(res.body));
  assert.match(res.body.reply,/自己待着/);
  const after=await admin('/api/state');
  const afterB=after.body.residents.find(r=>r.id===b.id);
  assert.equal(afterB.location,before.location,'用户不能移动居民');
  assert.equal(afterB.action,before.action,'用户不能直接改居民行动');
  assert.equal(afterB.money,before.money,'用户不能直接改居民钱包');
  assert.equal(afterB.job,before.job,'用户不能直接换居民工作');
  assert.equal(after.body.playerChats[b.id].messages[0].name,'用户');
  assert.equal((await admin('/api/player/buy',{method:'POST',body:{itemId:'latte'}})).status,404);
  assert.equal((await admin('/api/player/gift',{method:'POST',body:{residentId:b.id,amount:10}})).status,404);
  assert.equal((await admin('/api/player/move',{method:'POST',body:{location:'plaza'}})).status,404);
});

test('每天 06:00 自动扣房租',async t=>{
  const chat=(api,{messages})=>({thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  world.clock=359; // 第 1 天 05:59，下一次 tick 跨过 06:00
  for(const r of world.residents){r.lastRentDay=0;r.nextThinkAt=world.clock+100000}
  app.engine.setSpeed(1);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.world.economy.transactions.some(t=>t.type==='rent');
  });
  app.engine.setPaused(true);
  const s=await admin('/api/state');
  assert.equal(s.body.residents.every(r=>r.money===CURRENCY.startingResident-CURRENCY.dailyRent),true);
  assert.equal(s.body.world.economy.transactions.filter(t=>t.type==='rent').length,6);
  assert.ok(s.body.world.economy.totalSpent>=CURRENCY.dailyRent*6);
});

test('设施真正有用：睡觉会使用床并恢复精力；匹配不到设施时不影响行动',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('用户（访客）')||system.includes('面对面说话')||system.includes('日记'))return {diary:'睡了一觉。',say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'太累了，先睡一觉。',place:'home',activity:'睡觉',action:'回房间睡一觉',duration:120,mood:'困倦'};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  world.clock=8*60;
  a.location='home';a.status='idle';a.activity=null;a.action='';a.needs.energy=20;a.nextThinkAt=world.clock;
  for(const r of world.residents)if(r.id!==a.id)r.nextThinkAt=world.clock+100000;
  app.engine.setSpeed(4);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.residents.find(r=>r.id===a.id)?.lastFacility;
  });
  app.engine.setPaused(true);
  const s=await admin('/api/state');
  const after=s.body.residents.find(r=>r.id===a.id);
  assert.ok(after.lastFacility?.name);
  assert.ok(after.lastFacility.effects.energy>0);
  assert.ok(after.needs.energy>20,'使用了设施后精力应高于 20（设施加成 + 自然恢复）');
  assert.ok(s.body.events.some(e=>e.type==='action'&&e.text.includes('用了')));
  // 露天公园没有室内设施，不会凭空生成设施加成
  assert.equal(facilityForActivity(world,'park','sleep'),null);
  // 咖啡馆吃饭匹配到店内设施
  const cafe=facilityForActivity(world,'cafe','eat');
  assert.ok(cafe?.name);
  assert.ok(cafe.effects.hunger>0);
});

test('没有强制作息：低精力也不会被系统替居民按倒睡觉，活动可自由填写',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return {diary:'夜里写诗。',say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'半夜突然想写诗。',place:'park',activity:'在公园写诗',action:'在公园长椅上写诗',duration:20,mood:'清醒'};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  world.clock=2*60; // 凌晨 2 点，旧版本会强制睡觉
  a.location='park';a.status='idle';a.activity=null;a.action='';a.needs.energy=5;a.needs.hunger=5;a.nextThinkAt=world.clock;
  for(const r of world.residents)if(r.id!==a.id)r.nextThinkAt=world.clock+100000;
  app.engine.setSpeed(4);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.events.some(e=>e.type==='action'&&e.actorIds?.includes(a.id)&&e.text.includes('写诗'));
  },15000);
  app.engine.setPaused(true);
  assert.ok(!app.store.world.events.some(e=>e.type==='action'&&e.actorIds?.includes(a.id)&&e.text.includes('回房间睡觉')));
});

test('兴趣去重：相同主题不会刷满列表，最多保留 8 个',()=>{
  let r=addInterestUnique([],'编程');
  assert.deepEqual(r.list,['编程']);
  assert.equal(r.added,true);
  r=addInterestUnique(r.list,'编程');
  assert.deepEqual(r.list,['编程'],'完全相同不应重复');
  assert.equal(r.added,false);
  r=addInterestUnique(r.list,'一起看流星雨');
  r=addInterestUnique(r.list,'拍摄流星雨');
  r=addInterestUnique(r.list,'流星雨摄影');
  assert.equal(r.list.filter(x=>x.includes('流星雨')).length,1,'同主题只保留一个');
  // 不同兴趣可以共存
  r=addInterestUnique(r.list,'咖啡拉花');
  r=addInterestUnique(r.list,'园艺');
  assert.ok(r.list.includes('咖啡拉花'));
  assert.ok(r.list.includes('园艺'));
  // 超过 8 个会裁剪最旧的
  const words=['编程','咖啡','园艺','钓鱼','吉他','游泳','书法','下棋','烘焙','徒步','天文','木工'];
  let acc=[];
  for(const w of words)acc=addInterestUnique(acc,w).list;
  assert.equal(acc.length,8,'最多 8 个');
});

test('银行利息每天只结算一次，不会每个 tick 复利爆炸',async t=>{
  const chat=(api,{messages})=>({thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  a.debt=5000;a.savings=5000;a.money=1000;
  world.clock=359; // 05:59，下一次 tick 跨过 06:00
  for(const r of world.residents){r.lastRentDay=0;r.nextThinkAt=world.clock+100000}
  app.engine.setSpeed(1);
  app.engine.setPaused(false);
  // 让引擎跑过 06:00 并再空转几秒（多个 tick），观察欠款是否只增一次利息。
  await waitFor(async()=>{
    const s=await admin('/api/state');
    return s.body.world.economy.transactions.some(t=>t.type==='rent');
  });
  await sleep(2500); // 再空转约 2.5 秒，覆盖多个 tick
  app.engine.setPaused(true);
  const s=await admin('/api/state');
  const after=s.body.residents.find(r=>r.id===a.id);
  // 欠款 5000 × 0.001 = 5，只应增加一次利息；之后自动还债会再减少一部分。
  const debtInterest=s.body.world.economy.transactions.filter(t=>t.type==='interest'&&t.from===a.id);
  assert.equal(debtInterest.length,1,'欠款利息每天只结算一次');
  assert.ok(after.debt<5100,'欠款不能被多个 tick 复利滚大');
  assert.ok(after.debt<5005,'有现金时应自动偿还一部分欠款');
});

test('银行与余额不为负：存款/取款/借款，吃饭不够时转成欠款',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('用户（访客）')||system.includes('面对面说话')||system.includes('日记'))return {diary:'今天去银行。',say:'你好。',end:true,summary:'聊了聊。',a:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'},b:{memory:'聊了。',affinityDelta:1,trustDelta:1,label:'朋友'}};
    if(nameOf(messages)==='阿澈')return {thought:'去银行存点钱。',place:'home',activity:'relax',action:'去银行存钱',duration:30,mood:'平静',bank:{action:'deposit',amount:40}};
    if(nameOf(messages)==='小满')return {thought:'去咖啡馆吃顿饭。',place:'cafe',activity:'eat',action:'去咖啡馆吃简餐',duration:30,mood:'放松'};
    return {thought:'先待着。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'};
  };
  const {app,admin}=await setup(t,chat);
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  a.money=100;a.savings=0;a.debt=0;a.location='home';a.status='idle';a.action='';a.nextThinkAt=world.clock;
  b.money=5;b.savings=0;b.debt=0;b.location='cafe';b.status='idle';b.action='';b.nextThinkAt=world.clock;
  for(const r of world.residents)if(r.id!==a.id&&r.id!==b.id)r.nextThinkAt=world.clock+100000;
  app.engine.setSpeed(4);
  app.engine.setPaused(false);
  await waitFor(async()=>{
    const s=await admin('/api/state');
    const ra=s.body.residents.find(x=>x.id===a.id);
    const rb=s.body.residents.find(x=>x.id===b.id);
    return ra.savings>0&&rb.debt>0;
  });
  app.engine.setPaused(true);
  const s=await admin('/api/state');
  const afterA=s.body.residents.find(x=>x.id===a.id);
  const afterB=s.body.residents.find(x=>x.id===b.id);
  assert.equal(afterA.savings,40,'阿澈存了 40');
  assert.equal(afterA.money,60,'阿澈现金剩 60');
  assert.ok(afterA.debt>=0);
  assert.ok(afterB.money>=0,'余额永不为负');
  assert.equal(afterB.debt,3,'吃饭 8 币、身上 5 币，差额 3 记入欠款');
  assert.ok(s.body.world.economy.transactions.some(t=>t.type==='deposit'));
  assert.ok(s.body.world.economy.transactions.some(t=>t.type==='debt'));
  assert.ok(s.body.world.economy.residentSavings>=40);
  assert.ok(s.body.world.economy.residentDebt>=3);
});
