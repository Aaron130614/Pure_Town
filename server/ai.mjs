// OpenAI-compatible chat client. No provider SDK, no rule-based fallback.
const DEFAULT_TIMEOUT=Number(process.env.PURETOWN_AI_TIMEOUT_MS)||55000;

export class AiError extends Error{
  constructor(message,status=0,detail=''){
    super(message);
    this.name='AiError';
    this.status=status;
    this.detail=detail;
  }
}

export function chatEndpoint(base){
  let value=String(base||'').trim().replace(/\/+$/,'');
  if(!value)return '';
  if(/\/chat\/completions$/i.test(value))return value;
  if(/\/v1$/i.test(value))return value+'/chat/completions';
  if(/\/v1\/?$/i.test(value))return value.replace(/\/$/,'')+'/chat/completions';
  return value+'/v1/chat/completions';
}

// Native Ollama /api/chat is used for local qwen3 models because the
// OpenAI-compatible endpoint in Ollama ignores think:false. Native chat lets
// us turn off Qwen's long reasoning trace and get JSON content directly.
export function ollamaEndpoint(base){
  let value=String(base||'').trim().replace(/\/+$/,'');
  if(!value)return '';
  if(/\/api\/chat$/i.test(value))return value;
  value=value.replace(/\/v1$/i,'').replace(/\/api$/i,'');
  return value+'/api/chat';
}

export function resolveApi(db,store,userId){
  const user=db.users.find(u=>u.id===userId);
  const global=db.settings?.api||{};
  const own=user?.api;
  let source='global',api=global;
  if(own?.enabled&&own.baseUrl&&own.model){source='user';api=own}
  if(!api?.baseUrl||!api?.model)return null;
  const style=api.style==='ollama'?'ollama':'openai';
  return {
    source,
    ownerId:source==='user'?userId:null,
    style,
    baseUrl:api.baseUrl,
    endpoint:style==='ollama'?ollamaEndpoint(api.baseUrl):chatEndpoint(api.baseUrl),
    model:api.model,
    key:store.decrypt(api.apiKeyEnc||''),
    timeout:DEFAULT_TIMEOUT
  };
}

export function apiSummary(api){
  if(!api)return {configured:false,source:null,style:'openai',baseUrl:'',model:'',hasKey:false};
  return {configured:true,source:api.source,style:api.style||'openai',baseUrl:api.baseUrl,model:api.model,hasKey:!!api.key};
}

export function hasAnyApi(db){
  if(db.settings?.api?.baseUrl&&db.settings?.api?.model)return true;
  return db.users.some(u=>u.api?.enabled&&u.api.baseUrl&&u.api.model);
}

export function extractJson(text){
  if(typeof text!=='string')return null;
  let value=text.trim();
  if(!value)return null;
  value=value.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
  const candidates=[];
  const start=value.indexOf('{');
  if(start>=0){
    let depth=0,quote='',escaped=false;
    for(let i=start;i<value.length;i++){
      const ch=value[i];
      if(quote){
        if(escaped){escaped=false;continue}
        if(ch==='\\'){escaped=true;continue}
        if(ch===quote)quote='';
        continue;
      }
      if(ch==='"'||ch==="'"){quote=ch;continue}
      if(ch==='{')depth++;
      else if(ch==='}'){
        depth--;
        if(depth===0){candidates.push(value.slice(start,i+1));break}
      }
    }
  }
  for(const candidate of candidates){
    try{return JSON.parse(candidate)}catch{}
  }
  try{return JSON.parse(value)}catch{return null}
}

function contentOf(message){
  if(!message)return '';
  const content=message.content;
  if(typeof content==='string')return content;
  if(Array.isArray(content))return content.map(part=>typeof part==='string'?part:part?.text||'').join('');
  return message.reasoning_content||message.reasoning||message.thinking||'';
}

async function unloadOllamaModel(api,headers){
  const base=String(api.endpoint||'').replace(/\/api\/chat$/i,'');
  if(!base)return false;
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    await fetch(base+'/api/generate',{
      method:'POST',headers:{'Content-Type':'application/json',...headers},
      body:JSON.stringify({model:api.model,keep_alive:0}),
      signal:controller.signal,redirect:'error'
    });
    return true;
  }catch{return false}finally{clearTimeout(timer)}
}

