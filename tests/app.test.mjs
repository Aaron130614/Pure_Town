import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../server/app.mjs';

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

function fakeChat(api,{messages}){
  const system=messages.find(m=>m.role==='system')?.content||'';
  const user=messages.find(m=>m.role==='user')?.content||'';
  if(system.includes('社会关系观察员')){
    return {
      summary:'两个人聊了咖啡和今天的心情。',
      a:{memory:'我和室友聊了咖啡和今天的心情。',affinityDelta:4,trustDelta:2,label:'朋友',newInterest:'',growth:''},
      b:{memory:'我和室友聊了咖啡和今天的心情。',affinityDelta:3,trustDelta:1,label:'朋友',newInterest:'',growth:''}
    };
  }
  if(system.includes('面对面说话')){
    return {say:'这里的咖啡有点苦，不过和你聊天挺开心的。',end:false};
  }
  if(system.includes('用户（访客）')){
    return {say:'谢谢你的建议，我会自己想想看。',end:false};
  }
  if(system.includes('日记')||user.includes('请写今天的日记')){
    return {diary:'今天认识了新室友，也记住了咖啡的味道。',newInterest:'',growth:''};
  }
  const name=(system.match(/居民(.+?)。/)||[])[1]||'';
  const durations={'阿澈':15,'小满':120,'知夏':90,'周野':110,'唐糖':100,'苏禾':130};
  return {
    thought:'今天想先去看看咖啡馆，顺便认识一下新室友。',
    place:'cafe',activity:'eat',duration:durations[name]||60,mood:'放松',
    talkTo:name==='阿澈'?'小满':null
  };
}
function failChat(){throw new Error('故意断开的模型')}
function noPlaceChat(api,{messages}){
  const system=messages.find(m=>m.role==='system')?.content||'';
  if(system.includes('日记'))return {diary:'今天在窗边坐了一会儿。',newInterest:'',growth:''};
  return {thought:'我想在窗边坐一会儿。',place:'',activity:'relax',action:'在窗边坐一会儿',duration:30,mood:'平静',talkTo:null};
}

async function setup(t,chat,env={}){
  const dir=mkdtempSync(join(tmpdir(),'puretown-test-'));
  const app=createApp({
    dataDir:dir,
    env:{PURETOWN_API_BASE:'http://mock.local/v1',PURETOWN_API_MODEL:'mock-model',PURETOWN_AUTO_RESUME:'0',...env},
    chat,concurrency:2,autostart:false
  });
  app.engine.start();
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+app.server.address().port;
  t.after(async()=>{
    app.engine.stop();
    await new Promise(resolve=>app.server.close(resolve));
    rmSync(dir,{recursive:true,force:true});
  });
  function session(){
    let cookie='';
    return async(path,{method='GET',body}={})=>{
      const headers={};
      if(cookie)headers.cookie=cookie;
      if(body!==undefined)headers['Content-Type']='application/json';
      const res=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
      const setCookie=res.headers.getSetCookie?.()||[];
      for(const item of setCookie)if(item.startsWith('puretown_session='))cookie=item.split(';')[0];
      let data={};try{data=await res.json()}catch{}
      return {status:res.status,body:data};
    };
  }
  function start({speed=4}={}){
    app.engine.setSpeed(speed);
    app.engine.setPaused(false);
  }
  function pause(){app.engine.setPaused(true)}
  return {dir,app,base,session,start,pause};
}

