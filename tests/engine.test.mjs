import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,normalizeActivity} from '../server/engine.mjs';

test('未知活动类型会按关键词映射为合法活动',()=>{
  assert.equal(normalizeActivity('sleep'),'sleep');
  assert.equal(normalizeActivity('躺床上发呆'),'relax');
  assert.equal(normalizeActivity('看书'),'read');
  assert.equal(normalizeActivity('去咖啡馆'),'eat');
  assert.equal(normalizeActivity('和朋友聊天'),'social');
  assert.equal(normalizeActivity('完全未知','下楼散步'),'exercise');
  assert.equal(normalizeActivity(''),'relax');
});

test('服务重启会释放中断的思考与对话状态',()=>{
  const world={
    clock:600,paused:true,serial:0,events:[],
    residents:[
      {id:'a',name:'甲',status:'thinking',chatId:null,moving:null,plan:null,actionUntil:null,action:''},
      {id:'b',name:'乙',status:'chatting',chatId:'c1',moving:null,plan:null,actionUntil:null,action:'聊天'},
      {id:'c',name:'丙',status:'acting',chatId:null,moving:null,plan:null,actionUntil:660,action:'休息'}
    ],
    conversations:[{id:'c1',ended:null,members:['a','b'],messages:[],status:'chatting'}]
  };
  let saved=0;
  const store={world,db:{},saveWorld(){saved++}};
  const engine=new Engine({store,chat:async()=>{},resolve:()=>null});
  assert.equal(world.residents[0].status,'idle');
  assert.equal(world.residents[1].status,'idle');
  assert.equal(world.residents[1].chatId,null);
  assert.equal(world.residents[2].status,'acting');
  assert.equal(world.conversations[0].ended,600);
  assert.equal(world.conversations[0].status,'stopped');
  assert.ok(world.events.some(e=>e.type==='system'&&e.text.includes('服务重启')));
  assert.ok(saved>=1);
  assert.ok(engine);
});

test('诊所、镇公所、学堂会被移除，原建筑里的居民迁回公寓',()=>{
  const world={
    clock:600,paused:true,serial:0,events:[],
    buildings:[
      {id:'plot-n',plotId:'plot-n',kind:'school',name:'纯纯学堂',built:true},
      {id:'plot-w2',plotId:'plot-w2',kind:'townhall',name:'镇公所',built:true},
      {id:'plot-e',plotId:'plot-e',kind:'clinic',name:'青禾诊所',built:true}
    ],
    residents:[
      {id:'a',name:'甲',location:'plot-w2',job:'公职',homeId:'home',status:'idle',chatId:null,moving:null,plan:null,actionUntil:null,action:'在镇公所办事'},
      {id:'b',name:'乙',location:'plot-nw',job:'画师',homeId:'home',status:'idle',chatId:null,moving:null,plan:null,actionUntil:null,action:'在空地写生'}
    ],
    conversations:[]
  };
  const store={world,db:{},saveWorld(){}};
  const engine=new Engine({store,chat:async()=>{},resolve:()=>null});
  assert.equal(world.buildings.length,0,'三种建筑应被移除');
  assert.equal(world.residents[0].location,'home','原镇公所里的居民应迁回公寓');
  assert.match(world.residents[0].action,/原来的建筑被拆除/);
  assert.equal(world.residents[1].location,'plot-nw','其他空地不受影响');
  assert.ok(engine);
});
