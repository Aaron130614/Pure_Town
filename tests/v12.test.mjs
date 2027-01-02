import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {Engine} from '../server/engine.mjs';
import {companyIncomeBreakdown,companyDailyRevenue,CURRENCY} from '../shared/economy.mjs';
import {designCompanyInterior,companyInteriorTheme} from '../shared/companyInteriors.mjs';
import {interiorFor,residentFloorIndex} from '../shared/interiors.mjs';
import {interiorFloorObjects} from '../public/interior.js';
import {getHoliday,holidayList,holidayContexts,holidayPrompt} from '../shared/holidays.mjs';
import {routineFor} from '../shared/life.mjs';
import {buildLocalTownReport} from '../shared/reports.mjs';
import {townPaperMessages} from '../server/prompts.mjs';

const API={endpoint:'http://mock.local/v1/chat/completions',model:'mock',key:'',style:'openai',timeout:5000};
function makeStore(t){
  const dir=mkdtempSync(join(tmpdir(),'puretown-v12-'));
  const store=new Store(dir,{PURETOWN_API_BASE:'http://mock.local/v1',PURETOWN_API_MODEL:'mock',PURETOWN_SECRET:'test-secret-for-v12-test'});
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return store;
}

test('公司进账明细：市场营收、租金、股东分红和老板净额可以逐项对上',()=>{
  const company={name:'测试科技公司',type:'科技公司',product:'软件',price:20,level:2,reputation:30,customers:30,branches:['bookstore'],promoUntil:100,promoBoost:0.2};
  const b=companyIncomeBreakdown(company,50);
  assert.equal(b.base,10);
  assert.equal(b.levelBonus,10);
  assert.equal(b.reputationBonus,4.5);
  assert.equal(b.branchBonus,6);
  assert.equal(b.promo,0.2);
  assert.equal(b.priceFactor,1);
  assert.equal(b.scale,7);
  assert.ok(Math.abs(b.demand-(1.3-20/60))<1e-9);
  assert.equal(b.crowd,1.5);
  assert.equal(b.revenue,Math.max(1,Math.round((10+10+4.5+6)*1.2*b.demand*1.5*7)));
  assert.equal(b.revenue,companyDailyRevenue(company,50));
  assert.equal(b.rent,CURRENCY.companyRentPerDay+CURRENCY.branchRentPerDay);
  assert.equal(b.shareholderShare,Math.round(b.revenue*b.outsideStake));
  assert.equal(b.ownerNet,b.revenue-b.shareholderShare-b.rent);
  assert.ok(b.projectFormula.includes('项目收入'));
});

test('公司业务主题室内：AI 按业务重新布置，并可按公司读取',()=>{
  assert.equal(companyInteriorTheme({name:'毛毛摄影公司',type:'摄影',product:'拍摄'}),'photo');
  assert.equal(companyInteriorTheme({name:'华尔街之狼公司',type:'金融预测工作室',product:'金融预测'}),'consult');
  assert.equal(companyInteriorTheme({name:'海莹卓玛的魔法师工作室',type:'魔法师工作室',product:'自己的产品/服务'}),'magic');
  const design=designCompanyInterior({name:'毛毛摄影公司',type:'摄影',product:'拍摄'},null);
  assert.equal(design.style,'photo');
  assert.equal(design.floors.length,2);
  for(const f of design.floors){
    assert.ok(f.rooms.length>=3);
    for(const r of f.rooms){assert.ok(r.facilities.length>=3);assert.ok(r.facilities.length<=5);}
  }
  const world={companies:[{id:'c1',ownerId:'r1',status:'active',name:'毛毛摄影公司',type:'摄影',product:'拍摄',locationId:'store',interior:design}],buildings:[],towns:[]};
  const plan=interiorFor(world,'store','c1');
  const base=interiorFor(world,'store');
  assert.ok(plan.subtitle.includes('AI 按业务重新布置'));
  assert.equal(plan.floors.length,2);
  assert.equal(plan.companyId,'c1');
  assert.notDeepEqual(plan.floors,base.floors);
});