test('账号、居民、用户对话和世界运行都能走通（无管理员/邀请码）',async t=>{
  const {dir,app,base,session,start,pause}=await setup(t,fakeChat);
  const home=await fetch(base+'/');
  assert.equal(home.status,200);
  assert.match(await home.text(),/纯纯镇/);
  assert.equal((await fetch(base+'/app.js')).status,200);
  assert.equal((await fetch(base+'/assets/map.svg')).status,200);
  assert.equal((await fetch(base+'/OLLAMA.md')).status,200);
  const alice=session(),bob=session(),anon=session();
  // 注册不再需要邀请码，第一个账号也不是管理员
  const first=await alice('/api/auth/register',{method:'POST',body:{username:'alice',displayName:'爱丽丝',password:'password123'}});
  assert.equal(first.status,201);
  assert.equal(first.body.user.role,undefined);
  assert.equal(first.body.first,undefined);
  const pub=await alice('/api/public');
  assert.equal(pub.body.inviteRequired,undefined);
  const second=await bob('/api/auth/register',{method:'POST',body:{username:'bob',displayName:'鲍勃',password:'password456'}});
  assert.equal(second.status,201);
  assert.equal((await anon('/api/state')).status,401);

  // 居民：默认每位用户最多 1 位，可建自己的、不能改别人的
  const r1=await alice('/api/residents',{method:'POST',body:{name:'小北',identity:'测试员',job:'测试员',personality:'谨慎',goal:'观察'}});
  assert.equal(r1.status,201,JSON.stringify(r1.body));
  const r2=await alice('/api/residents',{method:'POST',body:{name:'小南',identity:'测试员',job:'测试员',personality:'谨慎',goal:'观察'}});
  assert.equal(r2.status,400);
  assert.match(r2.body.error,/最多创建 1 位居民/);
  const rb=await bob('/api/residents',{method:'POST',body:{name:'小西',identity:'测试员',job:'测试员',personality:'谨慎',goal:'观察'}});
  assert.equal(rb.status,201);
  assert.equal((await alice('/api/residents/'+r1.body.id,{method:'PATCH',body:{name:'小北改'}})).status,200);
  assert.equal((await bob('/api/residents/'+r1.body.id,{method:'PATCH',body:{name:'被篡改'}})).status,403);

  // 管理员后台、实验台、世界控制接口已移除
  assert.equal((await alice('/api/lab')).status,404);
  assert.equal((await alice('/api/control',{method:'POST',body:{cmd:'pause'}})).status,404);
  assert.equal((await alice('/api/admin/invites')).status,404);
  assert.equal((await alice('/api/admin/users',{method:'POST',body:{}})).status,404);

  // 用户对话只能引导，不能移动/改钱包/改职业
  const state=await alice('/api/state');
  const res=state.body.residents.find(r=>r.id===r1.body.id);
  const before={location:res.location,action:res.action,money:res.money,job:res.job};
  const chat=await alice('/api/user/chat',{method:'POST',body:{residentId:res.id,message:'你好，今天过得怎么样？'}});
  assert.equal(chat.status,200,JSON.stringify(chat.body));
  assert.ok(chat.body.reply);
  const after=await alice('/api/state');
  assert.equal(after.body.playerChats[res.id].messages.length,2);
  assert.equal(after.body.playerChats[res.id].messages[0].name,'用户');
  const afterRes=after.body.residents.find(r=>r.id===res.id);
  assert.equal(afterRes.playerTalks,1);
  assert.equal(afterRes.location,before.location);
  assert.equal(afterRes.action,before.action);
  assert.equal(afterRes.money,before.money);
  assert.equal(afterRes.job,before.job);
  assert.equal((await alice('/api/player/move',{method:'POST',body:{location:'plaza'}})).status,404);

  pause();
});

test('每位用户的居民上限可以通过 PURETOWN_MAX_RESIDENTS 配置',async t=>{
  const {session}=await setup(t,fakeChat,{PURETOWN_MAX_RESIDENTS:'2'});
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  const st=await user('/api/state');
  assert.equal(st.body.me.residentLimit,2);
  assert.equal((await user('/api/residents',{method:'POST',body:{name:'居民一',identity:'镇民',job:'镇民',personality:'友善',goal:'生活'}})).status,201);
  assert.equal((await user('/api/residents',{method:'POST',body:{name:'居民二',identity:'镇民',job:'镇民',personality:'友善',goal:'生活'}})).status,201);
  const third=await user('/api/residents',{method:'POST',body:{name:'居民三',identity:'镇民',job:'镇民',personality:'友善',goal:'生活'}});
  assert.equal(third.status,400);
  assert.match(third.body.error,/最多创建 2 位居民/);
});

