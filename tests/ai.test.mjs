import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {startMockAi} from './helpers/mock-ai.mjs';
import {chatEndpoint,chatJson,testApi,extractJson,ollamaEndpoint} from '../server/ai.mjs';

test('OpenAI 兼容与 Ollama 原生客户端：地址、JSON、连接测试和名字对话目标',async t=>{
  const {server,port}=await startMockAi(0);
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  assert.equal(chatEndpoint('http://127.0.0.1:11434'),'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(chatEndpoint('http://127.0.0.1:11434/v1'),'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(chatEndpoint('http://127.0.0.1:11434/v1/chat/completions'),'http://127.0.0.1:11434/v1/chat/completions');
  assert.equal(ollamaEndpoint('http://127.0.0.1:11434/v1'),'http://127.0.0.1:11434/api/chat');
  assert.equal(ollamaEndpoint('http://127.0.0.1:11434'),'http://127.0.0.1:11434/api/chat');
  assert.deepEqual(extractJson('好的：```json\n{"ok":true}\n```'),{ok:true});
  const api={source:'test',baseUrl:'http://127.0.0.1:'+port+'/v1',endpoint:chatEndpoint('http://127.0.0.1:'+port+'/v1'),model:'mock-qwen',key:'',timeout:5000};
  const result=await testApi(api);
  assert.equal(result.ok,true);
  assert.equal(result.model,'mock-qwen');
  const native=await testApi({...api,style:'ollama',endpoint:ollamaEndpoint('http://127.0.0.1:'+port)});
  assert.equal(native.ok,true);
  const decision=await chatJson(api,{
    system:'你是「纯纯镇」的居民阿澈。',
    user:'- 小满（室友，好感 4，信任 14）：在街角咖啡'
  });
  assert.equal(decision.place,'cafe');
  assert.equal(decision.talkTo,'小满');
});

test('Ollama 计算异常（500 Compute error）会自动卸载模型并重试一次',async t=>{
  let chatCalls=0,unloadCalls=0;
  const server=createServer((req,res)=>{
    let body='';
    req.on('data',chunk=>{body+=chunk});
    req.on('end',()=>{
      if(req.url==='/api/generate'){
        unloadCalls++;
        const data=JSON.parse(body||'{}');
        res.writeHead(200,{'Content-Type':'application/json'});
        res.end(JSON.stringify({model:data.model,done:true,done_reason:'unload'}));
        return;
      }
      chatCalls++;
      if(chatCalls===1){
        res.writeHead(500,{'Content-Type':'application/json'});
        res.end(JSON.stringify({error:'llama-server completion error: Compute error.'}));
        return;
      }
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({message:{role:'assistant',content:'{"ok":true}'},done:true}));
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const port=server.address().port;
  const api={style:'ollama',baseUrl:'http://127.0.0.1:'+port,model:'qwen3:8b',endpoint:ollamaEndpoint('http://127.0.0.1:'+port),key:'',timeout:5000};
  const result=await chatJson(api,{system:'test',user:'test'});
  assert.deepEqual(result,{ok:true});
  assert.equal(chatCalls,2,'第一次 500 后应重试一次');
  assert.equal(unloadCalls,1,'应调用 /api/generate keep_alive:0 卸载卡死的模型');
});