async function rawOllamaChat(api,messages,{temperature=0.8,maxTokens=500,json=true,timeout=api.timeout}={}){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  const body={model:api.model,messages,stream:false,think:false,keep_alive:'10m',options:{temperature,num_predict:maxTokens,repeat_penalty:1.08}};
  if(json)body.format='json';
  const headers={'Content-Type':'application/json'};
  if(api.key)headers.Authorization='Bearer '+api.key;
  try{
    const res=await fetch(api.endpoint,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,redirect:'error'});
    if(!res.ok){
      const text=await res.text().catch(()=> '');
      if(res.status===401||res.status===403)throw new AiError('模型服务拒绝了 API Key（401/403）',res.status,text.slice(0,260));
      if(res.status===404)throw new AiError('Ollama 地址或模型名不存在（404）',res.status,text.slice(0,260));
      if(res.status===429)throw new AiError('模型服务限流（429），请稍后再试',429,text.slice(0,260));
      // Ollama's GPU runner can get stuck after a long run and answer every
      // request with 500 "Compute error". Unloading the model lets the next
      // retry (chatJson retries once) reload a fresh runner instead of making
      // all residents fail forever.
      if(res.status===500&&/compute error|llama-server completion error/i.test(text)){
        const unloaded=await unloadOllamaModel(api,headers);
        throw new AiError(unloaded?'Ollama 模型计算异常（已自动卸载，下一次请求会重新加载）':'Ollama 模型计算异常',500,text.slice(0,260));
      }
      throw new AiError('Ollama 返回错误（'+res.status+'）',res.status,text.slice(0,260));
    }
    const data=await res.json();
    const content=contentOf(data?.message);
    if(!content)throw new AiError('Ollama 返回了空内容',0,JSON.stringify(data).slice(0,260));
    return content;
  }catch(error){
    if(error instanceof AiError)throw error;
    if(error?.name==='AbortError')throw new AiError('模型响应超时（'+Math.round(timeout/1000)+' 秒）');
    throw new AiError('无法连接 Ollama，请检查 Base URL 和 Ollama 是否启动',0,String(error?.message||error).slice(0,260));
  }finally{clearTimeout(timer)}
}

async function rawChat(api,messages,{temperature=0.8,maxTokens=500,json=true,timeout=api.timeout}={}){
  if(api.style==='ollama')return rawOllamaChat(api,messages,{temperature,maxTokens,json,timeout});
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  const body={model:api.model,messages,temperature,max_tokens:maxTokens,stream:false};
  if(json)body.response_format={type:'json_object'};
  const headers={'Content-Type':'application/json'};
  if(api.key)headers.Authorization='Bearer '+api.key;
  try{
    let res=await fetch(api.endpoint,{
      method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,redirect:'error'
    });
    // Some gateways reject response_format; try the same request without it once.
    if(res.status===400&&json){
      const text=await res.text().catch(()=> '');
      if(/response_format|json_object/i.test(text)){
        delete body.response_format;
        res=await fetch(api.endpoint,{
          method:'POST',headers,body:JSON.stringify(body),signal:controller.signal,redirect:'error'
        });
      }else{
        throw new AiError('模型服务返回 400：请求格式不被接受',400,text.slice(0,260));
      }
    }
    if(!res.ok){
      const text=await res.text().catch(()=> '');
      if(res.status===401||res.status===403)throw new AiError('模型服务拒绝了 API Key（401/403）',res.status,text.slice(0,260));
      if(res.status===404)throw new AiError('模型服务地址或模型名不存在（404）',res.status,text.slice(0,260));
      if(res.status===429)throw new AiError('模型服务限流（429），请稍后再试',429,text.slice(0,260));
      throw new AiError('模型服务返回错误（'+res.status+'）',res.status,text.slice(0,260));
    }
    const data=await res.json();
    const message=data?.choices?.[0]?.message;
    const content=contentOf(message);
    if(!content)throw new AiError('模型返回了空内容',0,JSON.stringify(data).slice(0,260));
    return content;
  }catch(error){
    if(error instanceof AiError)throw error;
    if(error?.name==='AbortError')throw new AiError('模型响应超时（'+Math.round(timeout/1000)+' 秒）');
    throw new AiError('无法连接模型服务，请检查 Base URL 和模型服务是否启动',0,String(error?.message||error).slice(0,260));
  }finally{clearTimeout(timer)}
}

export async function chatJson(api,{system,user,messages,temperature=0.8,maxTokens=600,timeout}={}){
  if(!api?.endpoint||!api?.model)throw new AiError('尚未配置模型 API');
  const full=messages||[{role:'system',content:system||''},{role:'user',content:user||''}];
  let lastError;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const text=await rawChat(api,full,{temperature,maxTokens,json:true,timeout:timeout||api.timeout});
      const parsed=extractJson(text);
      if(parsed){
        // 小模型偶尔把 say 写成 msg/message/reply/text；统一回填，避免被当作空回复。
        if(typeof parsed==='object'&&parsed!==null&&parsed.say===undefined){
          for(const key of ['msg','message','reply','text'])if(typeof parsed[key]==='string'&&parsed[key]){parsed.say=parsed[key];break}
        }
        return parsed;
      }
      lastError=new AiError('模型没有返回合法 JSON');
    }catch(error){
      lastError=error;
      if(error instanceof AiError&&[400,401,403,404,429].includes(error.status))break;
    }
  }
  throw lastError||new AiError('模型没有返回可用内容');
}

export async function testApi(api){
  const started=Date.now();
  const result=await chatJson(api,{
    system:'你是一个连接测试器。只输出 JSON。',
    user:'请只输出这个 JSON：{"ok":true}',
    temperature:0,maxTokens:24,timeout:45000
  });
  if(result?.ok!==true)throw new AiError('模型返回了内容，但不像是有效的 JSON：'+JSON.stringify(result).slice(0,120));
  return {ok:true,latencyMs:Date.now()-started,model:api.model};
}