test('世界在访问 /api/state 时自动继续（开源版默认自动运行）',async t=>{
  const {session,app}=await setup(t,fakeChat,{PURETOWN_AUTO_RESUME:'1'});
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  assert.equal(app.store.world.paused,true,'刚启动时先暂停，避免无人在线时空转');
  const st=await user('/api/state');
  assert.equal(st.status,200);
  assert.equal(st.body.world.paused,false,'访问 /api/state 后世界应自动继续');
});

test('镇民自治、示例居民、岗位自动生成',async t=>{
  const {session,app,start,pause}=await setup(t,fakeChat);
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  start();
  const state=await user('/api/state');
  pause();
  assert.equal(state.body.residents.length,6);
  assert.ok(state.body.residents.every(r=>r.ownerId==='town'&&r.canEdit===false),'示例居民归小镇，不能编辑');
  assert.ok(state.body.residents.every(r=>r.job),'每位居民都应有职业');
  assert.equal(state.body.residents.find(r=>r.name==='小满').job,'咖啡师');
  assert.equal((await user('/api/residents/'+state.body.residents[0].id,{method:'PATCH',body:{name:'被篡改'}})).status,403);
  assert.equal(state.body.player,undefined);
  assert.equal(state.body.world.buildings.length,0,'开局不再预置诊所、镇公所和学堂');
  assert.ok(state.body.playerChats!==undefined);
  assert.equal(state.body.admin,undefined,'state 不再包含管理员后台数据');
  assert.equal(state.body.me.isAdmin,undefined);
  const staffing=state.body.world.staffing;
  assert.ok(staffing.length>=8);
  const adults=state.body.residents.filter(r=>!r.isChild);
  assert.equal(staffing.every(s=>s.managerId&&adults.some(a=>a.id===s.managerId)),true,'每栋建筑都应有负责人');
  assert.equal(staffing.every(s=>s.employeeIds.length>=1),true,'每栋建筑都应至少有一位员工');
});

async function waitFor(fn,timeout=25000){
  const start=Date.now();
  while(Date.now()-start<timeout){
    const value=await fn();
    if(value)return value;
    await sleep(200);
  }
  throw new Error('等待超时');
}

test('居民可以自己建设，施工完成后建筑出现在地图上',async t=>{
  let appRef=null;
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return fakeChat(api,{messages});
    const name=(system.match(/居民(.+?)。/)||[])[1]||'';
    if(name==='阿澈'){
      return {thought:'一直想要一个能安静画画的角落，今天想把它盖起来。',place:'plot-sw',activity:'build',action:'去南岸空地建画室',duration:90,mood:'期待',talkTo:null,lifeEvent:null,build:{plot:'plot-sw',type:'studio',name:'阿澈的画室'}};
    }
    return {thought:'今天先按自己的节奏慢慢过。',place:'home',activity:'relax',duration:60,mood:'平静',talkTo:null,lifeEvent:null,build:null};
  };
  const {app,session,start,pause}=await setup(t,chat);
  appRef=app;
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  start();
  const built=await waitFor(async()=>{
    const state=await user('/api/state');
    const b=state.body.world?.buildings?.find(x=>x.name==='阿澈的画室');
    return b?.built?b:null;
  });
  pause();
  assert.equal(built.kind,'studio');
  assert.equal(built.plotId,'plot-sw');
  const state=await user('/api/state');
  assert.ok(state.body.world.locations.some(l=>l.id==='plot-sw'&&l.name==='阿澈的画室'),'新建筑应成为可导航地点');
  assert.ok(appRef.store.world.residents.some(r=>r.name==='阿澈'));
});

