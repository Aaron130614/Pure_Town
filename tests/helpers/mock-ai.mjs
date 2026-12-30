// Test-only mock of an OpenAI-compatible chat endpoint.
// It is not imported by the application and is never used as a runtime fallback.
import {createServer} from 'node:http';

function planFor(name,user){
  const present=target=>user.split('\n').some(line=>line.startsWith('- '+target+'（'));
  switch(name){
    case '阿澈':return {place:'cafe',activity:'eat',duration:15,talkTo:present('小满')?'小满':null};
    case '小满':return {place:'cafe',activity:'eat',duration:120,talkTo:null};
    case '知夏':return {place:'bookstore',activity:'read',duration:180,talkTo:null};
    case '周野':return {place:'gym',activity:'exercise',duration:150,talkTo:null};
    case '唐糖':return {place:'store',activity:'shop',duration:90,talkTo:null};
    case '苏禾':return {place:'park',activity:'relax',duration:160,talkTo:null};
    default:return {place:'plaza',activity:'wander',duration:60,talkTo:null};
  }
}

export function replyFor(messages){
  const system=messages.find(m=>m.role==='system')?.content||'';
  const user=messages.find(m=>m.role==='user')?.content||'';
  if(system.includes('连接测试器'))return {ok:true};
  if(system.includes('社会关系观察员')){
    return {
      summary:'两个人在咖啡馆聊了新室友、咖啡和今天的计划，气氛轻松。',
      a:{memory:'我和小满在咖啡馆聊了新室友和今天的计划，她笑起来很放松。',affinityDelta:6,trustDelta:4,label:'朋友',newInterest:'',growth:''},
      b:{memory:'阿澈今天在咖啡馆和我聊了很久，他比看起来更好说话。',affinityDelta:5,trustDelta:3,label:'朋友',newInterest:'',growth:''}
    };
  }
  if(system.includes('面对面说话')){
    const turns=(user.match(/「/g)||[]).length;
    return {say:turns%2===0?'说实话，我搬进来之前还担心室友会很难相处。':'我也是。不过现在觉得，先坐下来喝杯咖啡好像也没那么难。',end:false};
  }
  if(system.includes('日记')||user.includes('请写今天的日记')){
    return {diary:'今天认识了新室友，镇子比想象中安静。空气里有咖啡和青草的味道，我开始期待明天。',newInterest:'',growth:''};
  }
  const name=(system.match(/居民(.+?)。/)||[])[1]||'';
  const p=planFor(name,user);
  return {
    thought:'今天想先按自己的节奏来，去一个让自己舒服的地方。',
    place:p.place,activity:p.activity,duration:p.duration,mood:'松弛',talkTo:p.talkTo
  };
}

export function startMockAi(port=0){
  const server=createServer(async(req,res)=>{
    if(req.method==='GET'&&req.url==='/v1/models'){
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({object:'list',data:[{id:'mock-qwen',object:'model'}]}));
    }
    if(req.method==='POST'&&req.url==='/api/chat'){
      let raw='';for await(const chunk of req)raw+=chunk;
      let body={};try{body=JSON.parse(raw)}catch{}
      const reply=replyFor(body.messages||[]);
      const content=typeof reply==='string'?reply:JSON.stringify(reply);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({
        model:body.model||'mock-qwen',created_at:new Date().toISOString(),
        message:{role:'assistant',content},done:true,done_reason:'stop'
      }));
    }
    if(req.method==='POST'&&req.url==='/v1/chat/completions'){
      let raw='';for await(const chunk of req)raw+=chunk;
      let body={};try{body=JSON.parse(raw)}catch{}
      const reply=replyFor(body.messages||[]);
      const content=typeof reply==='string'?reply:JSON.stringify(reply);
      res.writeHead(200,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({
        id:'mock-'+Date.now(),object:'chat.completion',model:body.model||'mock-qwen',
        choices:[{index:0,message:{role:'assistant',content},finish_reason:'stop'}],
        usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150}
      }));
    }
    res.writeHead(404,{'Content-Type':'application/json'});
    res.end(JSON.stringify({error:{message:'not found'}}));
  });
  return new Promise(resolve=>{
    server.listen(port,'127.0.0.1',()=>resolve({server,port:server.address().port}));
  });
}
