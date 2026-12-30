import test from 'node:test';
import assert from 'node:assert/strict';
import {userConversationMessages,assistantMessages} from '../server/prompts.mjs';

test('用户对话提示词：直接回应用户最后一句，不再把旧的跑题回复塞回上下文',()=>{
  const world={clock:9*1440+230,buildings:[],residents:[],conversations:[],events:[],notices:[],families:[]};
  const me={id:'res-1',name:'纯纯',age:28,identity:'代码工程师',job:'代码工程师',
    personality:'认真、直接、有判断',speaking:'自然、简短',money:108,
    goal:'想把自己的小公司做好',location:'home',relations:{player:{label:'刚认识',affinity:0,trust:10}}};
  const user={id:'player',name:'用户',identity:'镇上的用户'};
  const conversation={at:'home',messages:[
    {from:'player',say:'你想找个员工嘛'},
    {from:'res-1',say:'今晚一起拍夜景？'}, // 旧的跑题回复
    {from:'player',say:'我问你想不想给自己公司找个员工'}
  ]};
  const messages=userConversationMessages(world,me,user,conversation);
  const system=messages.find(m=>m.role==='system')?.content||'';
  const userText=messages.find(m=>m.role==='user')?.content||'';
  assert.match(system,/必须直接回应用户最后一句/);
  assert.match(system,/不要答非所问/);
  assert.match(userText,/我问你想不想给自己公司找个员工/,'提示词应包含用户最后一句');
  assert.doesNotMatch(userText,/今晚一起拍夜景/,'不应把旧的跑题回复塞回上下文');
  assert.match(userText,/【用户最后一句】/);
});

test('AI 助手提示词：只保留创建居民/聊天/追问，不暴露后台动作，并带入对话历史',()=>{
  const msgs=assistantMessages('我想创建一个居民','居民：纯纯',[{role:'assistant',content:'你想做什么？'}]);
  const system=msgs.find(m=>m.role==='system')?.content||'';
  assert.match(system,/create_resident/,'应能创建居民');
  assert.match(system,/chat/,'应能和居民说话');
  assert.doesNotMatch(system,/invite|announce|staffing/,'不应有邀请码/公告/岗位能力');
  assert.match(system,/没有管理员后台、邀请码、社会实验/,'应说明公开版没有这些功能');
  assert.ok(msgs.some(m=>m.role==='assistant'&&m.content==='你想做什么？'),'对话历史应进入上下文');
  const user=msgs.at(-1)?.content||'';
  assert.match(user,/我想创建一个居民/);
});
