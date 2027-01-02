import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {appendFileSync,existsSync,readFileSync} from 'node:fs';
import {extname,join,resolve as resolvePath} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store,newId} from './store.mjs';
import {Engine} from './engine.mjs';
import {AiError,apiSummary,chatEndpoint,chatJson,hasAnyApi,ollamaEndpoint,resolveApi,testApi} from './ai.mjs';
import {hashPassword,verifyPassword,validateDisplayName,validatePassword,validateUsername} from './auth.mjs';
import {allLocations} from '../shared/layout.mjs';
import {characterDraftMessages,assistantMessages} from './prompts.mjs';
import {economyStats,stockPrice,stockMarketView,companyIncomeBreakdown} from '../shared/economy.mjs';
import {getHoliday} from '../shared/holidays.mjs';
import {normalizeAppearance} from '../shared/appearance.mjs';
import {staffingList} from '../shared/staffing.mjs';

export const APP_NAME='纯纯镇';
export const APP_VERSION='12.3.0';
const SESSION_COOKIE='puretown_session';
const ROOT=resolvePath(fileURLToPath(new URL('..',import.meta.url)));
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
const CSP="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";

const httpError=(message,status=400)=>{const e=new Error(message);e.status=status;return e};
const clean=(value,max=200)=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);

function json(res,status,data,headers={}){
  if(res.headersSent)return;
  const body=Buffer.from(JSON.stringify(data));
  res.writeHead(status,{
    'Content-Type':'application/json; charset=utf-8',
    'Content-Length':body.length,
    'Cache-Control':'no-store',
    ...headers
  });
  res.end(body);
}
function text(res,status,body,type='text/plain; charset=utf-8',headers={}){
  if(res.headersSent)return;
  const buf=Buffer.isBuffer(body)?body:Buffer.from(body);
  res.writeHead(status,{'Content-Type':type,'Content-Length':buf.length,'Cache-Control':'no-cache',...headers});
  res.end(buf);
}
function parseCookies(header=''){
  const out={};
  for(const part of String(header).split(';')){
    const index=part.indexOf('=');
    if(index<1)continue;
    out[part.slice(0,index).trim()]=decodeURIComponent(part.slice(index+1).trim());
  }
  return out;
}
async function readBody(req,max=160*1024){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw httpError('请求格式应为 JSON',415);
  let size=0;const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>max)throw httpError('请求内容太大',413);
    chunks.push(chunk);
  }
  if(!chunks.length)return {};
  try{
    const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
    return value;
  }catch{throw httpError('JSON 格式不正确')}
}
function sameOrigin(req){
  const origin=req.headers.origin;
  if(!origin)return true;
  try{return new URL(origin).host===req.headers.host}catch{return false}
}
function userApiView(user){
  const api=user?.api||{};
  return {enabled:!!api.enabled,style:api.style==='ollama'?'ollama':'openai',baseUrl:api.baseUrl||'',model:api.model||'',hasKey:!!api.apiKeyEnc};
}
function publicUser(user){
  return {id:user.id,username:user.username,displayName:user.displayName,disabled:!!user.disabled,createdAt:user.createdAt};
}
function apiFields(store,existing,body){
  const baseUrl=clean(body.baseUrl??existing?.baseUrl??'',300);
  const model=clean(body.model??existing?.model??'',120);
  if(baseUrl&&!/^https?:\/\//i.test(baseUrl))throw httpError('Base URL 需以 http:// 或 https:// 开头');
  let apiKeyEnc=existing?.apiKeyEnc||'';
  if(body.clearKey===true)apiKeyEnc='';
  else if(typeof body.apiKey==='string'&&body.apiKey.trim())apiKeyEnc=store.encrypt(body.apiKey.trim().slice(0,500));
  return {baseUrl,model,apiKeyEnc,style:(body.style??existing?.style)==='ollama'?'ollama':'openai'};
}
function candidateApi(store,existing,body){
  const fields=apiFields(store,existing,body);
  if(!fields.baseUrl||!fields.model)throw httpError('请先填写 Base URL 和模型名');
  return {
    source:'test',style:fields.style,baseUrl:fields.baseUrl,
    endpoint:fields.style==='ollama'?ollamaEndpoint(fields.baseUrl):chatEndpoint(fields.baseUrl),
    model:fields.model,key:store.decrypt(fields.apiKeyEnc||''),timeout:20000
  };
}
function stateResident(r,user,owners,companies=[]){
  const owned=r.ownerId===user.id;
  const company=companies.find(c=>c.ownerId===r.id&&c.status==='active')||null;
  const holdings=companies.filter(c=>c.status==='active'&&(c.investors||[]).some(inv=>inv.id===r.id)).map(c=>{
    const inv=(c.investors||[]).find(x=>x.id===r.id);
    return {companyId:c.id,companyName:c.name,stake:Number(inv?.stake)||0,amount:Number(inv?.amount)||0};
  });
  const stocks=(Array.isArray(r.stocks)?r.stocks:[]).map(h=>{
    const c=companies.find(x=>x.id===h.companyId);
    return c?{companyId:c.id,companyName:c.name,shares:Number(h.shares)||0,price:stockPrice(c)}:null;
  }).filter(Boolean);
  return {
    id:r.id,ownerId:r.ownerId,ownerName:r.aiManaged?'AI 自治镇':(owners.get(r.ownerId)||'纯纯镇'),
    owned,canEdit:!r.aiManaged&&owned,canChat:!r.aiManaged&&!r.isChild,
    aiManaged:!!r.aiManaged,aiCreated:!!r.aiCreated,investor:!!r.investor,townId:r.townId||'chun',
    enthusiasm:Math.round(Number(r.enthusiasm)||68),
    name:r.name,identity:r.identity,job:r.job||r.identity,age:r.age,personality:r.personality,interests:r.interests||[],
    speaking:r.speaking,goal:r.goal,secret:(!r.aiManaged&&owned)?(r.secret||''):'',
    appearance:r.appearance,location:r.location,status:r.status,activity:r.activity,action:r.action,
    lastAction:r.lastAction||'',actionUntil:r.actionUntil,mood:r.mood,thought:r.thought||'',
    error:r.error||'',nextThinkAt:r.nextThinkAt,needs:r.needs,
    moving:r.moving||null,chatId:r.chatId||null,
    homeId:r.homeId||'home',homeName:r.homeName||'纯纯公寓',
    money:Math.round(Number(r.money)||0),savings:Math.round(Number(r.savings)||0),debt:Math.round(Number(r.debt)||0),
    lastRentDay:r.lastRentDay,
    lastFacility:r.lastFacility||null,
    routine:r.routine||[],isChild:!!r.isChild,parents:r.parents||[],selfChanges:r.selfChanges||[],
    playerTalks:r.playerTalks||0,
    relations:r.relations||{},
    companyId:r.companyId||null,
    company:company?{
      id:company.id,name:company.name,type:company.type,product:company.product,price:company.price,
      reputation:company.reputation,level:company.level,locationId:company.locationId,
      branches:company.branches||[],
      investors:(company.investors||[]).map(inv=>({id:inv.id,name:inv.name||'',amount:Number(inv.amount)||0,stake:Number(inv.stake)||0})),
      sign:company.sign?{text:company.sign.text,hungClock:company.sign.hungClock||0,hungBy:company.sign.hungBy||null}:null,
      promoUntil:Number(company.promoUntil)||0,promoBoost:Number(company.promoBoost)||0,
      totalRevenue:company.totalRevenue||0,totalSales:company.totalSales||0,customers:Math.round(Number(company.customers)||0)
    }:null,
    holdings,
    stocks,
    companyAmbition:r.companyAmbition||'',
    mainline:r.core||null,
    jobChanges:r.jobChanges||0,
    memories:(r.memories||[]).slice(-70),
    diary:(r.diary||[]).slice(-20),
    growth:r.growth||[],talks:r.talks||0,createdAt:r.createdAt
  };
}
function companyView(world){
  const locs=allLocations(world);
  const placeLabel=id=>locs.find(l=>l.id===id)?.name||id;
  return (world.companies||[]).filter(c=>c.status!=='closed').map(c=>({
    id:c.id,name:c.name,type:c.type,product:c.product,price:c.price,ownerId:c.ownerId,
    ownerName:(world.residents||[]).find(r=>r.id===c.ownerId)?.name||'已离开',
    locationId:c.locationId||'home',locationName:placeLabel(c.locationId||'home'),
    reputation:c.reputation,level:c.level,capital:c.capital||0,totalRevenue:c.totalRevenue||0,totalSales:c.totalSales||0,customers:Math.round(Number(c.customers)||0),income:companyIncomeBreakdown(c,world.clock),interior:c.interior||null,
    branches:(c.branches||[]).map(id=>({id,name:placeLabel(id)})),
    investors:(c.investors||[]).map(inv=>({id:inv.id,name:inv.name||'',amount:Number(inv.amount)||0,stake:Number(inv.stake)||0})),
    sign:c.sign?{text:c.sign.text,hungClock:c.sign.hungClock||0,hungBy:c.sign.hungBy||null}:null,
    promoUntil:Number(c.promoUntil)||0,promoBoost:Number(c.promoBoost)||0,
    promoActive:Number(c.promoUntil)>Number(world.clock),
    foundedClock:c.foundedClock||0
  }));
}
function economyView(world){
  const locs=allLocations(world);
  const placeLabel=id=>locs.find(l=>l.id===id)?.name||id;
  const stats=economyStats(world);
  return {
    ...stats,
    companies:companyView(world),
    stockMarket:stockMarketView(world),
    stockPool:Number(world.stockPool)||0,
    transactions:(world.transactions||[]).slice(0,60).map(t=>({...t,placeName:t.place?placeLabel(t.place):''}))
  };
}
function stateView(store,engine,user){
  const world=store.world;
  const owners=new Map([['town','纯纯镇'],...store.db.users.map(u=>[u.id,u.displayName])]);
  const effective=resolveApi(store.db,store,user.id);
  const residentLimit=Math.max(1,Math.min(48,Number(store.db.settings.maxResidentsPerUser)||1));
  return {
    app:{name:APP_NAME,version:APP_VERSION},
    serverNow:Date.now(),
    me:{
      ...publicUser(user),
      ownedCount:world.residents.filter(r=>r.ownerId===user.id).length,
      residentLimit,
      api:userApiView(user),
      effectiveApi:apiSummary(effective),
      hasApi:hasAnyApi(store.db)
    },
    world:{
      clock:world.clock,paused:world.paused,speed:world.speed,realtime:!!engine.realTime,holiday:getHoliday(),capacity:48,
      locations:allLocations(world),
      buildings:world.buildings||[],
      families:world.families||[],
      staffing:staffingList(world),
      towns:world.towns||[],
      companies:companyView(world),
      economy:economyView(world)
    },
    papers:(world.reports||[]).slice(0,10),
    playerChats:world.playerChats||{},
    residents:world.residents.map(r=>stateResident(r,user,owners,world.companies||[])),
    conversations:world.conversations.slice(0,40).map(c=>({
      id:c.id,at:c.at,started:c.started,ended:c.ended,status:c.status,summary:c.summary||'',error:c.error||'',
      members:c.members,memberNames:c.memberNames||[],
      messages:c.messages.map(m=>({from:m.from,name:m.name,say:m.say,clock:m.clock}))
    })),
    events:world.events.slice(0,140),
    notices:(world.notices||[]).filter(n=>world.clock-n.at<12*60),
    server:{version:APP_VERSION,engine:engine.status(),concurrency:engine.limiter.limit}
  };
}

export function createApp({dataDir,env=process.env,concurrency=Number(env.PURETOWN_AI_CONCURRENCY)||2,chat,resolve,autostart=true,aiTown=false,realTime=false}={}){
  const store=new Store(dataDir||env.PURETOWN_DATA||'./data',env);
  const engine=new Engine({store,concurrency,chat,resolve,aiTown,realTime});
  if(Number.isInteger(store.db.settings.aiConcurrency))engine.setConcurrency(store.db.settings.aiConcurrency);
  if(autostart)engine.start();
  const attempts=new Map();
  const staticCache=new Map();
  const trustProxy=env.PURETOWN_TRUST_PROXY==='1';
  const secureCookie=env.PURETOWN_COOKIE_SECURE==='1'||String(env.PURETOWN_PUBLIC_URL||'').startsWith('https://');
  const clientIp=req=>{
    if(trustProxy){
      const forwarded=String(req.headers['x-forwarded-for']||'').split(',')[0].trim();
      if(forwarded)return forwarded;
    }
    return req.socket.remoteAddress||'';
  };
  const cookieSecure=req=>secureCookie||(trustProxy&&String(req.headers['x-forwarded-proto']||'').split(',')[0].trim()==='https');
  const autoResume=env.PURETOWN_AUTO_RESUME!=='0';

  function tokenOf(req){return parseCookies(req.headers.cookie)[SESSION_COOKIE]||''}
  function currentUser(req){
    const user=store.userBySession(tokenOf(req));
    if(!user||user.disabled)return null;
    return user;
  }
  function setSession(res,user,req){
    const token=randomBytes(32).toString('hex');
    store.addSession(token,user.id,30);
    res.setHeader('Set-Cookie',`${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${30*86400}${cookieSecure(req)?'; Secure':''}`);
  }
  function clearSessionCookie(req,res){
    res.setHeader('Set-Cookie',`${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${cookieSecure(req)?'; Secure':''}`);
  }
  function attemptKey(req,username){
    return clientIp(req)+'|'+String(username||'').toLowerCase();
  }
  function checkAttempts(key){
    const now=Date.now();
    const row=attempts.get(key);
    if(!row)return;
    if(row.until<now){attempts.delete(key);return}
    if(row.count>=8)throw httpError('登录尝试过多，请 10 分钟后再试',429);
  }
  function failAttempt(key){
    const now=Date.now();
    const row=attempts.get(key);
    if(!row||row.until<now)attempts.set(key,{count:1,until:now+10*60*1000});
    else row.count++;
  }

  function sendStatic(req,res,pathname){
    let file=null;
    if(pathname==='/'||pathname==='/index.html')file=join(ROOT,'public','index.html');
    else if(['/app.js','/style.css','/avatar.js','/buildings.js','/interior.js','/ui-icons.js','/newyear.js','/holiday.js'].includes(pathname))file=join(ROOT,'public',pathname.slice(1));
    else if(pathname.startsWith('/assets/')){
      const name=pathname.slice('/assets/'.length);
      if(!/^[A-Za-z0-9._-]+$/.test(name))return false;
      file=join(ROOT,'public','assets',name);
    }else if(['/shared/layout.mjs','/shared/appearance.mjs','/shared/life.mjs','/shared/interiors.mjs','/shared/towns.mjs','/shared/pixel-floor-icons.mjs','/shared/clock.mjs','/shared/holidays.mjs'].includes(pathname)){
      file=join(ROOT,'shared',pathname.slice('/shared/'.length));
    }else return false;
    file=resolvePath(file);
    if(!file.startsWith(ROOT)||!existsSync(file))return false;
    let body=staticCache.get(file);
    if(!body){body=readFileSync(file);staticCache.set(file,body)}
    const headers={'Cache-Control':pathname.endsWith('.html')?'no-cache':'public, max-age=60'};
    text(res,200,body,MIME[extname(file)]||'application/octet-stream',headers);
    return true;
  }

  const server=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy',CSP);
    if(cookieSecure(req))res.setHeader('Strict-Transport-Security','max-age=15552000; includeSubDomains');
    const url=new URL(req.url,'http://localhost');
    const path=url.pathname;
    try{
      if(req.method==='GET'&&(path==='/OLLAMA.md'||path==='/README.md'||path==='/BEHAVIOR.md'||path==='/DEPLOY.md')){
        const file=join(ROOT,path.slice(1));
        if(!existsSync(file))return text(res,404,'没有这个文件');
        return text(res,200,readFileSync(file),'text/markdown; charset=utf-8');
      }
      if(req.method==='GET'&&!path.startsWith('/api/')){
        if(sendStatic(req,res,path))return;
        return text(res,404,'没有这个页面');
      }
      if(req.method==='GET'&&path==='/api/health')return json(res,200,{ok:true,name:APP_NAME,version:APP_VERSION,now:Date.now()});
      if(req.method==='GET'&&path==='/api/public'){
        return json(res,200,{
          name:APP_NAME,version:APP_VERSION,
          needsSetup:store.db.users.length===0,
          allowRegistration:store.db.settings.allowRegistration!==false,
          residents:store.world.residents.length,
          hasApi:hasAnyApi(store.db)
        });
      }
      if(req.method==='POST'&&!sameOrigin(req))throw httpError('请求来源不被接受',403);
      const user=currentUser(req);

      if(req.method==='POST'&&path==='/api/auth/register'){
        const body=await readBody(req);
        if(store.db.settings.allowRegistration===false)throw httpError('当前关闭了新用户注册',403);
        const username=validateUsername(body.username);
        if(store.db.users.some(u=>u.username.toLowerCase()===username.toLowerCase()))throw httpError('这个用户名已经被使用');
        const displayName=validateDisplayName(body.displayName||username);
        const password=validatePassword(body.password);
        const created={
          id:newId(),username,displayName,role:'user',disabled:false,createdAt:Date.now(),
          password:hashPassword(password),api:{enabled:false,baseUrl:'',model:'',apiKeyEnc:''}
        };
        store.db.users.push(created);
        store.saveDb();
        setSession(res,created,req);
        return json(res,201,{ok:true,user:publicUser(created)});
      }
      if(req.method==='POST'&&path==='/api/auth/login'){
        const body=await readBody(req);
        const username=clean(body.username,40);
        const key=attemptKey(req,username);
        checkAttempts(key);
        const account=store.db.users.find(u=>u.username.toLowerCase()===username.toLowerCase());
        if(!account||!verifyPassword(String(body.password??''),account.password)){
          failAttempt(key);
          throw httpError('用户名或密码不正确',401);
        }
        if(account.disabled)throw httpError('这个账号已被停用',403);
        attempts.delete(key);
        setSession(res,account,req);
        return json(res,200,{ok:true,user:publicUser(account)});
      }
      if(req.method==='POST'&&path==='/api/auth/logout'){
        const token=tokenOf(req);
        if(token)store.removeSession(token);
        clearSessionCookie(req,res);
        return json(res,200,{ok:true});
      }
      if(req.method==='POST'&&path==='/api/auth/logout-all'){
        if(!user)throw httpError('请先登录',401);
        store.db.sessions=store.db.sessions.filter(s=>s.userId!==user.id);
        store.saveDb();
        clearSessionCookie(req,res);
        return json(res,200,{ok:true});
      }
      if(req.method==='GET'&&path==='/api/auth/me'){
        if(!user)throw httpError('请先登录',401);
        return json(res,200,{ok:true,user:{...publicUser(user),api:userApiView(user)}});
      }
      if(req.method==='POST'&&path==='/api/auth/password'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        if(!verifyPassword(String(body.current??''),user.password))throw httpError('当前密码不正确');
        const password=validatePassword(body.password);
        user.password=hashPassword(password);
        const token=tokenOf(req);
        store.db.sessions=store.db.sessions.filter(s=>s.userId!==user.id||s.hash===hashToken(token));
        store.saveDb();
        return json(res,200,{ok:true});
      }
      if(req.method==='GET'&&path==='/api/state'){
        if(!user)throw httpError('请先登录',401);
        // 开源版：世界自动运行。打开页面/轮询时如果处于暂停（例如服务重启后），就继续。
        if(autoResume&&store.world.paused){
          try{engine.setPaused(false)}catch{}
        }
        return json(res,200,stateView(store,engine,user));
      }
      if(req.method==='POST'&&path==='/api/user/chat'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        try{
          const result=await engine.userTalk(body.residentId,body.message);
          return json(res,200,result);
        }catch(error){throw httpError(error instanceof AiError?error.message:(error?.message||'对话失败'),400)}
      }
      if(req.method==='PUT'&&path==='/api/me/api'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        const enabled=body.enabled===true;
        const fields=apiFields(store,user.api,body);
        if(enabled&&(!fields.baseUrl||!fields.model))throw httpError('启用个人 API 时，需要填写 Base URL 和模型名');
        user.api={enabled,...fields};
        store.saveDb();
        return json(res,200,{ok:true,api:userApiView(user)});
      }
      if(req.method==='POST'&&path==='/api/me/api/test'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        try{return json(res,200,await testApi(candidateApi(store,user.api,body)))}
        catch(error){throw httpError(error instanceof AiError?error.message:'模型连接测试失败',400)}
      }
      if(req.method==='POST'&&path==='/api/residents/ai-draft'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        const idea=clean(body.idea,400);
        if(idea.length<3)throw httpError('请先写几句你对这个角色的想法',400);
        const api=resolveApi(store.db,store,user.id);
        if(!api?.endpoint||!api?.model)throw httpError('尚未配置模型 API，无法生成',400);
        const existingNames=store.world.residents.map(r=>r.name);
        try{
          const data=await chatJson(api,{system:'',user:'',messages:characterDraftMessages(idea,existingNames),temperature:0.85,maxTokens:360});
          let name=clean(data?.name,12);
          if(!name){throw httpError('模型没有给出角色名，请换个说法再试',400)}
          if(existingNames.includes(name)){
            let suffix=2;const base=name.slice(0,10);
            while(existingNames.includes(name)&&suffix<99){name=`${base}${suffix}`;suffix++}
          }
          const interests=(Array.isArray(data?.interests)?data.interests:(typeof data?.interests==='string'?data.interests.split(/[,，、\s]+/):[]))
            .map(x=>clean(x,14)).filter(Boolean).slice(0,10);
          const age=Number(data?.age);
          const draft={
            name,
            identity:clean(data?.identity,24)||'镇民',
            job:clean(data?.job,24)||clean(data?.identity,24)||'镇民',
            personality:clean(data?.personality,180)||'温和、有自己的小主意',
            speaking:clean(data?.speaking,90)||'自然、口语化',
            goal:clean(data?.goal,140)||'把日子过好',
            secret:clean(data?.secret,180),
            age:Number.isFinite(age)?Math.max(16,Math.min(99,Math.round(age))):undefined,
            interests,
            appearance:normalizeAppearance(data?.appearance)
          };
          return json(res,200,{ok:true,draft});
        }catch(error){
          if(error instanceof AiError||error.status)throw error;
          throw httpError(error?.message||'生成失败，请稍后再试',400);
        }
      }
      if(req.method==='POST'&&path==='/api/interior/interact'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        try{return json(res,200,engine.userInteractObject(user,body||{}))}
        catch(error){throw httpError(error?.message||'无法和这个物件互动',400)}
      }
      if(req.method==='POST'&&path==='/api/residents'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        const created=engine.createResident(user.id,body);
        return json(res,201,{ok:true,id:created.id});
      }
      if(req.method==='POST'&&path==='/api/assistant'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        const text=clean(body.text,400);
        if(text.length<2)throw httpError('先说说你想做什么',400);
        const api=resolveApi(store.db,store,user.id);
        if(!api?.endpoint||!api?.model)throw httpError('尚未配置模型 API',400);
        const history=Array.isArray(body.history)
          ?body.history.slice(-10).map(x=>({role:x?.role==='assistant'?'assistant':'user',content:clean(x?.content,400)})).filter(x=>x.content)
          :[];
        const unsupported=/(社会实验|实验台|传话实验|传话|谣言|流言|蜚语|管理员后台|邀请码|注册码|审批|世界控制|算力面板|空间角色管理|调整空间角色|社区公告|发公告)/.test(text);
        // 先用关键词做确定性分流，覆盖朋友最常说的几种话，避免小模型分类不稳。
        const quickIntent=()=>{
          if(unsupported)return 'unsupported';
          if(/创建|新建|设计|造一个|建一个|加一个|来一个|写一个|做一个|捏一个/.test(text))return 'create_resident';
          if(/聊天|说话|聊聊|对话|谈谈|找.{0,6}聊|和.{0,6}(聊|说|说话)/.test(text))return 'chat';
          return null;
        };
        const qi=quickIntent();
        if(qi==='unsupported'){
          return json(res,200,{ok:true,action:'help',reply:'这个是公开精简版，没有管理员后台、邀请码、社会实验/传话实验和公告等功能；这里可以创建居民、和居民聊天。你想先创建一位居民，还是和哪位居民聊聊？'});
        }
        if(qi==='create_resident'){
          return json(res,200,{ok:true,action:'create_resident',idea:text,reply:'好的，我帮你生成这个居民'});
        }
        if(qi==='chat'){
          const r=store.world.residents.find(x=>text.includes(x.name));
          if(r)return json(res,200,{ok:true,action:'chat',resident:r.id,residentName:r.name,reply:`这就打开和${r.name}的对话`});
        }
        const context=`居民：${store.world.residents.map(r=>r.name).join('、')||'暂无'}。`;
        let result;
        try{
          result=await chatJson(api,{system:'',user:'',messages:assistantMessages(text,context,history),temperature:0.4,maxTokens:320});
        }catch(error){
          throw httpError(error instanceof AiError?error.message:'助手暂时没响应，请稍后再试',400);
        }
        const action=clean(String(result?.action||'help'),20);
        const params=result?.params&&typeof result?.params==='object'?result.params:{};
        const reply=clean(String(result?.reply||''),200);
        // create_resident/chat 返回参数让前端路由到对应面板。
        if(action==='create_resident'){
          return json(res,200,{ok:true,action,idea:clean(params.idea||text,400),reply:reply||'好的，我帮你创建居民'});
        }
        if(action==='chat'){
          const rname=clean(params.resident,12);
          const r=store.world.residents.find(x=>x.name===rname||x.name.includes(rname));
          return json(res,200,{ok:true,action,resident:r?r.id:null,residentName:r?.name||rname,reply:reply||(r?'这就打开和TA的对话':'没找到这位居民，换个名字试试')});
        }
        return json(res,200,{ok:true,action:'help',reply:reply||'我可以帮你创建居民，或者打开和某位居民的对话。你想做哪一件？'});
      }
      if(req.method==='POST'&&path==='/api/feedback'){
        if(!user)throw httpError('请先登录',401);
        const body=await readBody(req);
        const text=clean(body.text,2000);
        if(text.length<2)throw httpError('请写几句反馈内容',400);
        const entry={at:Date.now(),userId:user.id,username:user.username,name:user.displayName,text,category:clean(body.category,24)||'其他',contact:clean(body.contact,120),url:clean(body.url,300)};
        try{
          appendFileSync(join(store.dir,'feedback.jsonl'),JSON.stringify(entry)+'\n');
          return json(res,200,{ok:true});
        }catch(error){throw httpError('反馈保存失败',500)}
      }
      const residentMatch=path.match(/^\/api\/residents\/([a-f0-9-]+)$/i);
      if(residentMatch){
        if(!user)throw httpError('请先登录',401);
        if(req.method==='PATCH'){
          const body=await readBody(req);
          engine.updateResident(user.id,residentMatch[1],body);
          return json(res,200,{ok:true});
        }
        if(req.method==='DELETE'){
          engine.removeResident(user.id,residentMatch[1]);
          return json(res,200,{ok:true});
        }
      }
      return json(res,404,{error:'没有这个地址'});
    }catch(error){
      const status=Number.isInteger(error?.status)?error.status:400;
      if(status>=500)console.error('[puretown]',error);
      return json(res,status,{error:status>=500?'服务器内部错误':(error?.message||'请求失败')});
    }
  });
  return {server,store,engine};
}

function hashToken(token){
  return createHash('sha256').update(String(token||'')).digest('hex');
}