test('用户点击室内物件会写进居民记忆、关系和动态',async t=>{
  const store=makeStore(t);
  const chat=async()=>({thought:'先看看。',place:'home',activity:'relax',action:'在家休息',duration:60,mood:'平静'});
  const engine=new Engine({store,chat,resolve:()=>API,concurrency:1});
  t.after(()=>engine.stop());
  engine.seedDemo();
  const world=store.world;
  for(const r of world.residents){r.location='home';r.moving=null;r.status='idle';}
  const plan=interiorFor(world,'home');
  const r=world.residents.find(x=>residentFloorIndex(x,plan)===0);
  assert.ok(r,'应有居民在公寓一层');
  const obj=interiorFloorObjects(plan,0)[0];
  const beforeAffinity=Number(r.relations?.player?.affinity)||0;
  const beforeMemories=r.memories?.length||0;
  const result=engine.userInteractObject({id:'tester',displayName:'测试用户'},{locationId:'home',floor:0,objectId:obj.id,companyId:''});
  assert.equal(result.changed,true);
  assert.ok(Number(r.relations.player.affinity)>beforeAffinity);
  assert.ok(r.memories.length>beforeMemories);
  assert.ok(r.memories.some(m=>String(m.text||m.content||'').includes('测试用户')));
  assert.ok(world.events.some(e=>e.type==='player'&&e.text.includes('测试用户')&&e.text.includes(obj.name)));
  const second=engine.userInteractObject({id:'tester',displayName:'测试用户'},{locationId:'home',floor:0,objectId:obj.id,companyId:''});
  assert.equal(second.changed,false);
});

test('节日：新增节日与节前节后 AI 提示',()=>{
  const ids=holidayList().map(h=>h.id);
  for(const id of ['lichun','longtaitou','reading','chongyang','laba','xiaonian']) assert.ok(ids.includes(id),'缺少节日 '+id);
  assert.equal(getHoliday(new Date('2027-01-15T12:00:00+08:00')).id,'laba');
  assert.equal(getHoliday(new Date('2027-02-04T12:00:00+08:00')).id,'lichun');
  assert.equal(getHoliday(new Date('2027-03-09T12:00:00+08:00')).id,'longtaitou');
  const before=holidayPrompt(new Date('2027-01-13T12:00:00+08:00'));
  assert.ok(before.includes('腊八节')&&before.includes('还有2天'));
  const after=holidayPrompt(new Date('2027-01-16T12:00:00+08:00'));
  assert.ok(after.includes('腊八节')&&after.includes('余温'));
  const both=holidayContexts(new Date('2027-03-07T12:00:00+08:00')).map(h=>h.id);
  assert.ok(both.includes('women')&&both.includes('longtaitou'));
  const overlap=holidayContexts(new Date('2027-10-08T12:00:00+08:00')).map(h=>h.id);
  assert.ok(overlap.includes('chongyang'));
});

test('小镇日报：本地草稿与 AI 润色提示',()=>{
  const world={
    clock:2000,
    residents:[
      {id:'a',name:'甲',money:10,savings:50,debt:0,activity:'work'},
      {id:'b',name:'乙',money:20,savings:0,debt:120,activity:'relax'}
    ],
    companies:[{id:'c',name:'甲的工作室',ownerId:'a',status:'active',totalRevenue:100,customers:5,type:'设计',product:'平面设计'}],
    events:[{clock:1900,type:'action',text:'甲 在公园散步。'}],
    reports:[{clock:1800}]
  };
  const r=buildLocalTownReport(world,{date:'2027-01-02',slot:'09:00',slotLabel:'早报',now:new Date('2027-01-02T09:00:00+08:00').getTime()});
  assert.equal(r.key,'paper-2027-01-02-09:00');
  assert.ok(r.title.includes('早报'));
  assert.equal(r.slotLabel,'早报');
  assert.ok(r.highlights.length>=3);
  assert.ok(r.highlights.some(h=>h.includes('存钱')));
  assert.ok(r.text.length>20);
  const msgs=townPaperMessages(world,r);
  assert.equal(msgs.length,2);
  assert.ok(msgs[0].content.includes('小镇日报'));
  assert.ok(msgs[1].content.includes('2027-01-02'));
  assert.ok(msgs[1].content.includes('甲的工作室'));
  const evening=buildLocalTownReport(world,{date:'2027-01-02',slot:'21:00',slotLabel:'晚报',now:new Date('2027-01-02T21:00:00+08:00').getTime()});
  assert.equal(evening.key,'paper-2027-01-02-21:00');
  assert.equal(evening.slotLabel,'晚报');
  assert.ok(evening.title.includes('晚报'));
});

test('居民档案的钱包区不再塞入居民/公司信息和原始 SVG',()=>{
  const app=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
  assert.ok(!app.includes('esc(companyLine)'),'钱包区不应转义公司信息（会显示原始 SVG）');
  assert.ok(!app.includes('companyLine'),'居民/公司信息不应再塞进钱包区');
  assert.ok(app.includes('<h4>钱包 · 最近交易</h4>'));
});

test('有公司的居民：作息里的工作地点跟着公司走，不在公寓里',()=>{
  const blocks=routineFor({identity:'创业者',job:'创业者'},{place:'store',label:'纯纯的科技公司'});
  assert.ok(blocks.some(b=>b.place==='store'&&b.label.includes('纯纯的科技公司')),'工作块应指向公司所在的创业空间');
  assert.ok(!blocks.some(b=>b.place==='home'&&/工作|创作/.test(b.label)),'工作/创作不应还写在公寓');
});
