import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {Engine} from '../server/engine.mjs';
import {companyIncomeBreakdown,companyDailyRevenue,CURRENCY} from '../shared/economy.mjs';
import {designCompanyInterior,companyInteriorTheme} from '../shared/companyInteriors.mjs';
import {interiorFor,residentFloorIndex} from '../shared/interiors.mjs';
import {interiorFloorObjects} from '../public/interior.js';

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
  assert.equal(b.base,4);
  assert.equal(b.levelBonus,4);
  assert.equal(b.reputationBonus,1.5);
  assert.equal(b.branchBonus,3);
  assert.equal(b.promo,0.2);
  assert.ok(Math.abs(b.demand-(1.3-20/60))<1e-9);
  assert.equal(b.crowd,1.5);
  assert.equal(b.revenue,Math.max(1,Math.round((4+4+1.5+3)*(1.2)*b.demand*1.5)));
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