test('居民可以自己恋爱、结婚、生子',async t=>{
  let appRef=null;
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')||system.includes('面对面说话')||system.includes('日记'))return fakeChat(api,{messages});
    const name=(system.match(/居民(.+?)。/)||[])[1]||'';
    if(name==='阿澈'){
      const hasFamily=!!appRef?.store.world.families?.length;
      return {thought:hasFamily?'我们已经是夫妻了，想把日子过成一个家。':'和小满在一起很久了，今天想把心里的话说出口。',place:'home',activity:hasFamily?'family':'romance',action:hasFamily?'和小满迎接孩子':'向小满求婚',duration:30,mood:'认真',talkTo:'小满',lifeEvent:hasFamily?'haveChild':'propose',build:null};
    }
    return {thought:'今天先安静地待一会儿。',place:'home',activity:'relax',duration:60,mood:'平静',talkTo:null,lifeEvent:null,build:null};
  };
  const {app,session,start,pause}=await setup(t,chat);
  appRef=app;
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  a.relations[b.id]={label:'恋人',affinity:80,trust:80};
  b.relations[a.id]={label:'恋人',affinity:80,trust:80};
  start();
  const family=await waitFor(async()=>{
    const state=await user('/api/state');
    return state.body.world?.families?.length?state.body.world.families[0]:null;
  });
  assert.ok(family.partners.includes(a.id)&&family.partners.includes(b.id));
  const child=await waitFor(async()=>{
    const state=await user('/api/state');
    return state.body.residents.find(r=>r.isChild&&r.parents?.includes(a.id))||null;
  });
  assert.ok(child.name);
  pause();
  const after=await user('/api/state');
  assert.equal(after.body.residents.length,7);
  assert.ok(after.body.world.families[0].children.some(c=>c.id===child.id));
  assert.equal(after.body.residents.find(r=>r.id===a.id).relations[child.id].label,'家人');
});

test('一次真正被触动的对话，可以自然改变镇民的目标、性格与说话方式',async t=>{
  const chat=(api,{messages})=>{
    const system=messages.find(m=>m.role==='system')?.content||'';
    if(system.includes('社会关系观察员')){
      return {
        summary:'两个人认真聊了彼此在意的事，阿澈第一次把心里的想法说清楚。',
        a:{memory:'我和小满聊了很久，第一次把想办画展的事说出口。',affinityDelta:6,trustDelta:5,label:'朋友',newInterest:'画展',growth:'更愿意表达',goalUpdate:'在小镇办一次自己的小型画展',personalityUpdate:'更愿意主动说出在意的事',speakingUpdate:'会直接说出关心和想念'},
        b:{memory:'阿澈和我聊了他的画展，我发现自己很愿意听他讲。',affinityDelta:5,trustDelta:4,label:'朋友',newInterest:'',growth:'',goalUpdate:'',personalityUpdate:'',speakingUpdate:''}
      };
    }
    if(system.includes('面对面说话')||system.includes('日记'))return fakeChat(api,{messages});
    const name=(system.match(/居民(.+?)。/)||[])[1]||'';
    if(name==='阿澈')return {thought:'想去找小满说说最近的心事。',place:'cafe',activity:'social',action:'去街角创业找小满说话',duration:60,mood:'期待',talkTo:'小满',lifeEvent:null,build:null};
    return {thought:'今天就在咖啡馆坐一会儿。',place:'cafe',activity:'relax',duration:60,mood:'平静',talkTo:null,lifeEvent:null,build:null};
  };
  const {app,session,start,pause}=await setup(t,chat);
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  const world=app.store.world;
  const a=world.residents.find(r=>r.name==='阿澈');
  const b=world.residents.find(r=>r.name==='小满');
  a.location='cafe';b.location='cafe';a.nextThinkAt=world.clock;b.nextThinkAt=world.clock+100000;
  start();
  const changed=await waitFor(async()=>{
    const state=await user('/api/state');
    const r=state.body.residents.find(x=>x.id===a.id);
    return r?.selfChanges?.length?r:null;
  },15000);
  pause();
  assert.equal(changed.goal,'在小镇办一次自己的小型画展');
  assert.match(changed.personality,/更愿意主动说出在意的事/);
  assert.match(changed.speaking,/会直接说出关心和想念/);
  assert.ok(changed.selfChanges.some(c=>c.kind==='goal'&&c.by==='小满'));
});

test('登录、改密、退出所有设备和注册开关',async t=>{
  const {session,app}=await setup(t,fakeChat);
  const a=session(),guest=session();
  assert.equal((await a('/api/auth/register',{method:'POST',body:{username:'alice',displayName:'爱丽丝',password:'password123'}})).status,201);
  assert.equal((await a('/api/auth/logout',{method:'POST',body:{}})).status,200);
  assert.equal((await a('/api/state')).status,401);
  assert.equal((await a('/api/auth/login',{method:'POST',body:{username:'alice',password:'wrong-password'}})).status,401);
  assert.equal((await a('/api/auth/login',{method:'POST',body:{username:'alice',password:'password123'}})).status,200);
  assert.equal((await a('/api/state')).status,200);
  assert.equal((await a('/api/auth/password',{method:'POST',body:{current:'password123',password:'new-password-123'}})).status,200);
  const fresh=session();
  assert.equal((await fresh('/api/auth/login',{method:'POST',body:{username:'alice',password:'password123'}})).status,401);
  assert.equal((await fresh('/api/auth/login',{method:'POST',body:{username:'alice',password:'new-password-123'}})).status,200);
  // 注册开关只由部署环境控制（开源版没有管理员后台）
  app.store.db.settings.allowRegistration=false;
  assert.equal((await guest('/api/auth/register',{method:'POST',body:{username:'late',displayName:'迟到的人',password:'password789'}})).status,403);
  assert.equal((await guest('/api/auth/login',{method:'POST',body:{username:'alice',password:'new-password-123'}})).status,200);
  assert.equal((await fresh('/api/auth/logout-all',{method:'POST',body:{}})).status,200);
  assert.equal((await fresh('/api/state')).status,401);
});

test('模型漏填地点时留在原地，不判定为失败',async t=>{
  const {app,session,start,pause}=await setup(t,noPlaceChat);
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  start();
  await sleep(1400);
  pause();
  const state=await user('/api/state');
  assert.equal(state.body.events.some(e=>e.type==='error'),false,'不应产生错误事件');
  assert.ok(state.body.events.some(e=>e.type==='action'&&e.text.includes('在窗边坐一会儿')),'应正常产生行动');
});

test('模型失败时不会伪造台词，只标记居民卡住',async t=>{
  const {app,session,start,pause}=await setup(t,failChat);
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  app.engine.seedDemo();
  start();
  await sleep(2200);
  pause();
  const state=await user('/api/state');
  assert.ok(state.body.residents.some(r=>r.status==='error'),'应标记居民卡住');
  assert.equal(state.body.conversations.length,0,'失败时不应编造对话');
  assert.ok(state.body.server.lastError===undefined,'管理员专属错误字段已移除');
});

test('AI 助手：公开版明确说明没有社会实验/后台功能，不再硬把“实验”当成创建居民',async t=>{
  const {session,app}=await setup(t,fakeChat);
  const user=session();
  await user('/api/auth/register',{method:'POST',body:{username:'user',displayName:'用户',password:'password123'}});
  const res=await user('/api/assistant',{method:'POST',body:{text:'我想要一个传话实验',history:[{role:'assistant',content:'你想做什么？'}]}});
  assert.equal(res.status,200,JSON.stringify(res.body));
  assert.equal(res.body.action,'help');
  assert.match(res.body.reply,/公开精简版/);
  assert.match(res.body.reply,/社会实验/);
  assert.equal(app.store.db.lab,undefined,'公开版不应创建实验数据');
});
