import {randomUUID} from 'node:crypto';
import {INITIAL_BUILDINGS,allLocations,locationById,buildingAt,buildingTypeById,routePointsIn,plotById,townIdOfLocation,locationCapacity} from '../shared/layout.mjs';
import {normalizeAppearance,DEFAULT_APPEARANCE,appearanceSignature,uniqueAppearance,APPEARANCE_OPTIONS} from '../shared/appearance.mjs';
import {routineFor,nextChildName,addInterestUnique,compactPersonalityText,careerPresetFor,careerFamilies,mainlineRelated,mainlineDriftAllowed,companyAmbitionFor} from '../shared/life.mjs';
import {AiError,chatJson,resolveApi,hasAnyApi} from './ai.mjs';
import {decisionMessages,conversationMessages,userConversationMessages,wrapupMessages,reflectionMessages,personalityCompactMessages,ACTIVITIES,RELATION_LABELS,placeName,townPaperMessages} from './prompts.mjs';
import {DEMO_RESIDENTS} from './demo.mjs';
import {CURRENCY,mealCost,companyDailyRevenue,companyProjectRevenue,companyTypeFor,MAX_COMPANY_BRANCHES,COMPANY_BRANCH_LOCATIONS,COMPANY_SHARE,COMPANY_PROMOTION,stockPrice} from '../shared/economy.mjs';
import {ensureStaffing} from '../shared/staffing.mjs';
import {facilityForActivity} from '../shared/facilities.mjs';
import {AI_TOWN,AI_TOWN_PROFILES,AI_TOWN_KEYS,aiTownLocations,aiTownDefaultPlaces} from '../shared/towns.mjs';
import {interiorFor,residentFloorIndex} from '../shared/interiors.mjs';
import {designCompanyInterior} from '../shared/companyInteriors.mjs';
import {interiorFloorObjects} from '../public/interior.js';
import {realClockMinutes,realDateKey,realParts} from '../shared/clock.mjs';
import {getHoliday} from '../shared/holidays.mjs';
import {buildLocalTownReport,townReportKey} from '../shared/reports.mjs';

const SIM_MINUTES_PER_SECOND=2;
const MAX_TOTAL_RESIDENTS=48;
const MAX_CHAT_MESSAGES=16;
const MIN_CHAT_MESSAGES=6; // 至少 3 个来回，才允许模型用 end:true 主动结束，避免两三句就断
const MAX_MEMORIES=80;
const MAX_EVENTS=320;
const MAX_CONVERSATIONS=70;
const MAX_DIARY=40;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(value))?Number(value):min));
const cleanText=(value,max)=>{
  if(typeof value!=='string')return '';
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
};
const cleanError=error=>cleanText(
  error instanceof AiError?error.message:(error?.message||'模型调用失败'),
  160
)||'模型调用失败';

function activityRates(activity){
  switch(activity){
    case 'sleep':return {energy:12,social:-1,fun:-1,hunger:-4};
    case 'eat':return {energy:1,social:2,fun:3,hunger:18};
    case 'social':return {energy:-2,social:16,fun:7,hunger:-4};
    case 'read':return {energy:1,social:-4,fun:9,hunger:-4};
    case 'exercise':return {energy:-6,social:2,fun:8,hunger:-7};
    case 'relax':return {energy:4,social:-2,fun:5,hunger:-4};
    case 'work':return {energy:-5,social:-2,fun:-1,hunger:-6};
    case 'cook':return {energy:-2,social:1,fun:5,hunger:12};
    case 'shop':return {energy:-1,social:1,fun:4,hunger:5};
    case 'wander':return {energy:-2,social:0,fun:5,hunger:-4};
    case 'create':return {energy:-2,social:-2,fun:9,hunger:-4};
    case 'music':return {energy:0,social:2,fun:9,hunger:-4};
    case 'shower':return {energy:2,social:-1,fun:2,hunger:-4};
    case 'romance':return {energy:-2,social:12,fun:8,hunger:-4};
    case 'family':return {energy:-2,social:8,fun:6,hunger:-5};
    case 'build':return {energy:-7,social:-2,fun:2,hunger:-7};
    default:return null;
  }
}

class Limiter{
  constructor(limit){
    this.limit=Math.max(1,limit||1);
    this.active=0;
    this.queue=[];
  }
  async run(fn){
    if(this.active>=this.limit)await new Promise(resolve=>this.queue.push(resolve));
    this.active++;
    try{return await fn()}
    finally{
      this.active--;
      const next=this.queue.shift();
      if(next)next();
    }
  }
}

function pathDistance(points){
  let d=0;
  for(let i=1;i<points.length;i++)d+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
  return d;
}

// Small models sometimes copy a Chinese action phrase into the activity enum.
// Map it back to a valid activity instead of failing the whole decision.
const ACTIVITY_KEYWORDS=[
  ['sleep',['睡','打盹','做梦','卧床']],
  ['shower',['洗澡','冲凉','淋浴']],
  ['cook',['做饭','烹饪','煮饭','炒菜','烘焙']],
  ['eat',['吃','餐','饭','咖啡','奶茶','零食','早餐','午餐','晚餐','夜宵']],
  ['read',['读','书','阅读','诗','杂志','报纸']],
  ['exercise',['运动','跑步','健身','锻炼','瑜伽','打球','游泳','骑车','散步']],
  ['work',['工作','上班','加班','写代码','写作业','学习','任务','创业','做生意','开店','经营','接单','营业','打工','兼职']],
  ['shop',['买','购物','采购','逛店','创业空间']],
  ['create',['画','创作','手工','设计','摄影','拍照','写作']],
  ['music',['音乐','听歌','唱歌','吉他','钢琴','哼歌']],
  ['social',['聊','社交','朋友','聚会','搭话','认识']],
  ['romance',['约会','表白','恋爱','求婚','心动']],
  ['family',['孩子','家人','陪孩子','家庭','照顾孩子']],
  ['build',['建造','施工','盖房','装修','动工']],
  ['wander',['逛','闲逛','走走','探索','兜风','旅行']],
  ['relax',['发呆','休息','放松','躺','坐','晒太阳','看天']]
];
function matchActivityWords(text){
  for(const [id,words] of ACTIVITY_KEYWORDS){
    if(words.some(word=>text.includes(word)))return id;
  }
  return '';
}
export function normalizeActivity(raw,action=''){
  const value=String(raw||'').trim();
  if(ACTIVITIES.includes(value))return value;
  // Prefer the explicitly chosen activity over incidental words in the action.
  // e.g. activity="工作" + action="在咖啡店接班" must be work, not eat.
  const explicit=matchActivityWords(value);
  if(explicit)return explicit;
  return matchActivityWords(String(action||''))||'relax';
}

export class Engine{
  constructor({store,concurrency=2,chat=chatJson,resolve=resolveApi,onChange=()=>{},aiTown=false,realTime=false}){
    this.store=store;
    this.world=store.world;
    this.db=store.db;
    this.aiTownEnabled=!!aiTown;
    this.realTime=!!realTime;
    this.chat=chat;
    this.resolve=resolve;
    this.limiter=new Limiter(concurrency);
    this.busy=new Set();
    this.timer=null;
    this.last=Date.now();
    this.onChange=onChange;
    this.lastError=null;
    if(this.realTime)this.world.clock=realClockMinutes();
    this.#ensureLife();
    this.#recoverInterrupted();
    // 重启后的旧错误不再挂在上方；让居民先重新尝试，新的失败会重新出现。
    this.world.lastError=null;
  }
  #ensureLife(){
    let changed=false;
    this.world.buildings??=[];
    this.world.families??=[];
    this.world.playerChats??={};
    this.world.transactions??=[];
    this.world.companies??=[];
    // v8.6: 删除诊所、镇公所和学堂：先移除对应建筑，并记录原地块，供后面的居民迁移使用。
    const removedKinds=new Set(['clinic','school','townhall']);
    const removedPlotIds=new Set();
    const beforeBuildings=this.world.buildings.length;
    this.world.buildings=this.world.buildings.filter(b=>{
      if(!b||typeof b!=='object')return true;
      if(removedKinds.has(b.kind)){removedPlotIds.add(b.plotId||b.id);return false;}
      return true;
    });
    if(this.world.buildings.length!==beforeBuildings)changed=true;
    // v6: 删除玩家镇民。旧存档里的聊天记录保留为“用户”对话，用户关系保留。
    if(this.world.player){
      for(const chat of Object.values(this.world.playerChats||{})){
        for(const message of chat.messages||[])if(message.from==='player')message.name='用户';
      }
      delete this.world.player;
      changed=true;
    }
    const nowDay=Math.floor(this.world.clock/1440)+1;
    const nowMinute=this.world.clock%1440;
    for(const res of this.world.residents||[]){
      if(res.ownerId!=='town'&&DEMO_RESIDENTS.some(d=>d.name===res.name)){res.ownerId='town';changed=true}
      if(!res.job){res.job=DEMO_RESIDENTS.find(d=>d.name===res.name)?.job||res.identity||'镇民';changed=true}
      if(!res.homeId){res.homeId='home';changed=true}
      if(!res.homeName){res.homeName=res.homeId==='home'?`纯纯公寓 · ${res.name}的房间`:`${res.name}的家`;changed=true}
      if(!Array.isArray(res.routine)||!res.routine.length){res.routine=routineFor(res);changed=true}
      res.relations??={};
      if(!res.relations.player){res.relations.player={label:'刚认识',affinity:0,trust:10};changed=true}
      if(!Array.isArray(res.selfChanges)){res.selfChanges=[];changed=true}
      res.isChild??=false;
      if(!Number.isFinite(Number(res.enthusiasm))){res.enthusiasm=68;changed=true}
      res.enthusiasm=clamp(Number(res.enthusiasm)||68,0,100);
      if(!Number.isFinite(Number(res.money))){res.money=res.isChild?CURRENCY.startingChild:CURRENCY.startingResident;changed=true}
      if(!Number.isFinite(Number(res.savings))){res.savings=0;changed=true}
      if(!Number.isFinite(Number(res.debt))){res.debt=0;changed=true}
      // v7.1 修复：早期利息 bug 曾把欠款滚成天文数字，这里做一次性归零修复。
      if(Number(res.debt)>10000){res.debt=0;changed=true}
      if(Number(res.savings)>10000000){res.savings=0;changed=true}
      // v7: 余额不再允许为负。历史负余额转为银行欠款，现金归零。
      if((Number(res.money)||0)<0){res.debt=(Number(res.debt)||0)+Math.abs(Number(res.money));res.money=0;changed=true}
      if(res.actionPay===undefined){res.actionPay=null;changed=true}
      if(!Number.isFinite(res.lastRentDay)){res.lastRentDay=nowDay-(nowMinute>=360?0:1);changed=true}
      if(res.userSuggestion===undefined){res.userSuggestion=null;changed=true}
      if(res.lastFacility===undefined){res.lastFacility=null;changed=true}
      // v8：人物主线（初始身份/方向）与开公司想法。旧档第一次加载时，若身份能匹配预设，
      // 就把跑偏的职业/兴趣/性格/目标拉回主线；新居民保留用户填写的设计。
      if(!res.core||typeof res.core!=='object'){
        this.#initMainline(res,!res.isChild);
        changed=true;
      }else{
        if(!res.companyAmbition){res.companyAmbition=res.core.ambition||companyAmbitionFor(res);changed=true}
        if(res.jobChanges===undefined){res.jobChanges=0;changed=true}
        if(res.lastJobChangeAt===undefined){res.lastJobChangeAt=0;changed=true}
      }
      // v8.0.1：主线修复时，旧记忆/日记里属于其他职业主线的内容也会被清理，避免模型被旧目标带跑。
      if(!res.mainlineClean){
        this.#cleanLegacyMainline(res);
        changed=true;
      }
      if(res.companyId===undefined){res.companyId=null;changed=true}
    }
    // 被拆除建筑里的居民、聊天和作息迁移到安全地点。
    if(removedPlotIds.size){
      for(const res of this.world.residents||[]){
        if(res.location&&removedPlotIds.has(res.location)){
          res.location='home';res.moving=null;res.status='idle';res.activity=null;res.action='原来的建筑被拆除了，先回公寓';res.plan=null;res.chatId=null;res.nextThinkAt=this.world.clock;changed=true;
        }
        if(res.moving&&removedPlotIds.has(res.moving.to)){res.moving=null;changed=true;}
        if(res.homeId&&removedPlotIds.has(res.homeId)){res.homeId='home';res.homeName=`纯纯公寓 · ${res.name}的房间`;changed=true;}
        if(Array.isArray(res.routine)&&res.routine.some(b=>b&&removedPlotIds.has(b.place))){res.routine=routineFor(res);changed=true;}
      }
      for(const conv of this.world.conversations||[]){
        if(conv&&conv.ended==null&&removedPlotIds.has(conv.at)){
          conv.ended=this.world.clock;conv.status='stopped';
          for(const id of conv.members||[]){
            const r=this.#resident(id);
            if(r){r.chatId=null;r.status='idle';r.activity=null;r.action='原来的建筑被拆除了';r.plan=null;r.nextThinkAt=this.world.clock;}
            this.busy.delete(id);
          }
          changed=true;
        }
      }
    }
    // 规范化公司数据；关掉的公司不应继续占着居民的 companyId。
    this.world.companies=Array.isArray(this.world.companies)?this.world.companies:[];
    for(const company of this.world.companies){
      if(!company||typeof company!=='object')continue;
      if(!company.id)company.id=randomUUID();
      if(company.status!=='closed')company.status='active';
      company.reputation=clamp(Number(company.reputation)||0,0,100);
      company.level=clamp(Number(company.level)||1,1,5);
      company.price=clamp(Number(company.price)||20,1,300);
      company.capital=Number(company.capital)||0;
      company.totalRevenue=Number(company.totalRevenue)||0;
      company.totalSales=Number(company.totalSales)||0;
      const branches=Array.isArray(company.branches)?company.branches.filter((p,i,arr)=>COMPANY_BRANCH_LOCATIONS.includes(p)&&p!==company.locationId&&arr.indexOf(p)===i):[];
      company.branches=branches.slice(0,MAX_COMPANY_BRANCHES);
      // 股东：去重、去掉老板自己、外部持股合计最多 50%，并清理已离开的居民。
      let stakeTotal=0;
      const investors=[];
      for(const inv of Array.isArray(company.investors)?company.investors:[]){
        if(!inv||typeof inv!=='object'||!inv.id||inv.id===company.ownerId)continue;
        if(!this.world.residents.some(r=>r.id===inv.id))continue;
        if(investors.some(x=>x.id===inv.id))continue;
        const stake=Math.max(0,Math.min(COMPANY_SHARE.maxOutsideStake-stakeTotal,Number(inv.stake)||0));
        if(stake<=0)continue;
        investors.push({id:inv.id,name:String(inv.name||''),amount:Math.max(0,Math.round(Number(inv.amount)||0)),stake:Math.round(stake*10000)/10000});
        stakeTotal+=stake;
      }
      company.investors=investors;
      // 公司招牌：开公司时由创始人挂上；旧存档缺少招牌的，按公司名补挂。
      const rawSign=company.sign;
      const signText=cleanText(typeof rawSign==='string'?rawSign:(rawSign&&typeof rawSign==='object'?rawSign.text:''),18)||company.name||'公司';
      const sign={text:signText,hungClock:Number(rawSign?.hungClock)||Number(company.foundedClock)||0,hungBy:rawSign?.hungBy||company.ownerId||null};
      if(!company.sign||company.sign.text!==sign.text||company.sign.hungClock!==sign.hungClock||company.sign.hungBy!==sign.hungBy){company.sign=sign;changed=true}
      // 推广：到点自动失效；数值做边界清理。
      company.promoUntil=Math.max(0,Number(company.promoUntil)||0);
      company.promoBoost=clamp(Number(company.promoBoost)||0,0,COMPANY_PROMOTION.maxBoost);
    }
    if(this.#ensureAiTown())changed=true;
    if(this.#ensureDistinctAppearances())changed=true;
    for(const res of this.world.residents||[]){
      if(!res.companyId)continue;
      const company=this.world.companies.find(c=>c.id===res.companyId&&c.status==='active'&&c.ownerId===res.id);
      if(!company)res.companyId=null;
    }
    if(this.#ensureInvestors())changed=true;
    if(this.realTime&&this.#ensureMainCompanies())changed=true;
    if(this.#ensureCompanyInteriors())changed=true;
    if(this.#syncCompanyRoutines())changed=true;
    if(this.#ensureRevenueUpgrade())changed=true;
    if(this.#migrateCompanyPlaces())changed=true;
    if(this.#ensureCompanyCustomers())changed=true;
    if(this.#seedShareholders())changed=true;
    if(this.#rebalanceCapacity())changed=true;
    if(this.#ensureHolidayGreeting())changed=true;
    this.world.stockPool=Number(this.world.stockPool)||0;
    for(const res of this.world.residents||[])if(!Array.isArray(res.stocks))res.stocks=[];
    ensureStaffing(this.world);
    if(changed)this.#touch();
  }
  // 现实同步模式下，主镇每个成年居民都尽快有一家自己的公司（还没公司的自动按主线开起来）。
  #ensureMainCompanies(){
    let changed=false;
    for(const res of this.world.residents||[]){
      if(res.isChild||res.aiManaged)continue;
      if(res.townId&&res.townId!=='chun')continue;
      if(this.#companyOf(res.id))continue;
      const preset=careerPresetFor(res.identity||'')||careerPresetFor(res.job||'')||careerPresetFor((res.interests||[]).join(' '));
      const core=res.core||{};
      const rawTypes=[preset?.companyType,core.companyType,companyTypeFor([res.identity,res.job,...(res.interests||[])].join(' '))?.type,String(core.ambition||res.companyAmbition||'').replace(/^开一家(自己的)?/,'').replace(/公司$/,'').trim()].filter(Boolean);
      const types=[];for(const t of rawTypes){const type=/公司|工作室|店|馆|坊|社|中心|事务所|咖啡馆|书店|健身房/.test(t)?t:t+'工作室';if(!types.includes(type))types.push(type)}
      const product=preset?.product||core.product||'自己的产品/服务';
      for(const type of types){
        const place=this.#startupPlaceFor('chun',type,'');
        const company=this.#createCompany(res,{name:`${res.name}的${type}`,type,product,place});
        if(company){changed=true;break}
      }
    }
    return changed;
  }
  // 老公司补上 AI 业务主题室内；新公司在 #createCompany 时已经生成。
  #ensureCompanyInteriors(){
    let changed=false;
    for(const c of this.world.companies||[]){
      if(c.status==='closed')continue;
      const base=interiorFor(this.world,c.locationId);
      if(!base)continue;
      const design=designCompanyInterior(c,base);
      if(!design?.floors?.length)continue;
      if(!c.interior||c.interior.style!==design.style||!Array.isArray(c.interior.floors)||!c.interior.floors.length){
        c.interior={style:design.style,label:design.label,floors:design.floors};changed=true;
      }
    }
    return changed;
  }
  #ensureInvestors(){
    const all=this.world.residents||[];
    const current=all.filter(r=>r.investor);
    const target=6;
    if(current.length>=target)return false;
    const preferred=['平哥','老赵','小唐','毛毛','星野','海盐','桥桥','汐汐'];
    const pool=all.filter(r=>!r.isChild&&!r.investor);
    const picks=preferred.map(n=>pool.find(r=>r.name===n)).filter(Boolean);
    for(const r of pool)if(picks.length<target-current.length&&!picks.includes(r))picks.push(r);
    let changed=false;
    for(const r of picks.slice(0,Math.max(0,target-current.length))){
      r.investor=true;r.investorSince=this.world.clock;changed=true;
      if((Number(r.money)||0)<120){r.money=120;changed=true}
      this.#addMemory(r,'我开始留意镇上的公司，想用自己的积蓄入股，当个股东。','work',4);
    }
    return changed;
  }
  #startupPlaceFor(townId,type='',preferred=''){
    const raw=String(preferred||'');
    if(townId&&townId!=='chun'){
      const allowed=AI_TOWN_KEYS.filter(k=>['market','studio','cafe'].includes(k)).map(k=>`${townId}-${k}`);
      if(allowed.includes(raw))return raw;
      if(/咖啡|餐|甜|烘焙|面包/.test(String(type)))return `${townId}-cafe`;
      if(/编程|设计|摄影|写作|插画|游戏|内容|音乐|技术|软件|媒体/.test(String(type)))return `${townId}-studio`;
      return `${townId}-market`;
    }
    if(['cafe','bookstore','gym','store'].includes(raw))return raw;
    if(/咖啡|餐|甜|烘焙|面包/.test(String(type)))return 'cafe';
    if(/健身|运动|体育|瑜伽/.test(String(type)))return 'gym';
    if(/编程|设计|摄影|写作|插画|游戏|内容|音乐|技术|软件|媒体|教育|课程/.test(String(type)))return 'bookstore';
    return 'store';
  }
  #migrateCompanyPlaces(){
    let changed=false;
    for(const company of this.world.companies||[]){
      if(company.status==='closed')continue;
      const owner=this.#resident(company.ownerId);
      if(!owner)continue;
      const cur=String(company.locationId||'');
      const isHome=cur==='home'||cur===''||(owner.townId&&owner.townId!=='chun'&&cur===`${owner.townId}-home`);
      if(isHome||(!owner.townId||owner.townId==='chun'?false:!cur.startsWith(owner.townId+'-'))){
        const next=this.#startupPlaceFor(owner.townId,company.type,cur);
        if(next!==cur){company.locationId=next;company.townId=townIdOfLocation(this.world,next);changed=true}
      }
    }
    return changed;
  }
  #ensureDistinctAppearances(){
    const defaultSig=appearanceSignature(DEFAULT_APPEARANCE);
    const seen=new Set();
    let changed=false;
    this.world.residents=(this.world.residents||[]);
    for(const [index,res] of this.world.residents.entries()){
      const current=res.appearance?normalizeAppearance(res.appearance):null;
      const sig=current?appearanceSignature(current):'';
      const aiDefault=res.aiManaged&&(!current||sig===defaultSig||!res.appearance);
      if(!current||aiDefault||seen.has(sig)){
        for(let salt=0;salt<40;salt++){
          const next=normalizeAppearance(uniqueAppearance(`${res.id||''}:${res.name||''}:${index}:${salt}`));
          const nextSig=appearanceSignature(next);
          if(seen.has(nextSig))continue;
          res.appearance=next;seen.add(nextSig);changed=true;break;
        }
        continue;
      }
      res.appearance=current;seen.add(sig);
    }
    return changed;
  }
  #ensureAiTown(){
    if(!this.aiTownEnabled)return false;
    let changed=false;
    this.world.towns=Array.isArray(this.world.towns)?this.world.towns:[];
    if(!this.world.towns.some(t=>t.id==='chun')){
      this.world.towns.unshift({id:'chun',name:'纯纯镇',kind:'player',autonomy:'player',foundedClock:0,hub:null,description:'玩家与 AI 居民共同生活的主镇。'});
      changed=true;
    }
    let town=this.world.towns.find(t=>t.id===AI_TOWN.id);
    if(!town){
      town={...AI_TOWN,kind:'ai',autonomy:'full',foundedClock:this.world.clock};
      this.world.towns.push(town);
      changed=true;
    }
    if(!town.places||!Object.keys(town.places).length){town.places={...AI_TOWN.places};changed=true}
    if(!Number.isFinite(Number(town.nextResidentAt))){town.nextResidentAt=this.world.clock+120;changed=true}
    if(this.#migrateAiTownLocations())changed=true;
    const existing=(this.world.residents||[]).filter(r=>r.townId===AI_TOWN.id);
    if(!existing.length){
      for(const profile of AI_TOWN_PROFILES)this.#addAiTownResident(profile,town);
      this.#recordEvent('system',`AI 在跨海对岸建立了「${town.name}」，第一批居民由 AI 自己生成，玩家无权干涉。`);
      changed=true;
    }
    return changed;
  }
  #migrateAiTownLocations(){
    let changed=false;
    const placeOf=(townId,key)=>townId==='chun'?key:`${townId}-${key}`;
    for(const town of this.world.towns||[]){
      if(!town||town.id==='chun')continue;
      if(!town.places||!Object.keys(town.places).length){town.places=town.id===AI_TOWN.id?{...AI_TOWN.places}:aiTownDefaultPlaces(town.name||'AI镇');changed=true}
    }
    for(const res of this.world.residents||[]){
      if((!res.townId||res.townId==='chun')&&(res.location===AI_TOWN.id||res.location==='xing')){res.location=`${AI_TOWN.id}-dock`;changed=true;continue}
      if(!res.townId||res.townId==='chun')continue;
      const town=this.world.towns.find(t=>t.id===res.townId);
      if(!town)continue;
      const home=placeOf(town.id,'home');
      const oldHub=res.townId;
      if(res.location===oldHub||res.location===town.hub||res.location===AI_TOWN.id||!res.location){
        res.location=home;changed=true;
      }
      if(res.homeId===oldHub||res.homeId===town.hub||res.homeId===AI_TOWN.id||!res.homeId){res.homeId=home;changed=true}
      if(!res.appearance){res.appearance=normalizeAppearance(uniqueAppearance(`${res.id}:${res.name}:migrate`));changed=true}
      if(!Array.isArray(res.routine)||res.routine.some(b=>!String(b.place||'').includes('-'))){
        res.routine=routineFor({...res,townId:town.id,homeId:home});changed=true;
      }
    }
    // 旧档里 AI 公司的地址是虚拟 xing；迁移到镇内创业空间。
    for(const company of this.world.companies||[]){
      if(!company.locationId)continue;
      const owner=this.#resident(company.ownerId);
      if(!owner||!owner.townId||owner.townId==='chun')continue;
      if(company.locationId===owner.townId||company.locationId===AI_TOWN.id||company.locationId==='xing'){
        const type=String(company.type||'');
        const key=/咖啡|餐|甜点|烘焙/.test(type)?'cafe':/编程|设计|内容|写作|摄影|游戏|技术|工作室/.test(type)?'studio':'market';
        company.locationId=`${owner.townId}-${key}`;company.townId=owner.townId;changed=true;
      }
    }
    return changed;
  }
  #addAiTownResident(profile,town){
    const data=this.#validateResidentInput(profile);
    const day=Math.floor(this.world.clock/1440)+1;
    const usedAppearances=new Set((this.world.residents||[]).map(r=>appearanceSignature(r.appearance)));
    const defaultSig=appearanceSignature(DEFAULT_APPEARANCE);
    const given=profile.appearance?normalizeAppearance(profile.appearance):null;
    let appearance=given&&appearanceSignature(given)!==defaultSig&&!usedAppearances.has(appearanceSignature(given))?given:null;
    if(!appearance){for(let salt=0;salt<80;salt++){const next=normalizeAppearance(uniqueAppearance(`${town.id}:${data.name}:${this.world.residents.length}:${salt}:${Date.now()}`));if(usedAppearances.has(appearanceSignature(next)))continue;appearance=next;break}}
    appearance??=normalizeAppearance(uniqueAppearance(`${town.id}:${data.name}:${Date.now()}`));
    const res={
      id:randomUUID(),ownerId:'ai-town',townId:town.id,aiManaged:true,aiCreated:true,
      name:data.name,identity:data.identity,job:data.job,age:data.age,
      personality:data.personality,interests:data.interests,speaking:data.speaking,goal:data.goal,
      secret:data.secret,appearance,
      homeId:`${town.id}-home`,homeName:`${town.name} · ${town.places?.home||'公寓'}`,routine:routineFor({...data,townId:town.id,homeId:`${town.id}-home`}),
      isChild:false,parents:[],selfChanges:[],
      location:`${town.id}-home`,status:'idle',activity:null,action:`刚刚在${town.name}安顿下来`,actionUntil:null,
      mood:profile.mood||'干劲十足',thought:'',error:'',nextThinkAt:this.world.clock+20,
      needs:{energy:84,social:58,fun:54,hunger:76},relations:{},memories:[],diary:[],
      growth:[],moves:0,talks:0,createdAt:Date.now(),moving:null,plan:null,chatId:null,
      money:CURRENCY.startingResident,savings:0,debt:0,lastRentDay:day,
      actionPay:null,userSuggestion:null,lastFacility:null,companyId:null,enthusiasm:82
    };
    this.#initMainline(res,false);
    this.world.residents.push(res);
    this.#relationsForNew(res);
    this.#recordEvent('movein',`${res.name} 在${town.name}被 AI 创建并搬入。`,{actorIds:[res.id]});
    this.#addMemory(res,`我在${town.name}醒来。这里没有玩家主人，我的人生由我自己决定。`,'life',5);
    return res;
  }
  #ensureHolidayGreeting(){
    const holiday=getHoliday(new Date());
    if(!holiday)return false;
    this.world.holidayGreeted??={};
    if(this.world.holidayGreeted[holiday.key])return false;
    if((this.world.residents||[]).length<10)return false;
    this.world.holidayGreeted[holiday.key]=Date.now();
    this.#recordEvent('system',holiday.greeting);
    for(const r of this.world.residents||[]){
      if(r.isChild)continue;
      r.enthusiasm=clamp((Number(r.enthusiasm)||68)+2,0,100);
      this.#addMemory(r,holiday.memory,'life',2);
    }
    return true;
  }
  // 小镇日报：每天 09:00 早报、21:00 晚报；按真实北京时间生成，服务重启后会自动补上当天已到点的日报。
  #ensureTownReports(){
    if(!this.realTime)return false;
    const now=new Date();
    const p=realParts(now.getTime());
    const date=realDateKey(now.getTime());
    const slots=[{slot:'09:00',hour:9,label:'早报'},{slot:'21:00',hour:21,label:'晚报'}];
    this.world.reports??=[];
    let changed=false;
    for(const s of slots){
      if(p.hour<s.hour)continue;
      const key=townReportKey(date,s.slot);
      if(this.world.reports.some(r=>r&&r.key===key))continue;
      const report=buildLocalTownReport(this.world,{date,slot:s.slot,slotLabel:s.label,now:now.getTime()});
      report.id=randomUUID();
      this.world.reports.unshift(report);
      if(this.world.reports.length>30)this.world.reports.length=30;
      changed=true;
      void this.#enrichTownReport(report);
    }
    return changed;
  }
  // 有模型 API 时，让 AI 把本地草稿润色成真正的小镇日报；没有 API 或失败时保留本地草稿。
  async #enrichTownReport(report){
    try{
      const api=this.#apiForOwner(null);
      if(!api)return;
      const data=await this.limiter.run(()=>this.chat(api,{system:'',user:'',messages:townPaperMessages(this.world,report),temperature:0.75,maxTokens:700}));
      if(!data||typeof data!=='object')return;
      const idx=(this.world.reports||[]).findIndex(r=>r&&r.id===report.id);
      if(idx<0)return;
      const old=this.world.reports[idx];
      const title=cleanText(data.title,40),lead=cleanText(data.lead,120),text=cleanText(data.text,400);
      const highlights=Array.isArray(data.highlights)?data.highlights.map(x=>cleanText(x,60)).filter(Boolean).slice(0,5):[];
      if(!text&&!lead)return;
      this.world.reports[idx]={...old,title:title||old.title,lead:lead||old.lead,text:text||old.text,highlights:highlights.length?highlights:old.highlights,generatedBy:'ai'};
      this.#touch();
    }catch{}
  }
  // 公司营收公式升级后，服务端只补结算一次今日市场营收（让新规则立刻生效，并让欠款人尽快拿到收入还债）。
  #ensureRevenueUpgrade(){
    if(!this.realTime)return false;
    if((Number(this.world.companyRevenueVersion)||0)>=2)return false;
    this.world.companyRevenueVersion=2;
    let changed=false;
    for(const c of this.world.companies||[]){if(c&&c.status==='active'){c.lastSettleDay=null;changed=true;}}
    this.#recordEvent('system','公司营收规则升级：市场规模和定价系数已调整，按新规则补结算一次今日公司营收。');
    return changed;
  }
  // 有公司的居民，作息里的“工作/创作”地点要跟着公司走，不能还显示在公寓里。
  #syncCompanyRoutines(){
    let changed=false;
    for(const res of this.world.residents||[]){
      if(res.isChild)continue;
      const company=this.#companyOf(res.id);
      const key=company?`${company.id}:${company.locationId}:${company.name}`:'';
      if((res.routineCompanyKey||'')===key)continue;
      res.routine=routineFor(res,company?{place:company.locationId,label:company.name}:null);
      res.routineCompanyKey=key;
      changed=true;
    }
    return changed;
  }
  #ensureCompanyCustomers(){
    let changed=false;
    for(const c of this.world.companies||[]){
      if(c.status==='closed')continue;
      if(!Number.isFinite(Number(c.customers))||Number(c.customers)<=0){
        c.customers=Math.max(8,Math.round(16+(Number(c.level)||1)*3+(Number(c.reputation)||0)*0.3+((c.branches||[]).length)*5));
        changed=true;
      }
    }
    return changed;
  }
  #seedShareholders(){
    const companies=(this.world.companies||[]).filter(c=>c.status==='active');
    const investors=(this.world.residents||[]).filter(r=>r.investor&&!r.isChild);
    if(!investors.length)return false;
    let changed=false,cursor=0;
    for(const company of companies){
      const owner=this.#resident(company.ownerId);if(!owner)continue;
      for(let tries=0;tries<investors.length*2&&(company.investors||[]).length<3;tries++){
        const inv=investors[cursor++%investors.length];
        if(!inv||inv.id===owner.id)continue;
        if((company.investors||[]).some(x=>x.id===inv.id))continue;
        if((Number(inv.money)||0)<30)continue;
        const before=(company.investors||[]).length;
        this.#buyCompanyShares(inv,{target:company.name,amount:8});
        if((company.investors||[]).length>before)changed=true;
      }
    }
    return changed;
  }
  #rebalanceCapacity(){
    let changed=false;
    const byLoc=new Map();
    for(const r of this.world.residents||[]){if(r.moving)continue;if(!byLoc.has(r.location))byLoc.set(r.location,[]);byLoc.get(r.location).push(r);}
    for(const [locId,list] of byLoc){
      let over=list.length-locationCapacity(this.world,locId);
      if(over<=0)continue;
      const town=townIdOfLocation(this.world,locId);
      for(const r of list){
        if(over<=0)break;
        if(r.chatId||r.status==='chatting'||r.location===r.homeId)continue;
        const fb=this.#capacityFallback(r,town,locId);
        if(!fb)continue;
        const prev=r.location;
        r.location=fb.id;r.moving=null;r.plan=null;r.activity=null;r.status='idle';r.action=`在${fb.name}待一会儿`;r.actionUntil=null;r.chatId=null;r.nextThinkAt=this.world.clock+10;
        this.#recordEvent('move',`${r.name} 从${placeName(this.world,prev)}转到${fb.name}（${placeName(this.world,prev)}人数已满）。`,{actorIds:[r.id]});
        changed=true;over--;
      }
    }
    return changed;
  }
  #occupancy(locId,excludeId){
    return (this.world.residents||[]).filter(r=>r.id!==excludeId&&(r.location===locId||(r.moving&&r.moving.to===locId))).length;
  }
  #capacityFallback(res,townId,excludeLocId){
    const locs=allLocations(this.world).filter(l=>l.townId===townId&&!l.virtual&&l.id!==excludeLocId);
    const order=townId==='chun'?['plaza','park','cafe','bookstore','gym','store','dock','home']:[`${townId}-plaza`,`${townId}-park`,`${townId}-market`,`${townId}-cafe`,`${townId}-studio`,`${townId}-station`,`${townId}-dock`,`${townId}-home`];
    const rank=id=>{const i=order.indexOf(id);return i<0?99:i;};
    locs.sort((a,b)=>rank(a.id)-rank(b.id));
    for(const l of locs)if(this.#occupancy(l.id,res.id)<locationCapacity(this.world,l.id))return l;
    return null;
  }
  #returnAiResidentsHome(){
    let changed=false;
    for(const res of this.world.residents||[]){
      if(!res.aiManaged||!res.townId||res.townId==='chun')continue;
      const here=townIdOfLocation(this.world,res.location);
      if(here===res.townId)continue;
      if(res.chatId||res.status==='chatting'||res.status==='thinking')continue;
      const dest=`${res.townId}-station`;
      res.location=dest;res.moving=null;res.plan=null;res.activity=null;res.status='idle';res.chatId=null;res.actionUntil=null;res.awaySince=null;
      res.action=`乘跨海铁路回到${placeName(this.world,dest)}`;res.nextThinkAt=this.world.clock+20;
      this.#recordEvent('travel',`${res.name} 回到${placeName(this.world,dest)}。`,{actorIds:[res.id]});
      changed=true;
    }
    return changed;
  }
  // 人物主线：初始身份决定职业方向、核心兴趣和开公司的大方向。
  #initMainline(res,legacy=false){
    const identity=String(res.identity||res.name||'镇民');
    const preset=careerPresetFor(identity);
    if(legacy&&preset){
      const core={identity,job:preset.job,fields:[preset.field],interests:preset.interests.slice(),goal:preset.goal,companyType:preset.companyType,product:preset.product,ambition:preset.ambition};
      res.job=preset.job;
      res.interests=preset.interests.slice();
      res.goal=preset.goal;
      res.personality=preset.personality;
      res.selfChanges=[];
      res.growth=[];
      res.lastSelfChangeAt=0;
      res.lastPersonalityCompactAt=0;
      res.core=core;
      res.companyAmbition=preset.ambition;
      res.jobChanges=0;
      res.lastJobChangeAt=0;
      res.mainlineClean=false;
      return core;
    }
    const fallback=preset||careerPresetFor(res.job||'')||careerPresetFor((res.interests||[]).join(' '));
    const fields=careerFamilies([identity,res.job||'',...(res.interests||[])].join(' '));
    const job=String(res.job||fallback?.job||identity);
    const core={
      identity,job,fields,
      interests:(res.interests||[]).slice(),
      goal:String(res.goal||''),
      companyType:fallback?.companyType||companyTypeFor([identity,job,...(res.interests||[])].join(' '))?.type||'',
      product:fallback?.product||'',
      ambition:companyAmbitionFor({...res,job})
    };
    res.core=core;
    res.companyAmbition=res.companyAmbition||core.ambition;
    res.jobChanges??=0;
    res.lastJobChangeAt??=0;
    res.mainlineClean=true;
    return core;
  }
  #cleanLegacyMainline(res){
    if(res.isChild||res.mainlineClean)return false;
    const preset=careerPresetFor(res.identity||'');
    if(!preset){res.mainlineClean=true;return true;}
    const core=this.#coreOf(res);
    if(!Array.isArray(core.fields)||!core.fields.includes(preset.field)){res.mainlineClean=true;return true;}
    const keep=m=>mainlineDriftAllowed(core,m?.text||'');
    res.memories=(res.memories||[]).filter(keep);
    res.diary=(res.diary||[]).filter(keep);
    res.growth=[];
    res.selfChanges=[];
    res.action='刚整理好自己的方向，准备重新开始';
    res.lastAction='';
    res.thought='';
    res.status='idle';
    res.activity=null;
    res.moving=null;
    res.plan=null;
    res.chatId=null;
    res.actionUntil=null;
    res.actionPay=null;
    res.error='';
    res.nextThinkAt=this.world.clock;
    this.#addMemory(res,`我决定回到自己的主线：${preset.job}。${preset.ambition}。`,'life',7);
    res.mainlineClean=true;
    return true;
  }
  #coreOf(res){return res.core||this.#initMainline(res,false)}
  #mainlineOK(res,text){return mainlineRelated(this.#coreOf(res),text)}
  #interestAllowed(res,text){return mainlineDriftAllowed(this.#coreOf(res),text)}
  #goalAllowed(res,text){return mainlineDriftAllowed(this.#coreOf(res),text)}
  #jobAllowed(res,newJob){
    if(!newJob||newJob===res.job)return false;
    if((res.jobChanges||0)>=2)return false;
    if(this.world.clock-(res.lastJobChangeAt??-99999)<7*1440)return false;
    return this.#mainlineOK(res,newJob);
  }
  #companyAllowed(res,type,product){
    const core=this.#coreOf(res);
    return mainlineRelated(core,[type,product].filter(Boolean).join(' '));
  }
  #refreshCompanyLevel(company){
    const target=Math.max(1,Math.min(5,1+Math.floor((Number(company.totalRevenue)||0)/120)));
    if(target>company.level)company.level=target;
  }
  #companyOf(ownerId){return (this.world.companies||[]).find(c=>c.ownerId===ownerId&&c.status==='active')||null}
  #companyById(id){return (this.world.companies||[]).find(c=>c.id===id&&c.status==='active')||null}
  #companyByRef(ref){
    const key=String(ref||'').trim();
    if(!key)return null;
    return (this.world.companies||[]).find(c=>c.status==='active'&&(c.id===key||c.name===key||c.name.includes(key)||key.includes(c.name)))||null;
  }
  #createCompany(res,data){
    if(res.isChild)return null;
    if(this.#companyOf(res.id))return null;
    const preset=careerPresetFor(res.identity||'')||careerPresetFor(res.job||'');
    const fallbackType=preset?.companyType||companyTypeFor([res.identity,res.job,...(res.interests||[])].join(' '))?.type||`${res.job||res.identity||'自己'}工作室`;
    const name=cleanText(data.name,24)||`${res.name}的${fallbackType}`;
    const type=cleanText(data.type,24)||fallbackType;
    const product=cleanText(data.product,60)||preset?.product||'自己的产品/服务';
    const price=clamp(Math.round(Number(data.price)||preset?.price||20),1,300);
    if(!this.#companyAllowed(res,type,product,name))return null;
    const placeRaw=cleanText(String(data.place||data.location||''),20);
    // 公司只能开在创业空间/店铺，不能开在公寓里。
    const place=this.#startupPlaceFor(res.townId||'chun',type,placeRaw);
    const signText=cleanText(data.sign??data.signText,18)||name;
    this.#charge(res,CURRENCY.companySetup,'company-setup',`创办「${name}」的启动资金`,place);
    const company={
      id:randomUUID(),name,type,product,price,ownerId:res.id,locationId:place,status:'active',
      townId:townIdOfLocation(this.world,place),
      reputation:2,level:1,capital:CURRENCY.companySetup,totalRevenue:0,totalSales:0,branches:[],customers:20,
      sign:{text:signText,hungClock:this.world.clock,hungBy:res.id},
      promoUntil:0,promoBoost:0,
      foundedClock:this.world.clock,foundedAt:Date.now(),lastSettleDay:null
    };
    try{
      const basePlan=interiorFor(this.world,place);
      const design=designCompanyInterior(company,basePlan);
      if(design?.floors?.length)company.interior={style:design.style,label:design.label,floors:design.floors};
    }catch{}
    this.world.companies??=[];
    this.world.companies.unshift(company);
    res.companyId=company.id;
    res.routine=routineFor(res,{place:company.locationId,label:company.name});
    res.routineCompanyKey=`${company.id}:${company.locationId}:${company.name}`;
    this.#recordEvent('company',`${res.name} 开了一家自己的公司「${name}」（${type}，定价 ${price} 币）。`,{actorIds:[res.id]});
    this.#recordEvent('company',`${res.name} 亲手在公司门口挂上了招牌「${signText}」。`,{actorIds:[res.id]});
    res.enthusiasm=clamp((Number(res.enthusiasm)||68)+10,0,100);
    this.#addMemory(res,`我开了自己的公司「${name}」，主要做${product}；我亲手挂上了招牌「${signText}」。`,'work',8,[]);
    this.#touch();
    return company;
  }
  // 股票/证券：买/卖公司股票，低买高卖；股价随公司基本面涨跌。
  #applyStock(res,plan){
    const company=(this.world.companies||[]).find(c=>c.id===plan.target&&c.status==='active');
    if(!company)return;
    const shares=clamp(Math.round(Number(plan.shares)||1),1,200);
    const price=stockPrice(company);
    res.stocks=Array.isArray(res.stocks)?res.stocks:[];
    const holding=res.stocks.find(h=>h.companyId===company.id);
    if(plan.action==='buy'){
      const cost=price*shares;
      if((Number(res.money)||0)<cost){this.#addMemory(res,`我想买入「${company.name}」的股票，但现金不够。`,'work',2);return}
      res.money=(Number(res.money)||0)-cost;
      this.world.stockPool=(Number(this.world.stockPool)||0)+cost;
      if(holding)holding.shares+=shares;else res.stocks.push({companyId:company.id,shares});
      this.#recordTx('stock-buy',res.id,'stock',cost,`买入「${company.name}」${shares} 股`,company.locationId||'stock');
      this.#addMemory(res,`我买入了「${company.name}」的 ${shares} 股，花了 ${cost} 纯纯币。`,'work',4);
    }else if(plan.action==='sell'){
      const owned=holding?holding.shares:0;
      const sell=Math.min(owned,shares);
      if(sell<=0){this.#addMemory(res,`我想卖出「${company.name}」的股票，但我没有持仓。`,'work',2);return}
      const proceeds=price*sell;
      this.world.stockPool=(Number(this.world.stockPool)||0)-proceeds;
      res.money=(Number(res.money)||0)+proceeds;
      if(holding){holding.shares-=sell;if(holding.shares<=0)res.stocks=res.stocks.filter(h=>h.companyId!==company.id)}
      this.#recordTx('stock-sell','stock',res.id,proceeds,`卖出「${company.name}」${sell} 股`,company.locationId||'stock');
      this.#addMemory(res,`我卖出了「${company.name}」的 ${sell} 股，拿到 ${proceeds} 纯纯币。`,'work',4);
    }
    this.#touch();
  }
  // 兜底：模型明确说“开公司/开店/创业/筹备工作室”但漏填 company 字段时，按人物主线自动落地一家公司。
  #autoFoundFromPlan(res,plan){
    if(res.isChild||this.#companyOf(res.id))return null;
    const text=[plan.activity,plan.action].filter(Boolean).join(' ');
    if(!/开公司|开一家|创业|开工作室|开咖啡馆|开书店|开健身房|开小店|开店|创办|成立公司|注册公司/.test(text))return null;
    const preset=careerPresetFor(res.identity||'')||careerPresetFor(res.job||'');
    const type=preset?.companyType||companyTypeFor([res.identity,res.job,...(res.interests||[])].join(' '))?.type||`${res.job||'自己'}工作室`;
    const product=preset?.product||'自己的产品/服务';
    const name=`${res.name}的${type}`;
    const place=['home','cafe','bookstore','gym','store'].includes(plan.place)?plan.place:'home';
    return this.#createCompany(res,{name,type,product,place});
  }
  #buyCompanyShares(res,plan){
    if(res.isChild)return null;
    const target=this.#companyByRef(plan.target);
    if(!target||target.ownerId===res.id)return null;
    const owner=this.#resident(target.ownerId);
    if(!owner)return null;
    const existingStake=(target.investors||[]).reduce((s,inv)=>s+Math.max(0,Number(inv.stake)||0),0);
    const remaining=Math.max(0,COMPANY_SHARE.maxOutsideStake-existingStake);
    if(remaining<COMPANY_SHARE.minAmount*COMPANY_SHARE.stakePerCoin-1e-9){
      this.#addMemory(res,`我想入股「${target.name}」，但外部股份已经卖满了。`,'life',2);
      return null;
    }
    let amount=clamp(Math.round(Number(plan.amount)||0),COMPANY_SHARE.minAmount,COMPANY_SHARE.maxAmount);
    const maxAmount=Math.floor(remaining/COMPANY_SHARE.stakePerCoin+1e-9);
    if(amount>maxAmount)amount=maxAmount;
    if(amount<COMPANY_SHARE.minAmount)return null;
    if((Number(res.money)||0)<amount){
      this.#addMemory(res,`我想花${amount}纯纯币入股「${target.name}」，但现金不够。`,'life',2);
      return null;
    }
    const stake=Math.round(amount*COMPANY_SHARE.stakePerCoin*10000)/10000;
    res.money=(Number(res.money)||0)-amount;
    owner.money=(Number(owner.money)||0)+amount;
    target.investors=Array.isArray(target.investors)?target.investors:[];
    const existing=target.investors.find(inv=>inv.id===res.id);
    if(existing){
      existing.amount=(Number(existing.amount)||0)+amount;
      existing.stake=Math.round(((Number(existing.stake)||0)+stake)*10000)/10000;
      existing.name=res.name;
    }else{
      target.investors.push({id:res.id,name:res.name,amount,stake});
    }
    const pct=Math.round(stake*10000)/100;
    this.#recordTx('company-equity',res.id,owner.id,amount,`买下「${target.name}」${pct}% 股份`,target.locationId||'home');
    this.#recordEvent('company',`${res.name} 花 ${amount} 纯纯币买下「${target.name}」${pct}% 的股份，成为股东。`,{actorIds:[res.id,owner.id]});
    this.#addMemory(res,`我花${amount}纯纯币入股了${owner.name}的公司「${target.name}」，占${pct}%，之后按比例分享每日市场营收。`,'work',5,[owner.id]);
    this.#addMemory(owner,`${res.name}花${amount}纯纯币买下了我们公司「${target.name}」${pct}%的股份。`,'work',4,[res.id]);
    return target;
  }
  // 每日市场营收按外部持股比例分红；老板拿剩余部分。项目收入和居民购买仍归老板。
  #distributeDailyRevenue(company,revenue){
    const owner=this.#resident(company.ownerId);
    if(!owner)return 0;
    let distributed=0;
    for(const inv of company.investors||[]){
      const res=this.#resident(inv.id);
      const stake=Math.max(0,Number(inv.stake)||0);
      if(!res||stake<=0)continue;
      const share=Math.max(0,Math.min(revenue-distributed,Math.round(revenue*stake)));
      if(share<=0)continue;
      res.money=(Number(res.money)||0)+share;
      distributed+=share;
      const pct=Math.round(stake*10000)/100;
      this.#recordTx('company-revenue','market',res.id,share,`${company.name}每日营收（${pct}% 股东分红）`,company.locationId||res.location);
      this.#addMemory(res,`我入股的「${company.name}」今天给我分红 ${share} 纯纯币。`,'work',2);
      this.#autoRepayDebt(res,{keep:10,ratio:0.9});
      this.#autoSave(res,{keep:100,ratio:0.3,min:20});
    }
    const ownerShare=Math.max(0,revenue-distributed);
    if(ownerShare>0){
      owner.money=(Number(owner.money)||0)+ownerShare;
      this.#recordTx('company-revenue','market',owner.id,ownerShare,`${company.name}每日营收`,company.locationId||owner.location);
      this.#autoRepayDebt(owner,{keep:10,ratio:0.9});
      this.#autoSave(owner,{keep:100,ratio:0.3,min:20});
    }
    return ownerShare;
  }
  #applyCompanyPlan(res,plan){
    if(!plan||res.isChild)return;
    const action=plan.action||'found';
    if(action==='found'){this.#createCompany(res,plan);return;}
    if(action==='buyshares'){this.#buyCompanyShares(res,plan);this.#touch();return;}
    const company=this.#companyOf(res.id);
    if(!company)return;
    if(action==='invest'){
      const amount=clamp(Math.round(Number(plan.amount)||0),5,200);
      if(amount>0){
        this.#charge(res,amount,'company-invest',`给「${company.name}」投入`,company.locationId);
        company.capital=(Number(company.capital)||0)+amount;
        company.reputation=clamp((Number(company.reputation)||0)+Math.round(amount*0.6),0,100);
        this.#refreshCompanyLevel(company);
        this.#recordEvent('company',`${res.name} 给「${company.name}」投入 ${amount} 纯纯币，口碑提升到 ${company.reputation}。`,{actorIds:[res.id]});
        this.#addMemory(res,`我给自己的公司「${company.name}」投了${amount}纯纯币。`,'work',4);
      }
    }else if(action==='expand'){
      const place=cleanText(String(plan.place||''),20);
      company.branches=Array.isArray(company.branches)?company.branches:[];
      if(!COMPANY_BRANCH_LOCATIONS.includes(place)||place===company.locationId||company.branches.includes(place)){
        // 总部所在的空间不能再开分店，也不能重复开；无效指令直接忽略。
      }else if(company.branches.length>=MAX_COMPANY_BRANCHES){
        this.#addMemory(res,`我想给「${company.name}」再开一家分店，但分店数量已经到上限了。`,'work',2);
      }else{
        this.#charge(res,CURRENCY.branchCost,'company-invest',`为「${company.name}」开分店（${placeName(this.world,place)}）`,place);
        company.capital=(Number(company.capital)||0)+CURRENCY.branchCost;
        company.branches.push(place);
        company.reputation=clamp((Number(company.reputation)||0)+2,0,100);
        this.#refreshCompanyLevel(company);
        this.#recordEvent('company',`${res.name} 在${placeName(this.world,place)}给「${company.name}」开了一家分店。`,{actorIds:[res.id]});
        this.#addMemory(res,`我在${placeName(this.world,place)}给自己的公司「${company.name}」开了一家分店。`,'work',5);
      }
    }else if(action==='reprice'){
      const price=clamp(Math.round(Number(plan.price)||0),1,300);
      if(price!==company.price){
        company.price=price;
        this.#recordEvent('company',`${res.name} 把「${company.name}」的定价调整为 ${price} 纯纯币。`,{actorIds:[res.id]});
      }
    }else if(action==='promote'){
      const amount=clamp(Math.round(Number(plan.amount)||0),COMPANY_PROMOTION.minAmount,COMPANY_PROMOTION.maxAmount);
      if(amount>0){
        const prevActive=Number(company.promoUntil)>this.world.clock;
        const prevBoost=prevActive?Number(company.promoBoost)||0:0;
        const boost=Math.round(Math.min(COMPANY_PROMOTION.maxBoost,Math.max(COMPANY_PROMOTION.boostPerCoin*amount,prevBoost))*1000)/1000;
        this.#charge(res,amount,'company-promo',`为「${company.name}」投放广告`,company.locationId||'home');
        company.promoBoost=boost;
        company.promoUntil=Math.max(Number(company.promoUntil)||0,this.world.clock+COMPANY_PROMOTION.durationMinutes);
        const pct=Math.round(boost*100);
        this.#recordEvent('company',`${res.name} 花 ${amount} 纯纯币给「${company.name}」投放广告：接下来 12 个模拟小时每日市场营收 +${pct}%。`,{actorIds:[res.id]});
        this.#addMemory(res,`我给公司「${company.name}」投了${amount}纯纯币广告，接下来 12 个模拟小时每日市场营收提高 ${pct}%。`,'work',5);
      }
    }else if(action==='close'){
      company.status='closed';company.closedClock=this.world.clock;res.companyId=null;
    res.routine=routineFor(res);res.routineCompanyKey='';
      this.#recordEvent('company',`${res.name} 关掉了自己的公司「${company.name}」。`,{actorIds:[res.id]});
      this.#addMemory(res,`我关掉了自己的公司「${company.name}」。`,'work',5,[]);
    }
    this.#touch();
  }
  #recoverInterrupted(){
    let changed=false;
    for(const convo of this.world.conversations||[]){
      if(convo.ended==null){
        convo.ended=this.world.clock;
        convo.status='stopped';
        convo.summary=convo.summary||'这次对话被服务重启打断了。';
        changed=true;
      }
    }
    for(const res of this.world.residents||[]){
      if(res.status==='thinking'||res.status==='chatting'||res.chatId){
        res.status='idle';
        res.activity=null;
        res.chatId=null;
        res.moving=null;
        res.plan=null;
        res.actionUntil=null;
        res.actionPay=null;
        res.error='';
        res.nextThinkAt=this.world.clock;
        res.action='';
        changed=true;
      }else if(res.status==='idle'&&/服务重启|刚才的思考/.test(res.action||'')){
        res.action='';
        changed=true;
      }
    }
    if(changed){
      this.#recordEvent('system','服务重启，未完成的思考和对话已中断；居民会重新开始安排。');
      this.#touch();
    }
  }
  start(){
    if(this.timer)return;
    this.last=Date.now();
    this.timer=setInterval(()=>this.#tick(),1000);
    this.timer.unref?.();
  }
  stop(){if(this.timer)clearInterval(this.timer);this.timer=null}
  #touch(){this.store.saveWorld();this.onChange()}
  #apiForOwner(ownerId){
    const api=this.resolve(this.db,this.store,ownerId);
    return api||this.resolve(this.db,this.store,null);
  }
  #resident(id){return this.world.residents.find(r=>r.id===id)}
  #alive(res){return !!res&&this.world.residents.some(r=>r.id===res.id)}
  #recordEvent(type,text,extra={}){
    const event={id:++this.world.serial,type,text,clock:this.world.clock,...extra};
    this.world.events.unshift(event);
    if(this.world.events.length>MAX_EVENTS)this.world.events.length=MAX_EVENTS;
    return event;
  }
  #addMemory(res,text,kind='life',importance=2,about=[]){
    if(!this.#alive(res))return;
    res.memories??=[];
    res.memories.push({id:randomUUID(),clock:this.world.clock,kind,text:cleanText(text,200),importance,about});
    if(res.memories.length>MAX_MEMORIES)res.memories.splice(0,res.memories.length-MAX_MEMORIES);
  }
  #addInterest(res,interest){
    const out=addInterestUnique(res.interests,interest);
    res.interests=out.list;
    return out.added;
  }
  #addGrowth(res,growth){
    const word=cleanText(growth,60);
    if(!word)return false;
    res.growth??=[];
    res.growth.push(word);
    if(res.growth.length>10)res.growth.splice(0,res.growth.length-10);
    return true;
  }
  #relationsForNew(res){
    res.relations??={};
    for(const other of this.world.residents){
      if(other.id===res.id)continue;
      res.relations[other.id]??={affinity:0,trust:8,label:'刚认识'};
      other.relations??={};
      other.relations[res.id]??={affinity:0,trust:8,label:'刚认识'};
    }
  }
  #validateResidentInput(input,existing=null){
    const raw=input&&typeof input==='object'?input:{};
    const name=cleanText(raw.name??existing?.name,12);
    if(!name||name.length<1)throw new Error('请填写角色名（1-12 个字）');
    if(/[<>]/.test(name))throw new Error('角色名不能包含尖括号');
    if(this.world.residents.some(r=>r.id!==existing?.id&&r.name===name))throw new Error('镇上已经有同名居民了');
    const identity=cleanText(raw.identity??existing?.identity,24)||'镇民';
    const job=cleanText(raw.job??existing?.job,24)||identity;
    const personality=cleanText(raw.personality??existing?.personality,180)||'温和、有自己的小主意';
    const speaking=cleanText(raw.speaking??existing?.speaking,90)||'自然、口语化';
    const goal=cleanText(raw.goal??existing?.goal,140)||'把日子过好';
    const secret=cleanText(raw.secret??existing?.secret,180);
    const ageRaw=raw.age??existing?.age;
    const age=Number.isFinite(Number(ageRaw))?clamp(Number(ageRaw),16,99):undefined;
    const interests=Array.isArray(raw.interests)
      ?raw.interests
      :typeof raw.interests==='string'
        ?raw.interests.split(/[,，、\s]+/)
        :existing?.interests||[];
    const tags=interests.map(x=>cleanText(String(x),14)).filter(Boolean).slice(0,10);
    return {
      name,identity,job,personality,speaking,goal,secret,age,interests:tags,
      appearance:normalizeAppearance(raw.appearance??existing?.appearance)
    };
  }
  createResident(userId,input,{approved=false}={}){
    const user=this.db.users.find(u=>u.id===userId);
    if(!user)throw new Error('账号不存在');
    if(this.world.residents.length>=MAX_TOTAL_RESIDENTS)throw new Error('镇上最多容纳 '+MAX_TOTAL_RESIDENTS+' 位居民');
    const owned=this.world.residents.filter(r=>r.ownerId===userId).length;
    const max=Math.max(1,Math.min(48,Number(this.db.settings?.maxResidentsPerUser)||1));
    if(owned>=max)throw new Error(`每位用户最多创建 ${max} 位居民`);
    const data=this.#validateResidentInput(input);
    const res={
      id:randomUUID(),ownerId:userId,name:data.name,identity:data.identity,job:data.job,age:data.age,
      personality:data.personality,interests:data.interests,speaking:data.speaking,goal:data.goal,
      secret:data.secret,appearance:data.appearance,
      homeId:'home',homeName:`纯纯公寓 · ${data.name}的房间`,routine:routineFor({...data,homeId:'home'}),
      isChild:false,parents:[],selfChanges:[],
      location:'home',status:'idle',activity:null,action:'刚搬进来，正在整理房间',actionUntil:null,
      mood:'有点新鲜',thought:'',error:'',nextThinkAt:this.world.clock+10,
      needs:{energy:82,social:55,fun:52,hunger:72},relations:{},memories:[],diary:[],
      growth:[],moves:0,talks:0,createdAt:Date.now(),moving:null,plan:null,chatId:null,
      money:CURRENCY.startingResident,lastRentDay:Math.floor(this.world.clock/1440)+1-(this.world.clock%1440>=360?0:1),actionPay:null,
      userSuggestion:null,lastFacility:null,companyId:null,enthusiasm:68
    };
    this.#initMainline(res,false);
    this.world.residents.push(res);
    this.#relationsForNew(res);
    ensureStaffing(this.world);
    this.#recordEvent('movein',`${res.name} 搬进了纯纯公寓。`,{actorIds:[res.id]});
    this.#addMemory(res,`我搬进了纯纯公寓，开始和一群新室友一起生活。`,'life',4);
    this.#touch();
    return res;
  }
  updateResident(userId,residentId,input){
    const user=this.db.users.find(u=>u.id===userId);
    const res=this.#resident(residentId);
    if(!user||!res)throw new Error('角色不存在');
    if(res.aiManaged)throw Object.assign(new Error('星港镇是 AI 完全自治镇，玩家无权修改这里的居民'),{status:403});
    if(res.ownerId!==userId)throw Object.assign(new Error('只能修改自己的角色'),{status:403});
    const data=this.#validateResidentInput(input,res);
    const designChanged=!!input&&typeof input==='object'&&['identity','job','interests','goal'].some(k=>Object.prototype.hasOwnProperty.call(input,k));
    const oldName=res.name,oldJob=res.job,oldIdentity=res.identity;
    Object.assign(res,data);
    if(designChanged){
      const preset=careerPresetFor(res.identity||'');
      const fields=careerFamilies([res.identity,res.job||'',...(res.interests||[])].join(' '));
      res.core={
        identity:res.identity||'',job:res.job||'',fields,
        interests:(res.interests||[]).slice(),goal:String(res.goal||''),
        companyType:preset?.companyType||res.core?.companyType||'',
        product:preset?.product||res.core?.product||'',
        ambition:companyAmbitionFor(res)
      };
      res.companyAmbition=res.core.ambition;
      res.jobChanges=0;
      res.lastJobChangeAt=0;
    }
    if(res.job!==oldJob||res.identity!==oldIdentity)res.routine=routineFor(res);
    if(oldName!==res.name)this.#recordEvent('rename',`${oldName} 改名为 ${res.name}。`,{actorIds:[res.id]});
    this.#touch();
    return res;
  }
  removeResident(userId,residentId){
    const user=this.db.users.find(u=>u.id===userId);
    const res=this.#resident(residentId);
    if(!user||!res)throw new Error('角色不存在');
    if(res.aiManaged)throw Object.assign(new Error('星港镇是 AI 完全自治镇，玩家无权移除这里的居民'),{status:403});
    if(res.ownerId!==userId)throw Object.assign(new Error('只能移除自己的角色'),{status:403});
    this.#removeResidentInternal(res,'居民本人');
    this.#touch();
  }
  #removeResidentInternal(res,by='系统'){
    const convo=res.chatId&&this.world.conversations.find(c=>c.id===res.chatId);
    if(convo&&convo.ended==null){
      convo.ended=this.world.clock;convo.status='stopped';
      for(const id of convo.members)if(id!==res.id){
        const other=this.#resident(id);
        if(other){other.chatId=null;other.status='idle';other.activity=null;other.action='刚才的对话被打断了';other.nextThinkAt=this.world.clock+8}
        this.busy.delete(id);
      }
    }
    this.busy.delete(res.id);
    for(const company of this.world.companies||[]){
      if(company.ownerId===res.id&&company.status!=='closed'){company.status='closed';company.closedClock=this.world.clock}
      if(Array.isArray(company.investors))company.investors=company.investors.filter(inv=>inv.id!==res.id);
    }
    this.world.residents=this.world.residents.filter(r=>r.id!==res.id);
    for(const other of this.world.residents)delete other.relations?.[res.id];
    for(const c of this.world.conversations){
      if(c.ended==null&&c.members.includes(res.id)){c.ended=this.world.clock;c.status='stopped'}
    }
    ensureStaffing(this.world);
    this.#recordEvent('leave',`${res.name} 离开了纯纯镇。`,{actorIds:[res.id]});
  }
  removeUserResidents(userId){
    for(const res of [...this.world.residents].filter(r=>r.ownerId===userId))this.#removeResidentInternal(res,'账号删除');
    this.#touch();
  }
  #setRelationsAllRoommates(){
    const main=this.world.residents.filter(r=>!r.townId||r.townId==='chun');
    for(const a of main){
      a.relations??={};
      for(const b of main){
        if(a.id===b.id)continue;
        a.relations[b.id]={affinity:4,trust:14,label:'室友'};
      }
    }
  }
  seedDemo(adminId){
    if(this.world.residents.some(r=>!r.townId||r.townId==='chun'))throw new Error('小镇里已经有居民了。要重新开始，请先重置小镇。');
    for(const demo of DEMO_RESIDENTS){
      const data=this.#validateResidentInput(demo);
      const res={
        id:randomUUID(),ownerId:'town',name:data.name,identity:data.identity,job:data.job,age:data.age,
        personality:data.personality,interests:data.interests,speaking:data.speaking,goal:data.goal,
        secret:data.secret,appearance:data.appearance,
        homeId:'home',homeName:`纯纯公寓 · ${data.name}的房间`,routine:routineFor({...data,homeId:'home'}),
        isChild:false,parents:[],selfChanges:[],
        location:'home',status:'idle',activity:null,action:'刚搬进来，正在整理行李',actionUntil:null,
        mood:demo.mood||'有点新鲜',thought:'',error:'',nextThinkAt:this.world.clock,
        needs:{energy:82,social:55,fun:52,hunger:72},relations:{},memories:[],diary:[],
        growth:[],moves:0,talks:0,createdAt:Date.now(),moving:null,plan:null,chatId:null,
        money:CURRENCY.startingResident,lastRentDay:Math.floor(this.world.clock/1440)+1-(this.world.clock%1440>=360?0:1),actionPay:null,companyId:null,enthusiasm:68
      };
      this.#initMainline(res,false);
      this.world.residents.push(res);
    }
    this.world.transactions=[];
    this.world.companies=[];
    ensureStaffing(this.world);
    this.#setRelationsAllRoommates();
    for(const res of this.world.residents)if(!res.townId||res.townId==='chun')this.#addMemory(res,'我和五位新室友一起搬进了纯纯公寓。大家看起来都还不熟。','life',5);
    this.#recordEvent('system','六位新居民搬进了纯纯公寓。纯纯镇的故事开始了。');
    this.#touch();
  }
  resetWorld(){
    this.busy.clear();
    this.world.residents=[];
    this.world.conversations=[];
    this.world.events=[];
    this.world.notices=[];
    this.world.clock=8*60;
    this.world.paused=true;
    this.world.speed=1;
    this.world.serial=0;
    this.world.diarySeq=0;
    this.world.buildings=structuredClone(INITIAL_BUILDINGS);
    this.world.families=[];
    this.world.staffing={};
    this.world.playerChats={};
    this.world.transactions=[];
    this.world.companies=[];
    this.world.lastError=null;
    this.lastError=null;
    delete this.world.player;
    if(this.aiTownEnabled)this.#ensureAiTown();
    this.#recordEvent('system','小镇重新开始了；镇民和用户都回到了新的起点。');
    this.#touch();
  }
  setPaused(paused){
    if(!paused&&!hasAnyApi(this.db))throw new Error('还没有配置模型 API。请先在顶栏「模型 API」配置。');
    this.world.paused=!!paused;
    if(!paused){
      this.last=Date.now();
      if(this.realTime&&this.world.speed===1&&this.world.clock<realClockMinutes()-1)this.world.clock=realClockMinutes();
      // Residents that finished waiting while paused should get a chance to think.
      for(const res of this.world.residents)if(res.status==='idle'&&res.nextThinkAt<this.world.clock)res.nextThinkAt=this.world.clock;
    }
    this.#touch();
  }
  setSpeed(speed){
    const value=Number(speed);
    const allowed=this.realTime?[1,60,120]:[1,2,4];
    if(!allowed.includes(value))throw new Error(this.realTime?'速度只能是 1×（现实同步）、60× 或 120× 快进':'速度只能是 1、2 或 4 倍');
    this.world.speed=value;
    if(this.realTime){
      if(value===1){
        const target=realClockMinutes();
        const prev=this.world.clock;
        this.world.clock=target;
        if(prev-target>2){
          for(const res of this.world.residents||[]){
            if(Number.isFinite(res.nextThinkAt)&&res.nextThinkAt>target)res.nextThinkAt=target+Math.random()*3;
            if(res.status==='acting'&&Number.isFinite(res.actionUntil)&&res.actionUntil>target+15)res.actionUntil=target+5+Math.random()*10;
          }
        }
      }
      this.last=Date.now();
    }
    this.#touch();
  }
  setConcurrency(value){
    const n=Math.max(1,Math.min(8,Math.round(Number(value)||1)));
    this.limiter.limit=n;
    if(this.db.settings)this.db.settings.aiConcurrency=n;
    this.store.saveDb();
    return n;
  }
  announce(text,by){
    const value=cleanText(text,160);
    if(!value||value.length<2)throw new Error('公告至少写 2 个字');
    const notice={id:randomUUID(),text:value,at:this.world.clock,by:cleanText(by,24)||'管理员'};
    this.world.notices.unshift(notice);
    this.world.notices=this.world.notices.slice(0,8);
    this.#recordEvent('notice',`社区公告：${value}`,{by:notice.by});
    this.#touch();
    return notice;
  }
  clearNotices(){
    this.world.notices=[];
    this.#touch();
  }
  // 传话实验：把一段消息随机植入给一位成年居民；之后在和别人聊天时传播。
  status(){
    return {
      clock:this.world.clock,paused:this.world.paused,speed:this.world.speed,
      residents:this.world.residents.length,conversations:this.world.conversations.length,
      messages:this.world.residents.reduce((n,r)=>n+(r.memories?.length||0),0),
      busy:this.busy.size,active:this.limiter.active,queue:this.limiter.queue.length,lastError:this.world.lastError||null
    };
  }
  #tick(){
    const now=Date.now();
    const dt=Math.min(5,Math.max(0,(now-this.last)/1000));
    this.last=now;
    if(this.realTime&&this.#ensureTownReports())this.#touch();
    let simMinutes;
    if(this.realTime&&this.world.speed===1){
      const target=realClockMinutes(now);
      simMinutes=Math.max(0,target-this.world.clock);
      this.world.clock=target;
      if(this.world.paused)return;
    }else{
      if(this.world.paused)return;
      const perSecond=this.realTime?this.world.speed/60:SIM_MINUTES_PER_SECOND*this.world.speed;
      simMinutes=dt*perSecond;
      this.world.clock+=simMinutes;
    }
    // 服务器跨午夜运行时也要触发新节日的系统事件和居民记忆。
    if(this.#ensureHolidayGreeting())this.#touch();
    if(this.realTime&&now-(this.lastAutoCompanyAt||0)>20000){this.lastAutoCompanyAt=now;if(this.#ensureMainCompanies())this.#touch();}
    if(this.realTime&&now-(this.lastDebtSweepAt||0)>15000){
      this.lastDebtSweepAt=now;
      for(const res of this.world.residents||[]){
        if(res.isChild)continue;
        if(Number(res.debt)>0){
          if(Number(res.money)>15)this.#autoRepayDebt(res,{keep:10,ratio:0.9});
        }else{
          this.#autoSave(res,{keep:100,ratio:0.5,min:20});
        }
      }
    }
    this.#updateNeeds(simMinutes);
    for(const res of [...this.world.residents])this.#progress(res);
    this.#returnAiResidentsHome();
    this.#checkBuilds();
    this.#dailyEconomy();
    this.#schedule();
    this.#maybeReflect();
    this.#maybeCompactPersonality();
    this.#touch();
  }
  #updateNeeds(minutes){
    if(minutes<=0)return;
    const hours=minutes/60;
    for(const res of this.world.residents){
      res.needs??={energy:70,social:50,fun:50,hunger:70};
      const busyActivity=res.status==='acting'||res.status==='chatting'?res.activity:null;
      const rates=busyActivity?activityRates(busyActivity):null;
      if(rates){
        res.needs.energy=clamp(res.needs.energy+rates.energy*hours,0,100);
        res.needs.social=clamp(res.needs.social+rates.social*hours,0,100);
        res.needs.fun=clamp(res.needs.fun+rates.fun*hours,0,100);
        res.needs.hunger=clamp(res.needs.hunger+rates.hunger*hours,0,100);
      }else{
        res.needs.energy=clamp(res.needs.energy-4*hours,0,100);
        res.needs.social=clamp(res.needs.social-5*hours,0,100);
        res.needs.fun=clamp(res.needs.fun-4*hours,0,100);
        res.needs.hunger=clamp(res.needs.hunger-7*hours,0,100);
      }
    }
  }
  #progress(res){
    if(res.status==='moving'&&res.moving&&this.world.clock>=res.moving.end){
      const target=res.moving.to;
      const plan=res.plan;
      res.moving=null;
      res.location=target;
      res.status='idle';
      res.plan=null;
      if(plan){
        if(plan.lifeEvent&&this.#resolveLifeEvent(res,plan))return;
        if(plan.build&&this.#startBuild(res,plan))return;
        if(plan.talkTo&&this.#tryStartChat(res,plan.talkTo))return;
        this.#startAction(res,plan);
      }else res.nextThinkAt=this.world.clock;
    }
    if(res.status==='acting'&&res.actionUntil!=null&&this.world.clock>=res.actionUntil&&!this.busy.has(res.id)&&!res.chatId){
      this.#settleCompanyWork(res);
      res.status='idle';
      res.activity=null;
      res.lastAction=res.action;
      res.action='';
      res.actionUntil=null;
      res.nextThinkAt=this.world.clock;
    }
  }
  #schedule(){
    // Do not put every resident into "thinking" at once. With a local 8B model
    // a six-person queue would freeze the whole town; keeping only as many
    // decisions in flight as the model limiter allows leaves the others idle
    // (and available as conversation partners).
    let thinking=this.world.residents.reduce((n,r)=>n+(r.status==='thinking'?1:0),0);
    // 按“最该思考”的先后排队：否则排在前面的主镇居民会一直占满并发，
    // 星港镇的 AI 居民永远轮不到（即使他们已经等了很久）。
    for(const res of [...this.world.residents].sort((a,b)=>(Number(a.nextThinkAt)||0)-(Number(b.nextThinkAt)||0))){
      if(res.isChild)continue;
      if(thinking>=this.limiter.limit)break;
      if(this.busy.has(res.id)||res.chatId)continue;
      if(res.status==='moving'||res.status==='acting'||res.status==='thinking'||res.status==='chatting')continue;
      if(this.world.clock<res.nextThinkAt)continue;
      this.#decide(res);
      thinking++;
    }
  }
  #setError(res,error){
    res.status='error';
    res.activity=null;
    res.error=cleanError(error);
    res.nextThinkAt=this.world.clock+30;
    this.lastError={at:this.world.clock,message:res.error,resident:res.name};
    this.world.lastError={...this.lastError};
    this.#recordEvent('error',`${res.name} 的行动没有成功：${res.error}`,{actorIds:[res.id]});
  }
  #apiForResident(res){
    const owner=this.db.users.find(u=>u.id===res.ownerId);
    if(owner?.disabled)return null;
    return this.#apiForOwner(res.ownerId);
  }
  async #decide(res){
    if(res.isChild||this.busy.has(res.id)||!this.#alive(res))return;
    if(this.world.paused)return;
    this.busy.add(res.id);
    res.status='thinking';
    res.activity=null;
    res.error='';
    this.#touch();
    try{
      const api=this.#apiForResident(res);
      if(!api)throw new AiError('该居民的所有者没有配置模型 API，且全站也没有默认 API');
      const data=await this.limiter.run(()=>this.chat(api,{
        system:'',user:'',messages:decisionMessages(this.world,res),temperature:0.9,maxTokens:360
      }));
      if(!this.#alive(res))return;
      const plan=this.#validateDecision(res,data);
      res.thought=plan.thought;
      res.mood=plan.mood;
      this.lastError=null;this.world.lastError=null;
      this.#applyPlan(res,plan);
    }catch(error){
      if(this.#alive(res))this.#setError(res,error);
    }finally{
      // If this decision started a conversation, the chat owns the busy lock
      // until it finishes. Removing it here would let the resident be scheduled
      // twice while still chatting.
      if(!res.chatId)this.busy.delete(res.id);
      this.#touch();
    }
  }
  #validateDecision(res,data){
    if(!data||typeof data!=='object')throw new AiError('模型没有返回决策对象');
    const locs=allLocations(this.world);
    const placeRaw=cleanText(String(data.place??''),40);
    const actionRaw=cleanText(data.action,80).replace(/[。．.!！?？\s]+$/,'');
    const thoughtRaw=cleanText(data.thought??data.thoughts,260);
    let travel=null;
    if(data.travel&&typeof data.travel==='object'){
      const to=cleanText(String(data.travel.to||data.travel.town||''),12).toLowerCase();
      const via=cleanText(String(data.travel.via||''),12).toLowerCase();
      const from=townIdOfLocation(this.world,res.location);
      const townIds=['chun',...(this.world.towns||[]).filter(t=>t.id!=='chun').map(t=>t.id)];
      if(townIds.includes(to)&&to!==from&&['bridge','dock','rail'].includes(via))travel={to,via};
      // AI 镇居民不主动跨镇；跨镇来往由纯纯镇居民来访完成。
      if(travel&&res.aiManaged)travel=null;
    }
    let loc=locs.find(l=>l.id===placeRaw)||locs.find(l=>l.name===placeRaw||l.short===placeRaw);
    if(!loc){
      // The model occasionally leaves place empty or uses a place name in the
      // action instead of the enum. Recover from the text; otherwise stay put.
      const text=`${placeRaw} ${actionRaw} ${thoughtRaw}`;
      loc=locs.find(l=>text.includes(l.name)||text.includes(l.short))
        ||locs.find(l=>l.id===res.location)||locs[0];
    }
    // 跨镇只能走跨海大桥/码头/铁路。模型选了另一座镇的地点却没填 travel 时，
    // 不把它硬按在原地，而是按它的意图自动安排跨海交通，让两镇真的来往起来。
    if(!travel){
      const fromTown=townIdOfLocation(this.world,res.location);
      const toTown=townIdOfLocation(this.world,loc.id);
      const wantsFound=!!data.company&&typeof data.company==='object'&&cleanText(String(data.company.action||'found'),12).toLowerCase()==='found';
      const aiHome=res.aiManaged&&res.townId&&res.townId!=='chun'?res.townId:null;
      if(aiHome&&fromTown!==aiHome){
        // AI 镇居民如果已经在外面，下一轮直接回本镇。
        travel={to:aiHome,via:'rail'};
      }
      if(!travel){
        if(wantsFound&&aiHome&&fromTown===aiHome){
          // AI 镇居民本地创业：place 写了别处也留在本镇开公司。
          loc=locs.find(l=>l.id===`${aiHome}-market`)||locs.find(l=>l.id===res.location)||loc;
        }else if(aiHome&&fromTown===aiHome&&toTown!==aiHome){
          // AI 镇居民尽量留在本镇，不因为选到主镇地点就自动跨海过去。
          loc=locs.find(l=>l.id===`${aiHome}-plaza`)||locs.find(l=>l.id===`${aiHome}-home`)||locs.find(l=>l.id===res.location)||loc;
        }else if(toTown!==fromTown){
          const text=`${actionRaw} ${thoughtRaw}`;
          const via=/铁路|火车|列车/.test(text)?'rail':/码头|渡轮|渡船|坐船/.test(text)?'dock':'bridge';
          travel={to:toTown,via};
        }
      }
    }
    // Optional construction project.
    let build=null;
    if(data.build&&typeof data.build==='object'){
      const plot=plotById(cleanText(data.build.plot,40));
      const type=buildingTypeById(cleanText(data.build.type,24));
      if(plot&&type&&!buildingAt(this.world,plot.id)){
        const styleRaw=cleanText(data.build.style,12);
        const style=['cute','modern','wood','brick','pastel','classic','forest'].includes(styleRaw)?styleRaw:'';
        build={plot:plot.id,type:type.id,name:cleanText(data.build.name,24)||type.name,style};
        loc=locs.find(l=>l.id===plot.id)||loc;
      }
    }
    // Optional life event, only with a real target.
    const talkRaw=cleanText(String(data.talkTo??''),50);
    let target=null;
    if(talkRaw&&talkRaw!=='null'&&talkRaw!=='none'&&talkRaw!==res.id){
      target=this.world.residents.find(r=>r.id===talkRaw||r.name===talkRaw);
      if(!target){
        const matches=this.world.residents.filter(r=>r.id!==res.id&&(r.name.includes(talkRaw)||talkRaw.includes(r.name)));
        if(matches.length===1)target=matches[0];
      }
      if(target&&target.id===res.id)target=null;
    }
    let lifeEvent=null;
    const lifeRaw=cleanText(String(data.lifeEvent??''),20).toLowerCase();
    if(!build&&target&&['confess','propose','havechild'].includes(lifeRaw)){
      if(lifeRaw==='havechild'&&target.isChild)target=null;
      if(target){
        lifeEvent=lifeRaw==='havechild'?'haveChild':lifeRaw;
        if(target.location!==res.location){
          const targetLoc=locs.find(l=>l.id===target.location);
          if(targetLoc)loc=targetLoc;
        }
      }
    }
    let activity=build?'build':normalizeActivity(data.activity,actionRaw);
    if(!build&&activity==='build')activity='work';
    // 有公司的人经营/工作必须去公司所在的创业空间，不能把公寓当公司。
    if(!build&&!travel&&activity==='work'){
      const ownCompany=this.#companyOf(res.id);
      if(ownCompany){
        const allowed=[ownCompany.locationId,...(ownCompany.branches||[])].filter(Boolean);
        if(allowed.length&&!allowed.includes(loc.id)){
          const companyLoc=locs.find(l=>l.id===ownCompany.locationId);
          if(companyLoc)loc=companyLoc;
        }
      }
    }
    if(lifeEvent)activity=lifeEvent==='haveChild'?'family':'romance';
    let duration=Math.round(Number(data.duration)||60);
    if(build)duration=clamp(duration||120,60,240);
    else if(lifeEvent)duration=30;
    else duration=clamp(duration,10,480);
    // 职业方向只能沿人物主线小幅调整，不能突然转行。
    const jobRaw=typeof data.job==='string'?cleanText(data.job,24):'';
    const job=(jobRaw&&!/^\d+$/.test(jobRaw)&&!['null','none','不换','不变','保持'].includes(jobRaw)&&jobRaw!==res.job&&this.#jobAllowed(res,jobRaw))?jobRaw:null;
    // 自由消费：可以买任何东西；如果写 company，就从那位居民的公司购买（钱进对方口袋）。
    let purchase=null;
    const buyRaw=data.purchase&&typeof data.purchase==='object'?data.purchase:(data.buy&&typeof data.buy==='object'?data.buy:null);
    if(buyRaw){
      const item=cleanText(buyRaw.item,40);
      const amount=Math.round(Number(buyRaw.amount));
      if(item&&Number.isFinite(amount)&&amount>=1&&amount<=300){
        const targetCompany=buyRaw.company?this.#companyByRef(buyRaw.company):null;
        purchase={item,amount,companyId:targetCompany&&targetCompany.ownerId!==res.id?targetCompany.id:null};
      }
    }
    // 公司：found / invest / reprice / close。
    let companyPlan=null;
    if(data.company&&typeof data.company==='object'){
      const action=cleanText(String(data.company.action||'found'),12).toLowerCase();
      if(action==='found'){
        const name=cleanText(data.company.name,24),type=cleanText(data.company.type,24),product=cleanText(data.company.product,60);
        const price=clamp(Math.round(Number(data.company.price)||20),1,300);
        const place=cleanText(String(data.company.place||data.company.location||''),20);
        const sign=cleanText(data.company.sign??data.company.signText,18);
        if(name.length>=2)companyPlan={action:'found',name,type,product,price,place,...(sign?{sign}:{})};
      }else if(action==='invest'){
        const amount=Math.round(Number(data.company.amount)||0);
        if(Number.isFinite(amount)&&amount>=5&&amount<=200)companyPlan={action:'invest',amount};
      }else if(action==='reprice'){
        const price=Math.round(Number(data.company.price)||0);
        if(Number.isFinite(price)&&price>=1&&price<=300)companyPlan={action:'reprice',price};
      }else if(action==='expand'){
        const place=cleanText(String(data.company.place||data.company.location||''),20);
        if(place)companyPlan={action:'expand',place};
      }else if(action==='buyshares'){
        const target=cleanText(String(data.company.target||data.company.company||data.company.name||''),40);
        const amount=Math.round(Number(data.company.amount)||0);
        if(target&&amount>=COMPANY_SHARE.minAmount&&amount<=COMPANY_SHARE.maxAmount)companyPlan={action:'buyshares',target,amount};
      }else if(action==='promote'){
        const amount=Math.round(Number(data.company.amount)||0);
        if(amount>=COMPANY_PROMOTION.minAmount&&amount<=COMPANY_PROMOTION.maxAmount)companyPlan={action:'promote',amount};
      }else if(action==='close'){companyPlan={action:'close'};}
    }
    // 股票/证券：低买高卖；股价随公司口碑、等级、营收和成交而涨跌。
    let stock=null;
    if(data.stock&&typeof data.stock==='object'){
      const action=cleanText(String(data.stock.action||'buy'),8).toLowerCase();
      const targetRaw=cleanText(String(data.stock.target||data.stock.company||''),40);
      const shares=Math.round(Number(data.stock.shares||data.stock.amount));
      const targetCompany=targetRaw?this.#companyByRef(targetRaw):null;
      if((action==='buy'||action==='sell')&&targetCompany&&targetCompany.status==='active'&&targetCompany.ownerId!==res.id&&Number.isFinite(shares)&&shares>=1&&shares<=200){
        stock={action,target:targetCompany.id,shares};
      }
    }
    // 自由赠予：只能送给镇上的其他居民；用户没有可直接转账的钱包。
    let gift=null;
    if(data.gift&&typeof data.gift==='object'){
      const toRaw=cleanText(String(data.gift.to??''),40);
      const amount=Math.round(Number(data.gift.amount));
      if(toRaw&&Number.isFinite(amount)&&amount>=1&&amount<=200){
        let who=this.world.residents.find(r=>r.id===toRaw||r.name===toRaw);
        if(!who){
          const matches=this.world.residents.filter(r=>r.id!==res.id&&(r.name.includes(toRaw)||toRaw.includes(r.name)));
          if(matches.length===1)who=matches[0];
        }
        if(who&&who.id!==res.id)gift={to:who.id,name:who.name,amount};
      }
    }
    // 银行：存款/取款/借款/还款，金额由居民自己填。
    let bank=null;
    if(data.bank&&typeof data.bank==='object'){
      const action=cleanText(String(data.bank.action??''),12).toLowerCase();
      const amount=Math.round(Number(data.bank.amount));
      if(['deposit','withdraw','loan','repay'].includes(action)&&Number.isFinite(amount)&&amount>=1&&amount<=CURRENCY.loanLimit){
        bank={action,amount};
      }
    }
    let actionText=actionRaw, thoughtText=thoughtRaw;
    // 场景人数上限：满员后不能再前往；施工/建造不受限，已在场的人不会被赶走。
    if(!build){
      const fromTown=townIdOfLocation(this.world,res.location);
      let note='';
      if(travel){
        const to=travel.to;
        const gateOf=via=>via==='rail'?(to==='chun'?'plaza':`${to}-station`):(to==='chun'?'dock':`${to}-dock`);
        const g=gateOf(travel.via);
        if(res.location!==g&&this.#occupancy(g,res.id)>=locationCapacity(this.world,g)){
          const alt=travel.via==='rail'?'bridge':'rail';
          const g2=gateOf(alt);
          if(this.#occupancy(g2,res.id)<locationCapacity(this.world,g2)){
            travel={...travel,via:alt};
          }else{
            const fb=this.#capacityFallback(res,fromTown,g);
            const stay=locationById(this.world,res.location);
            travel=null;
            loc=fb||stay||loc;
            note=`（${placeName(this.world,g)}已满，改去${loc.name}）`;
          }
        }
      }else if(res.location!==loc.id&&this.#occupancy(loc.id,res.id)>=locationCapacity(this.world,loc.id)){
        const town=loc.townId||townIdOfLocation(this.world,loc.id);
        const fb=this.#capacityFallback(res,town,loc.id)||this.#capacityFallback(res,fromTown,loc.id);
        if(fb){note=`（${loc.name}已满，改去${fb.name}）`;loc=fb;}
        else{const stay=locationById(this.world,res.location)||loc;note=`（${loc.name}已满，先留在${stay.name}）`;loc=stay;}
      }
      if(note){actionText=`${actionText||('在'+loc.name+'待一会儿')} ${note}`;thoughtText=`${thoughtText||''} ${note}`.trim();}
    }
    return {
      place:loc.id,activity,duration,talkTo:target?.id||null,build,lifeEvent,job,purchase,gift,bank,company:companyPlan,stock,travel,
      action:actionText||('在'+loc.name+'待一会儿'),
      mood:cleanText(data.mood,10)||'平静',
      thought:thoughtText
    };
  }
  #applyTravel(res,travel){
    const townIds=['chun',...(this.world.towns||[]).filter(t=>t.id!=='chun').map(t=>t.id)];
    if(!travel||!townIds.includes(travel.to))return false;
    const from=townIdOfLocation(this.world,res.location);
    if(travel.to===from)return false;
    const viaLabel={bridge:'跨海大桥',dock:'码头渡轮',rail:'跨海铁路'}[travel.via]||'跨海交通';
    const dest=travel.to==='chun'?(travel.via==='rail'?'plaza':'dock'):`${travel.to}-${travel.via==='rail'?'station':'dock'}`;
    const fromName=placeName(this.world,res.location),toName=placeName(this.world,dest);
    res.location=dest;res.moving=null;res.status='idle';res.activity=null;res.plan=null;res.chatId=null;res.actionUntil=null;
    if(res.townId&&res.townId!=='chun'){res.awaySince=townIdOfLocation(this.world,dest)===res.townId?null:this.world.clock}
    res.action=`乘${viaLabel}从${fromName}前往${toName}`;res.nextThinkAt=this.world.clock+45;
    res.enthusiasm=clamp((Number(res.enthusiasm)||68)+2,0,100);
    this.#recordEvent('travel',`${res.name} 乘${viaLabel}从${fromName}前往${toName}。`,{actorIds:[res.id]});
    this.#addMemory(res,`我乘${viaLabel}从${fromName}去了${toName}。`,'life',3);
    this.#touch();
    return true;
  }
  #applyPlan(res,plan){
    if(!this.#alive(res))return;
    res.mood=plan.mood;
    res.thought=plan.thought;
    res.plan=plan;
    if(plan.travel&&this.#applyTravel(res,plan.travel))return;
    if(plan.job&&plan.job!==res.job&&this.#jobAllowed(res,plan.job)){
      const old=res.job||'无业';
      res.job=plan.job;
      res.jobChanges=(res.jobChanges||0)+1;
      res.lastJobChangeAt=this.world.clock;
      res.routine=routineFor(res);
      this.#recordEvent('job',`${res.name} 的职业方向在原主线内调整为：${old} → ${res.job}。`,{actorIds:[res.id]});
      this.#addMemory(res,`我调整了职业方向：现在更专注于${res.job}。`,'life',4);
    }
    if(plan.company)this.#applyCompanyPlan(res,plan.company);
    else this.#autoFoundFromPlan(res,plan);
    if(plan.stock)this.#applyStock(res,plan.stock);
    if(res.location===plan.place){
      res.plan=null;
      if(plan.lifeEvent&&this.#resolveLifeEvent(res,plan))return;
      if(plan.build&&this.#startBuild(res,plan))return;
      if(plan.talkTo&&this.#tryStartChat(res,plan.talkTo))return;
      this.#startAction(res,plan);
      return;
    }
    const points=routePointsIn(this.world,res.location,plan.place);
    const minutes=Math.max(4,Math.round(pathDistance(points)/55));
    res.moving={from:res.location,to:plan.place,path:points,start:this.world.clock,end:this.world.clock+minutes};
    res.status='moving';
    res.activity=null;
    res.action='前往'+placeName(this.world,plan.place);
    res.nextThinkAt=res.moving.end+plan.duration;
    this.#recordEvent('move',`${res.name} 从${placeName(this.world,res.location)}出发，走向${placeName(this.world,plan.place)}。`,{actorIds:[res.id]});
  }
  #startAction(res,plan){
    res.plan=null;
    res.moving=null;
    res.status='acting';
    res.activity=plan.activity;
    res.action=plan.action;
    res.actionUntil=this.world.clock+plan.duration;
    res.nextThinkAt=res.actionUntil;
    res.mood=plan.mood||res.mood;
    this.#settleStartCosts(res,plan);
    const facility=this.#applyFacility(res,plan);
    const alreadyHasPlace=/^在/.test(plan.action);
    const place=placeName(this.world,res.location);
    const useText=facility?`（用了${facility.name}）`:'';
    this.#recordEvent('action',`${res.name} ${alreadyHasPlace?plan.action:`在${place}${plan.action}`}${useText}。`,{actorIds:[res.id]});
    this.#addMemory(res,alreadyHasPlace?`我${plan.action}${facility?`，用了${facility.name}`:''}。`:`我在${place}${plan.action}${facility?`，用了${facility.name}`:''}。`,'life',2);
  }
  // 让房间里的设施真正发挥作用：按当前活动和建筑内设施给出需求加成。
  #applyFacility(res,plan){
    const facility=facilityForActivity(this.world,res.location,plan.activity);
    if(!facility){res.lastFacility=null;return null}
    res.needs??={energy:70,social:50,fun:50,hunger:70};
    for(const [key,value] of Object.entries(facility.effects||{})){
      if(key in res.needs)res.needs[key]=clamp((res.needs[key]??50)+value,0,100);
    }
    res.lastFacility={name:facility.name,room:facility.room,activity:plan.activity,label:facility.label,effects:facility.effects,clock:this.world.clock};
    return facility;
  }
  #familyOf(residentId){
    return (this.world.families||[]).find(f=>(f.partners||[]).includes(residentId))||null;
  }
  #startBuild(res,plan){
    if(!plan?.build)return false;
    const plot=plotById(plan.build.plot);
    const type=buildingTypeById(plan.build.type);
    if(!plot||!type||buildingAt(this.world,plot.id))return false;
    const name=cleanText(plan.build.name,24)||type.name;
    const duration=clamp(plan.duration||120,30,240);
    const building={
      id:plot.id,plotId:plot.id,kind:type.id,name,short:type.short||type.name,built:false,style:plan.build.style||'',
      buildUntil:this.world.clock+duration,builderId:res.id,ownerId:res.ownerId,
      homeFor:type.id==='house'?res.id:null,desc:type.desc||plot.desc,createdAt:this.world.clock
    };
    this.world.buildings.push(building);
    res.plan=null;res.moving=null;res.status='acting';res.activity='build';
    res.action=`在${plot.name}建造「${name}」`;res.actionUntil=building.buildUntil;res.nextThinkAt=building.buildUntil;res.actionPay=null;
    res.mood=plan.mood||res.mood;
    this.#recordEvent('build',`${res.name} 开始在${plot.name}建造「${name}」。`,{actorIds:[res.id]});
    this.#addMemory(res,`我决定在${plot.name}建造「${name}」。`,'life',3);
    this.#touch();
    return true;
  }
  #checkBuilds(){
    let changed=false;
    for(const b of this.world.buildings||[]){
      if(b.built||b.buildUntil==null||this.world.clock<b.buildUntil)continue;
      b.built=true;b.builtAt=this.world.clock;
      const builder=this.#resident(b.builderId);
      if(b.homeFor&&builder){
        builder.homeId=b.plotId;builder.homeName=b.name;
        this.#addMemory(builder,`我建好了「${b.name}」，从今天起那里就是我的家。`,'life',5);
      }else if(builder){
        this.#addMemory(builder,`我参与建造的「${b.name}」完工了。`,'life',3);
      }
      this.#recordEvent('build-done',`「${b.name}」建成了，${b.kind==='house'?'镇民又有了一个自己的家':'小镇多了一处新设施'}。`,{actorIds:builder?[builder.id]:[]});
      changed=true;
    }
    if(changed)ensureStaffing(this.world);
    return changed;
  }
  #resolveLifeEvent(res,plan){
    const target=this.#resident(plan.talkTo);
    if(!target||target.isChild||target.location!==res.location)return false;
    if(target.chatId||target.status==='chatting'||target.activity==='sleep')return false;
    const rel=res.relations?.[target.id]||{};const back=target.relations?.[res.id]||{};
    const famRes=this.#familyOf(res.id);
    const famTarget=this.#familyOf(target.id);
    let text='',eventType='';
    if(plan.lifeEvent==='confess'){
      if(famRes||famTarget)return false;
      // 只保留“对方不讨厌你”的最低情绪边界；没有硬性好感/信任门槛。
      if((back.affinity||0)<0)return false;
      res.relations[target.id]={...rel,label:'恋人'};
      target.relations[res.id]={...back,label:'恋人'};
      eventType='romance';
      text=`${res.name} 向${target.name}表白了，两个人成为了恋人。`;
      this.#addMemory(res,`我向${target.name}表白了，对方也喜欢我。`,'talk',7,[target.id]);
      this.#addMemory(target,`${res.name}向我表白了，我答应和对方在一起。`,'talk',7,[res.id]);
    }else if(plan.lifeEvent==='propose'){
      if(famRes||famTarget)return false;
      // 双方都确认是恋人即可求婚；没有额外数值门槛。
      if(rel.label!=='恋人'||back.label!=='恋人')return false;
      const fam={id:randomUUID(),partners:[res.id,target.id],marriedAt:this.world.clock,children:[]};
      this.world.families.push(fam);
      res.relations[target.id]={...rel,label:'配偶'};
      target.relations[res.id]={...back,label:'配偶'};
      eventType='marriage';
      text=`${res.name} 向${target.name}求婚，两个人在纯纯镇结婚了。`;
      this.#addMemory(res,`我和${target.name}结婚了。以后的日子要一起过。`,'talk',9,[target.id]);
      this.#addMemory(target,`${res.name}向我求婚，我们结婚了。`,'talk',9,[res.id]);
    }else if(plan.lifeEvent==='haveChild'){
      const fam=this.world.families.find(f=>(f.partners||[]).includes(res.id)&&(f.partners||[]).includes(target.id));
      if(!fam)return false;
      if(this.world.residents.length>=MAX_TOTAL_RESIDENTS)return false;
      if((rel.label||'')!=='配偶'||(back.label||'')!=='配偶')return false;
      const child=this.#makeChild(res,target,fam);
      eventType='birth';
      text=`${res.name}和${target.name}迎来了孩子「${child.name}」。纯纯镇多了一位小居民。`;
    }else return false;
    res.status='acting';res.activity=plan.lifeEvent==='haveChild'?'family':'romance';
    res.action=plan.lifeEvent==='confess'?`向${target.name}表白`:plan.lifeEvent==='propose'?`向${target.name}求婚`:`和${target.name}迎接孩子`;
    res.actionUntil=this.world.clock+30;res.nextThinkAt=res.actionUntil;res.plan=null;res.moving=null;res.actionPay=null;
    target.nextThinkAt=Math.max(target.nextThinkAt??0,this.world.clock+10);
    this.#recordEvent(eventType,text,{actorIds:plan.lifeEvent==='haveChild'?[res.id,target.id,...this.world.families.find(f=>(f.partners||[]).includes(res.id)&&(f.partners||[]).includes(target.id))?.children?.slice(-1).map(c=>c.id)||[]]:[res.id,target.id]});
    this.#touch();
    return true;
  }
  #makeChild(a,b,fam){
    const name=nextChildName(this.world.residents);
    const pick=(x,y)=>Math.random()<0.5?x:y;
    const appearance=normalizeAppearance({
      skin:pick(a.appearance?.skin,b.appearance?.skin),hair:pick(a.appearance?.hair,b.appearance?.hair),
      hairColor:pick(a.appearance?.hairColor,b.appearance?.hairColor),top:pick(a.appearance?.top,b.appearance?.top),
      topColor:pick(a.appearance?.topColor,b.appearance?.topColor),bottom:pick(a.appearance?.bottom,b.appearance?.bottom),
      bottomColor:pick(a.appearance?.bottomColor,b.appearance?.bottomColor),accessory:'none'
    });
    const child={
      id:randomUUID(),ownerId:a.ownerId||'town',name,identity:'孩子',job:'孩子',age:0,
      personality:'对世界充满好奇，正在学着表达自己',interests:[],speaking:'短句，喜欢问为什么',
      goal:'慢慢长大，认识这个小镇',secret:'',appearance,isChild:true,parents:[a.id,b.id],
      homeId:a.homeId||'home',homeName:a.homeName||'纯纯公寓',routine:[{start:0,end:1440,label:'睡觉、吃饭、玩耍',place:a.homeId||'home'}],
      location:a.homeId||'home',status:'idle',activity:null,action:'在摇篮里睡觉',actionUntil:null,
      mood:'安稳',thought:'',error:'',nextThinkAt:this.world.clock+1000000,
      needs:{energy:90,social:40,fun:50,hunger:70},relations:{},memories:[],diary:[],
      growth:[],selfChanges:[],moves:0,talks:0,createdAt:Date.now(),moving:null,plan:null,chatId:null,
      money:CURRENCY.startingChild,lastRentDay:Math.floor(this.world.clock/1440)+1,actionPay:null
    };
    this.world.residents.push(child);
    this.#relationsForNew(child);
    child.relations[a.id]={...child.relations[a.id],label:'家人'};
    child.relations[b.id]={...child.relations[b.id],label:'家人'};
    a.relations[child.id]={affinity:60,trust:70,label:'家人'};
    b.relations[child.id]={affinity:60,trust:70,label:'家人'};
    fam.children??=[];
    fam.children.push({id:child.id,name,parents:[a.id,b.id],bornAt:this.world.clock});
    this.#addMemory(a,`我们有了孩子「${name}」。`,'family',9,[b.id,child.id]);
    this.#addMemory(b,`我们有了孩子「${name}」。`,'family',9,[a.id,child.id]);
    return child;
  }
  #tryStartChat(initiator,targetId){
    const target=this.#resident(targetId);
    if(!target||target.id===initiator.id)return false;
    if(target.location!==initiator.location)return false;
    if(this.busy.has(target.id)||target.chatId)return false;
    if(target.status==='moving'||target.status==='thinking'||target.status==='chatting')return false;
    if(target.activity==='sleep')return false;
    // The initiator may be inside its own decision job (busy) when it chooses
    // talkTo, so only an existing chat blocks starting a new one.
    if(initiator.chatId)return false;
    this.#startChat(initiator,target);
    return true;
  }
  #startChat(a,b){
    const convo={
      id:randomUUID(),at:a.location,started:this.world.clock,ended:null,status:'live',
      members:[a.id,b.id],memberNames:[a.name,b.name],messages:[],summary:'',error:''
    };
    this.world.conversations.unshift(convo);
    if(this.world.conversations.length>MAX_CONVERSATIONS)this.world.conversations.length=MAX_CONVERSATIONS;
    for(const [res,other] of [[a,b],[b,a]]){
      this.busy.add(res.id);
      res.plan=null;res.moving=null;res.chatId=convo.id;res.status='chatting';
      res.activity='social';res.action='和'+other.name+'聊天';res.actionUntil=null;res.nextThinkAt=null;res.actionPay=null;
      res.location=convo.at;
    }
    a.talks=(a.talks||0)+1;b.talks=(b.talks||0)+1;
    this.#recordEvent('chat-start',`${a.name} 在${placeName(this.world,convo.at)}和 ${b.name} 聊了起来。`,{actorIds:[a.id,b.id],conversationId:convo.id});
    this.#runChat(convo,a.id,b.id);
  }
  #chatActive(convo){
    return this.world.conversations.some(c=>c.id===convo.id)&&convo.ended==null;
  }
  async #waitWhilePaused(convo){
    while(this.world.paused){
      if(!this.#chatActive(convo))return false;
      await sleep(400);
    }
    return this.#chatActive(convo);
  }
  async #runChat(convo,aId,bId){
    const a=this.#resident(aId),b=this.#resident(bId);
    const api=this.#apiForResident(a)||this.#apiForResident(b);
    let failure='';
    try{
      if(!api)throw new AiError('对话双方都没有可用的模型 API');
      for(let turn=0;turn<MAX_CHAT_MESSAGES;turn++){
        if(!await this.#waitWhilePaused(convo))break;
        const speakerId=turn%2===0?aId:bId;
        const speaker=this.#resident(speakerId);
        const other=this.#resident(speakerId===aId?bId:aId);
        if(!speaker||!other||!this.#chatActive(convo))break;
        const data=await this.limiter.run(()=>this.chat(api,{
          system:'',user:'',messages:conversationMessages(this.world,speaker,other,convo),temperature:0.85,maxTokens:240
        }));
        if(!this.#chatActive(convo))break;
        const say=cleanText(data?.say,220);
        if(!say)break;
        // Small local models sometimes loop and repeat the previous line.
        // End the chat rather than showing an identical exchange.
        if(convo.messages.some(m=>m.say===say))break;
        convo.messages.push({from:speaker.id,name:speaker.name,say,clock:this.world.clock});
        // 只有聊满 MIN_CHAT_MESSAGES 句后才接受模型的主动结束；否则忽略 end，继续往下聊。
        if(data?.end===true&&convo.messages.length>=MIN_CHAT_MESSAGES)break;
        if(convo.messages.length>=MAX_CHAT_MESSAGES)break;
      }
      convo.ended=this.world.clock;
      if(convo.messages.length===0){
        convo.status='failed';convo.summary='这次对话没有成功开始。';convo.error=failure||'模型没有给出可用的台词';
      }else{
        convo.status='done';
        let wrap=null;
        const nowA=this.#resident(aId),nowB=this.#resident(bId);
        if(nowA&&nowB){
          try{
            wrap=await this.limiter.run(()=>this.chat(api,{
              system:'',user:'',messages:wrapupMessages(this.world,nowA,nowB,convo),temperature:0.35,maxTokens:620
            }));
          }catch(error){
            convo.error=cleanError(error);
          }
        }
        this.#finishConversation(convo,nowA,nowB,wrap);
      }
    }catch(error){
      failure=cleanError(error);
      convo.ended=this.world.clock;convo.status=convo.messages.length?'done':'failed';
      convo.error=failure;
      if(!convo.summary)convo.summary=convo.messages.length?'对话中断了。':'这次对话没有成功开始。';
      if(this.world.conversations.some(c=>c.id===convo.id)){
        this.lastError={at:this.world.clock,message:failure,resident:convo.members.map(id=>this.#resident(id)?.name).filter(Boolean).join('、')};
        this.world.lastError={...this.lastError};
        this.#recordEvent('error',`对话没有顺利完成：${failure}`,{actorIds:convo.members,conversationId:convo.id});
      }
      this.#finishConversation(convo,this.#resident(aId),this.#resident(bId),null);
    }finally{
      for(const id of [aId,bId]){
        const res=this.#resident(id);
        if(res&&res.chatId===convo.id){
          res.chatId=null;
          if(res.status==='chatting'){res.status='idle';res.activity=null;res.action='刚聊完天';res.nextThinkAt=this.world.clock+8}
        }
        this.busy.delete(id);
      }
      this.#touch();
    }
  }
  #finishConversation(convo,a,b,wrap){
    // A world reset can retire this conversation while its model calls are in flight.
    if(!this.world.conversations.some(c=>c.id===convo.id))return;
    const summary=cleanText(wrap?.summary,90)||(convo.messages.length?`${a?.name||'有人'}和${b?.name||'有人'}聊了一会儿。`:'');
    convo.summary=summary;
    if(a&&b){
      this.#applyWrapup(a,b,wrap?.a,convo);
      this.#applyWrapup(b,a,wrap?.b,convo);
      this.#recordEvent('conversation',`${a.name}和${b.name}聊了一会儿：${summary}`,{actorIds:[a.id,b.id],conversationId:convo.id});
      this.lastChatSummary=summary;
      if(!convo.error){this.lastError=null;this.world.lastError=null}
    }else{
      this.#recordEvent('conversation',`一场对话结束了：${summary}`,{conversationId:convo.id});
    }
  }
  #applyWrapup(res,other,out,convo){
    if(!this.#alive(res)||!out||typeof out!=='object')return;
    if(out.memory){
      this.#addMemory(res,out.memory,'talk',6,[other.id]);
    }else if(convo.messages.length){
      this.#addMemory(res,`我和${other.name}聊了一会儿。`,'talk',4,[other.id]);
    }
    const old=res.relations?.[other.id]||{affinity:0,trust:10,label:'室友'};
    // 关系进展调快：每次聊完先有基础好感 +3 / 信任 +2，聊天模型的增量上限也放宽。
    let label=RELATION_LABELS.includes(out.label)?out.label:(old.label||'室友');
    const affinity=clamp((old.affinity||0)+3+clamp(Number(out.affinityDelta)||0,-15,20),-100,100);
    const trust=clamp((old.trust??10)+2+clamp(Number(out.trustDelta)||0,-10,15),0,100);
    // 好感到了就自动升级掉“刚认识/室友”这类低标签，避免关系永远停在原地。
    if(['刚认识','室友','邻居','普通朋友'].includes(label)&&affinity>=35)label='朋友';
    if(label==='朋友'&&affinity>=60)label='好朋友';
    const rel={affinity,trust,label};
    res.relations??={};
    res.relations[other.id]=rel;
    if(out.newInterest&&this.#interestAllowed(res,out.newInterest)&&this.#addInterest(res,out.newInterest)){
      this.#recordEvent('growth',`${res.name} 最近对「${cleanText(out.newInterest,12)}」产生了兴趣。`,{actorIds:[res.id]});
    }
    if(out.growth&&this.#addGrowth(res,out.growth)){
      this.#recordEvent('growth',`${res.name} 似乎有了一点变化：${cleanText(out.growth,60)}`,{actorIds:[res.id]});
    }
    // A conversation can genuinely reshape someone's goal, personality or way of
    // speaking. Keep it rare and incremental: one self-revision per 6 sim hours,
    // and never wipe out the old personality — append the new insight instead.
    // Personality is periodically compacted afterwards so it does not stack forever.
    const goalUpdate=cleanText(out.goalUpdate,90);
    const personalityUpdate=cleanText(out.personalityUpdate,90);
    const speakingUpdate=cleanText(out.speakingUpdate,60);
    if((goalUpdate||personalityUpdate||speakingUpdate)&&this.world.clock-(res.lastSelfChangeAt??-99999)>=360){
      const changes=[];
      if(goalUpdate&&goalUpdate!==res.goal&&this.#goalAllowed(res,goalUpdate)){
        changes.push({kind:'goal',from:res.goal||'',to:goalUpdate});
        res.goal=goalUpdate;
      }
      const pFields=personalityUpdate?careerFamilies(personalityUpdate):[];
      const coreFields=this.#coreOf(res).fields||[];
      const pAllowed=!pFields.length||pFields.every(f=>coreFields.includes(f));
      if(personalityUpdate&&pAllowed&&!String(res.personality||'').includes(personalityUpdate)){
        const next=cleanText(`${res.personality||''}；${personalityUpdate}`,240);
        if(next!==res.personality){changes.push({kind:'personality',from:res.personality||'',to:next});res.personality=next}
      }
      if(speakingUpdate&&speakingUpdate!==res.speaking){
        changes.push({kind:'speaking',from:res.speaking||'',to:speakingUpdate});
        res.speaking=speakingUpdate;
      }
      if(changes.length){
        res.selfChanges??=[];
        for(const change of changes){
          res.selfChanges.push({clock:this.world.clock,by:other.name,...change});
          if(res.selfChanges.length>20)res.selfChanges.splice(0,res.selfChanges.length-20);
        }
        res.lastSelfChangeAt=this.world.clock;
        const summary=changes.map(c=>c.kind==='goal'?`近期目标变成「${c.to}」`:c.kind==='personality'?`性格多了一点「${c.to.split('；').pop()}」`:`说话方式变成「${c.to}」`).join('，');
        this.#recordEvent('self',`${res.name} 和${other.name}聊过之后，${summary}。`,{actorIds:[res.id,other.id]});
        this.#addMemory(res,`和${other.name}聊过之后，我好像有一点变了：${summary}。`,'self',5,[other.id]);
      }
    }
  }
  #entityName(id){
    if(id==='town')return '纯纯镇';
    if(id==='bank')return CURRENCY.bankName;
    if(id==='market')return '外部市场';
    if(id==='player')return '用户';
    return this.#resident(id)?.name||'镇上';
  }
  #recordTx(type,fromId,toId,amount,note,place){
    const value=Math.round(Number(amount)||0);
    const tx={
      id:randomUUID(),type,from:fromId,to:toId,
      fromName:this.#entityName(fromId),toName:this.#entityName(toId),
      amount:value,note:cleanText(note,80),place:place||'',
      clock:Math.round(this.world.clock),at:Date.now()
    };
    this.world.transactions??=[];
    this.world.transactions.unshift(tx);
    if(this.world.transactions.length>600)this.world.transactions.length=600;
    return tx;
  }
  // 统一扣款：现金不足时先自动支取存款，仍不够才把差额记为银行欠款；余额永不为负。
  #charge(res,amount,type,note,place){
    amount=Math.round(Number(amount)||0);
    if(amount<=0)return {paid:0,shortfall:0};
    const cash=Math.max(0,Number(res.money)||0);
    const savings=Math.max(0,Number(res.savings)||0);
    const paid=Math.min(cash,amount);
    let shortfall=amount-paid;
    let fromSavings=0;
    if(shortfall>0&&savings>0){
      fromSavings=Math.min(shortfall,savings);
      shortfall-=fromSavings;
      res.savings=savings-fromSavings;
      this.#recordTx('withdraw','bank',res.id,fromSavings,note+'（自动从存款支取）',place);
    }
    res.money=cash-paid;
    if(shortfall>0){
      res.debt=(Number(res.debt)||0)+shortfall;
      this.#recordTx('debt','bank',res.id,shortfall,note+'（赊账）',place);
    }
    const totalPaid=paid+fromSavings;
    if(totalPaid>0)this.#recordTx(type,res.id,'town',totalPaid,note,place);
    return {paid:totalPaid,shortfall};
  }
  // 存钱：没有欠款、手里有余钱时，主动把一部分存进银行，给自己攒底气。
  #autoSave(res,{keep=100,ratio=0.35,min=20}={}){
    if(!this.realTime)return 0; // 自动存钱只在现实同步模式生效；旧加速实验模式保留原行为
    if(!res||res.isChild)return 0;
    if((Number(res.debt)||0)>0)return 0;
    const cash=Math.max(0,Number(res.money)||0);
    if(cash-keep<min)return 0;
    const amount=Math.min(cash-keep,Math.max(min,Math.round((cash-keep)*ratio)));
    if(amount<=0)return 0;
    res.money=cash-amount;
    res.savings=(Number(res.savings)||0)+amount;
    res.enthusiasm=clamp((Number(res.enthusiasm)||68)+1,0,100);
    this.#recordTx('deposit',res.id,'bank',amount,'主动存钱','bank');
    this.#addMemory(res,`我把 ${amount} 纯纯币存进了银行，现在存款有 ${Math.round(res.savings)} 纯纯币，心里踏实了一点。`,'life',2);
    if(amount>=80)this.#recordEvent('bank',`${res.name} 把 ${amount} 纯纯币存进了银行，存款来到 ${Math.round(res.savings)} 纯纯币。`,{actorIds:[res.id]});
    return amount;
  }
  // 一有现金就主动还债：债务压力会让居民优先还钱，再考虑消费。
  #autoRepayDebt(res,{keep=10,ratio=0.75}={}){
    if(!res||res.isChild)return 0;
    const debt=Math.max(0,Number(res.debt)||0);
    const cash=Math.max(0,Number(res.money)||0);
    if(debt<=0||cash<=keep+5)return 0;
    const pay=Math.min(debt,Math.round((cash-keep)*ratio));
    if(pay<=0)return 0;
    res.money=cash-pay;res.debt=debt-pay;
    res.enthusiasm=clamp((Number(res.enthusiasm)||68)+Math.min(4,1+Math.floor(pay/80)),0,100);
    this.#recordTx('repay',res.id,'bank',pay,'主动偿还银行欠款','bank');
    this.#addMemory(res,`我手头一有现金就还了银行 ${pay} 纯纯币，欠款还剩 ${Math.round(res.debt)}。`,'life',3);
    this.#recordEvent('bank',`${res.name} 主动还了银行 ${pay} 纯纯币，欠款还剩 ${Math.round(res.debt)}。`,{actorIds:[res.id]});
    return pay;
  }
  // 银行操作：存款/取款/借款/还款。
  #applyBank(res,bank){
    if(!bank)return;
    const amount=bank.amount;
    const cash=Math.max(0,Number(res.money)||0);
    const savings=Math.max(0,Number(res.savings)||0);
    const debt=Math.max(0,Number(res.debt)||0);
    if(bank.action==='deposit'){
      const take=Math.min(cash,amount);
      if(take<=0){this.#addMemory(res,'我想存钱，但身上没有现金。','life',2);return}
      res.money=cash-take;res.savings=savings+take;
      this.#recordTx('deposit',res.id,'bank',take,'存入银行','bank');
      this.#addMemory(res,`我往银行存了${take}纯纯币。`,'life',2);
    }else if(bank.action==='withdraw'){
      const take=Math.min(savings,amount);
      if(take<=0){this.#addMemory(res,'我想取钱，但账户里没有存款。','life',2);return}
      res.savings=savings-take;res.money=cash+take;
      this.#recordTx('withdraw','bank',res.id,take,'从银行取出','bank');
      this.#addMemory(res,`我从银行取出了${take}纯纯币。`,'life',2);
    }else if(bank.action==='loan'){
      const cap=Math.max(0,CURRENCY.loanLimit-debt);
      const take=Math.min(cap,amount);
      if(take<=0){this.#addMemory(res,'我想借款，但额度已经用完。','life',2);return}
      res.debt=debt+take;res.money=cash+take;
      this.#recordTx('loan','bank',res.id,take,'向银行借款','bank');
      this.#addMemory(res,`我向银行借了${take}纯纯币。`,'life',3);
    }else if(bank.action==='repay'){
      const pay=Math.min(cash,debt,amount);
      if(pay<=0){this.#addMemory(res,'我想还钱，但手头现金不够。','life',2);return}
      res.money=cash-pay;res.debt=debt-pay;
      res.enthusiasm=clamp((Number(res.enthusiasm)||68)+5,0,100);
      this.#recordTx('repay',res.id,'bank',pay,'偿还银行欠款','bank');
      this.#addMemory(res,`我还了银行${pay}纯纯币。`,'life',3);
    }
  }
  // 一次行动的即时经济结算：先银行，再吃饭/做饭、购买、赠予，以及工作工资的挂账。
  #settleStartCosts(res,plan){
    if(!plan)return;
    this.#applyBank(res,plan.bank);
    const place=res.location;
    const meal=mealCost(plan.activity,place);
    if(meal>0){
      this.#charge(res,meal,'meal',plan.activity==='cook'?'做饭食材':'吃饭',place);
    }
    if(plan.purchase){
      const amount=plan.purchase.amount;
      const targetCompany=plan.purchase.companyId?this.#companyById(plan.purchase.companyId):null;
      const companyOwner=targetCompany?this.#resident(targetCompany.ownerId):null;
      if(targetCompany&&companyOwner&&(Number(res.money)||0)>=amount){
        res.money=(Number(res.money)||0)-amount;
        companyOwner.money=(Number(companyOwner.money)||0)+amount;
        targetCompany.totalSales=(Number(targetCompany.totalSales)||0)+1;
        targetCompany.totalRevenue=(Number(targetCompany.totalRevenue)||0)+amount;
        targetCompany.reputation=clamp((Number(targetCompany.reputation)||0)+1,0,100);
        this.#refreshCompanyLevel(targetCompany);
        this.#recordTx('company-sale',res.id,companyOwner.id,amount,`购买「${targetCompany.name}」的${plan.purchase.item}`,place);
        this.#recordEvent('company',`${res.name} 向「${targetCompany.name}」买了${plan.purchase.item}（${amount} 纯纯币）。`,{actorIds:[res.id,companyOwner.id]});
        this.#addMemory(res,`我向${companyOwner.name}的公司「${targetCompany.name}」买了${plan.purchase.item}，花了${amount}纯纯币。`,'life',3,[companyOwner.id]);
        this.#addMemory(companyOwner,`${res.name}买了我们公司「${targetCompany.name}」的${plan.purchase.item}（${amount}纯纯币）。`,'work',3,[res.id]);
        this.#autoRepayDebt(companyOwner,{keep:10,ratio:0.9});
        this.#autoSave(companyOwner,{keep:100,ratio:0.3,min:20});
        // 交易也算一次来往，关系稍微拉近。
        for(const [x,y] of [[res,companyOwner],[companyOwner,res]]){
          const rel=x.relations?.[y.id];
          if(rel&&!['配偶','家人'].includes(rel.label))rel.affinity=clamp((rel.affinity||0)+1,-100,100);
        }
      }else if((Number(res.money)||0)>=amount){
        res.money=(Number(res.money)||0)-amount;
        this.#recordTx('purchase',res.id,'town',amount,`购买${plan.purchase.item}`,place);
        this.#recordEvent('spend',`${res.name} 在${placeName(this.world,place)}花 ${amount} 纯纯币买了「${plan.purchase.item}」。`,{actorIds:[res.id]});
        this.#addMemory(res,`我花了${amount}纯纯币买了${plan.purchase.item}。`,'life',2);
      }else{
        this.#addMemory(res,`我想买${plan.purchase.item}，但钱包里不够${amount}纯纯币，只好算了。`,'life',2);
      }
    }
    if(plan.gift){
      const targetId=plan.gift.to;
      const amount=plan.gift.amount;
      const targetResident=this.#resident(targetId);
      const targetName=targetResident?.name||'别人';
      if(targetResident&&(Number(res.money)||0)>=amount){
        res.money=(Number(res.money)||0)-amount;
        targetResident.money=(Number(targetResident.money)||0)+amount;
        this.#recordTx('gift',res.id,targetId,amount,`赠予${targetName}`,place);
        this.#recordEvent('gift',`${res.name} 送给 ${targetName} ${amount} 纯纯币。`,{actorIds:[res.id]});
        this.#addMemory(res,`我送给${targetName}${amount}纯纯币。`,'life',3,[targetId]);
        this.#addMemory(targetResident,`${res.name}送了我${amount}纯纯币。`,'life',3,[res.id]);
        const rel=targetResident.relations?.[res.id];
        if(rel&&rel.label!=='配偶'&&rel.label!=='家人'){
          rel.affinity=clamp((rel.affinity||0)+2,-100,100);
          rel.trust=clamp((rel.trust??10)+1,0,100);
        }
      }else{
        this.#addMemory(res,`我想送${targetName}${amount}纯纯币，但钱不够，只好作罢。`,'life',2);
      }
    }
    if(plan.activity==='work'){
      res.actionPay={minutes:plan.duration,at:this.world.clock};
    }else{
      res.actionPay=null;
    }
  }
  // 经营自己的公司：动作结束时按投入时间结算项目收入并提升口碑（不再有固定工资/上班）。
  #settleCompanyWork(res){
    const pay=res.actionPay;
    res.actionPay=null;
    if(!pay||!(pay.minutes>0))return;
    const company=this.#companyOf(res.id);
    if(!company)return;
    const amount=companyProjectRevenue(company,pay.minutes);
    company.totalRevenue=(Number(company.totalRevenue)||0)+amount;
    company.reputation=clamp((Number(company.reputation)||0)+Math.max(1,Math.round(pay.minutes/40)),0,100);
    this.#refreshCompanyLevel(company);
    res.money=(Number(res.money)||0)+amount;
    res.enthusiasm=clamp((Number(res.enthusiasm)||68)+3,0,100);
    this.#recordTx('company-project','market',res.id,amount,`${company.name}项目收入（${pay.minutes}分钟）`,company.locationId||res.location);
    this.#recordEvent('company',`${res.name} 经营「${company.name}」${pay.minutes}分钟，项目收入 ${amount} 纯纯币。`,{actorIds:[res.id]});
    this.#addMemory(res,`我经营自己的公司「${company.name}」${pay.minutes}分钟，项目收入${amount}纯纯币。`,'work',3);
    this.#autoRepayDebt(res,{keep:10,ratio:0.9});
    this.#autoSave(res,{keep:100,ratio:0.3,min:20});
  }
  // 每天 06:00：扣房租 + 银行利息；每天 20:00：公司结算每日市场营收。
  // 注意：利息必须和房租一样「每天只结算一次」，否则会在每个 tick 重复计息，债务爆炸。
  #dailyEconomy(){
    const day=Math.floor(this.world.clock/1440)+1;
    const minute=this.world.clock%1440;
    if(minute>=360){
      for(const res of this.world.residents||[]){
        if(res.isChild)continue;
        if(res.lastRentDay===day)continue;
        res.lastRentDay=day;
        this.#charge(res,CURRENCY.dailyRent,'rent','每日房租',res.homeId||'home');
        // 银行：存款生息、欠款计息（每天一次，四舍五入到整数；不足 1 币则忽略）。
        res.savings=Math.max(0,Number(res.savings)||0);
        res.debt=Math.max(0,Number(res.debt)||0);
        if(res.savings>0){
          const interest=Math.round(res.savings*CURRENCY.savingsRatePerDay);
          if(interest>0){res.savings+=interest;this.#recordTx('interest','bank',res.id,interest,'存款利息','bank');}
        }
        if(res.debt>0){
          const interest=Math.round(res.debt*CURRENCY.debtRatePerDay);
          if(interest>0){res.debt+=interest;this.#recordTx('interest',res.id,'bank',interest,'欠款利息','bank');}
        }
        // 有现金就主动多还一些（保留 10 币生活费），让欠款尽快清掉；没有欠款就把余钱存起来。
        if(res.debt>0)this.#autoRepayDebt(res,{keep:10,ratio:0.9});
        if((Number(res.debt)||0)>0){
          this.#recordEvent('bank',`银行催收：${res.name} 还欠 ${Math.round(res.debt)} 纯纯币，请尽快还清。`,{actorIds:[res.id]});
          this.#addMemory(res,`银行又发来还款提醒：我还欠 ${Math.round(res.debt)} 纯纯币，得赶紧还清。`,'life',2);
        }
        if((Number(res.debt)||0)<=0)this.#autoSave(res,{keep:100,ratio:0.4,min:20});
        // 热情：越有公司、越有欠款压力、越缺现金，越会主动找事做；每天缓慢回升。
        const hasCompany=!!this.#companyOf(res.id);
        res.enthusiasm=clamp((Number(res.enthusiasm)||68)+(hasCompany?1:0)+(res.debt>0?2:0)+((Number(res.money)||0)<20?2:0),0,100);
      }
    }
    if(minute>=20*60){
      for(const company of this.world.companies||[]){
        if(company.status!=='active')continue;
        if(company.lastSettleDay===day)continue;
        company.lastSettleDay=day;
        const owner=this.#resident(company.ownerId);
        if(!owner){company.status='closed';continue;}
        const revenue=companyDailyRevenue(company,this.world.clock);
        company.totalRevenue=(Number(company.totalRevenue)||0)+revenue;
        company.reputation=clamp((Number(company.reputation)||0)+1,0,100);
        this.#refreshCompanyLevel(company);
        const promoOn=Number(company.promoUntil)>Number(this.world.clock);
        const custGrowth=1+(company.reputation>=40?1:0)+(promoOn?2:0)+(company.level>=3?1:0)-((Number(company.price)||0)>=80?1:0);
        company.customers=clamp((Number(company.customers)||0)+custGrowth,1,400);
        const ownerShare=this.#distributeDailyRevenue(company,revenue);
        owner.enthusiasm=clamp((Number(owner.enthusiasm)||68)+1,0,100);
        const dividend=revenue-ownerShare;
        const rent=CURRENCY.companyRentPerDay+(company.branches?.length||0)*CURRENCY.branchRentPerDay;
        if(rent>0)this.#charge(owner,rent,'company-rent',`「${company.name}」的店铺租金`,company.locationId||owner.location);
        this.#recordEvent('company',`「${company.name}」今天有 ${Math.round(Number(company.customers)||0)} 位客户，市场营收 ${revenue} 纯纯币${dividend>0?`（其中 ${dividend} 纯纯币分给股东）`:''}（老板 ${owner.name}）。`,{actorIds:[owner.id]});
        this.#addMemory(owner,`我的公司「${company.name}」今天进账 ${ownerShare} 纯纯币${dividend>0?`（公司总营收 ${revenue}，${dividend} 分给股东）`:''}。`,'work',3);
      }
    }
  }
  // 用户点击室内物件：不只是本地开关，而是会真的影响屋里居民（需求、关系、记忆、动态）。
  userInteractObject(user,input={}){
    if(!user)throw new Error('请先登录');
    const locationId=cleanText(String(input.locationId||''),40);
    const floor=Math.max(0,Math.round(Number(input.floor)||0));
    const objectId=cleanText(String(input.objectId||''),140);
    const plan=interiorFor(this.world,locationId,cleanText(String(input.companyId||''),80));
    if(!plan)throw new Error('这里没有可进入的室内平面图');
    const objects=interiorFloorObjects(plan,floor)||[];
    const obj=objects.find(o=>o.id===objectId);
    if(!obj)throw new Error('没有找到这个物件');
    this.userInteractAt??=new Map();
    const cooldownKey=`${user.id}:${locationId}:${floor}:${objectId}`;
    const now=Date.now();
    if(now-(this.userInteractAt.get(cooldownKey)||0)<6000)return {ok:true,changed:false,message:'刚刚已经互动过了，过一会儿再来看看。'};
    this.userInteractAt.set(cooldownKey,now);
    const name=obj.name||'物件',fx=obj.fx||'ambient';
    let verb='把玩了一下',boost={fun:2};
    if(/咖啡机|咖啡壶|茶水台|茶壶|饮水机|咖啡/.test(name)){verb='给大家冲了一杯热饮';boost={energy:6,social:4};}
    else if(/留言簿|访客登记本|登记本|留言本|留言/.test(name)){verb='在留言簿上写了一句“今天也要好好生活”';boost={social:3};}
    else if(/灶台|烤箱|锅|炉|蒸笼/.test(name)||fx==='fire'||fx==='steam'){verb='煮了一壶热茶，屋里暖了起来';boost={energy:4,social:2};}
    else if(/书架|书|报刊|典藏|古籍/.test(name)){verb='抽出一本书翻了几页';boost={fun:4};}
    else if(/电视|音响|音箱|投影|屏幕|麦克风|录音麦|唱片/.test(name)||['tv','screen','music'].includes(fx)){verb='放起了音乐/电视，屋里热闹了一点';boost={fun:5,social:2};}
    else if(/绿植|花|植物|盆栽/.test(name)||fx==='plant'){verb='给绿植浇了水';boost={fun:2};}
    else if(/床|沙发|椅|凳|卡座/.test(name)||['bed','seat'].includes(fx)){verb='把座位和靠垫整理得舒舒服服';boost={energy:3,social:1};}
    else if(/电脑|工作台|办公桌|展示|画架|钢琴|琴|跑步机|哑铃|球|笔/.test(name)){verb='把桌面和物件摆得整整齐齐';boost={fun:3};}
    else if(fx==='light'){verb='顺手打开了灯';boost={fun:1};}
    else if(fx==='water'){verb='放了一点清水';boost={fun:2};}
    const floorIdx=Math.max(0,Math.min(plan.floors.length-1,floor));
    const inBuilding=(this.world.residents||[]).filter(r=>r.location===locationId&&!r.moving);
    let targets=inBuilding.filter(r=>residentFloorIndex(r,plan)===floorIdx);
    if(!targets.length)targets=inBuilding;
    for(const r of targets){
      r.needs??={energy:70,social:50,fun:50,hunger:70};
      for(const [k,v] of Object.entries(boost))r.needs[k]=clamp((Number(r.needs[k])||0)+v,0,100);
      r.enthusiasm=clamp((Number(r.enthusiasm)||68)+1,0,100);
      r.relations??={};
      r.relations.player??={label:'刚认识',affinity:0,trust:10};
      r.relations.player.affinity=clamp((Number(r.relations.player.affinity)||0)+2,-100,100);
      r.relations.player.trust=clamp((Number(r.relations.player.trust)||10)+1,0,100);
      if((r.relations.player.affinity||0)>=25&&['刚认识','邻居','室友'].includes(r.relations.player.label))r.relations.player.label='朋友';
      this.#addMemory(r,`用户${user.displayName||'用户'}来到${plan.name}，${verb}（${name}）。我正好在屋里，觉得被惦记着。`,'talk',3,['player']);
    }
    this.#recordEvent('player',`用户 ${user.displayName||'用户'} 来到${plan.name}，${verb}（${name}）${targets.length?`，${targets.map(r=>r.name).join('、')}在屋里感受到了`:'，不过屋里暂时没人'}。`,{actorIds:targets.map(r=>r.id)});
    this.#touch();
    return {ok:true,changed:true,verb,object:name,residents:targets.map(r=>r.name),message:`${verb}（${name}）${targets.length?`· ${targets.map(r=>r.name).join('、')}感受到了`:'· 屋里暂时没人，但物件留下的变化还在'}`};
  }
  // 用户只能通过对话给居民建议/提问；居民自己决定怎么回应、是否采纳。
  async userTalk(residentId,text){
    const res=this.#resident(residentId);
    if(!res)throw new Error('这位居民不在镇上');
    if(res.aiManaged)throw Object.assign(new Error('星港镇居民由 AI 完全自主驱动，玩家无权与他们对话或干涉'),{status:403});
    if(res.isChild)throw new Error('孩子还太小，还不会聊天');
    const message=cleanText(String(text||''),240);
    if(message.length<1)throw new Error('先写一句想说的话');
    if(this.busy.has(res.id)||res.chatId||res.status==='thinking'||res.status==='chatting'){
      throw new Error(`${res.name}现在正在思考或和别人说话，等对方闲下来再聊`);
    }
    const api=this.#apiForResident(res);
    if(!api)throw new AiError('这位居民没有可用的模型 API');
    const user={id:'player',name:'用户',identity:'镇上的用户'};
    res.relations.player??={label:'刚认识',affinity:0,trust:10};
    if(!this.world.playerChats[res.id]){
      this.world.playerChats[res.id]={started:this.world.clock,at:res.location,messages:[]};
    }
    const chat=this.world.playerChats[res.id];
    chat.at=res.location;
    chat.messages.push({from:'player',name:'用户',say:message,clock:this.world.clock});
    const convo={at:res.location,messages:chat.messages};
    let data=await this.limiter.run(()=>this.chat(api,{
      system:'',user:'',messages:userConversationMessages(this.world,res,user,convo),temperature:0.75,maxTokens:180
    }));
    if(!this.#alive(res))throw new Error('这位居民已经离开');
    let reply=cleanText(data?.say,240);
    // 兜底：如果居民明显答非所问，用更严格的提示词再问一次。
    if(reply&&this.#offTopicReply(message,reply)){
      const strict=userConversationMessages(this.world,res,user,convo);
      strict[0].content='你刚才答非所问了。'+strict[0].content+' 用户问的是：「'+message+'」。请直接回答这句话，禁止说无关的旧邀约或别的话题。';
      data=await this.limiter.run(()=>this.chat(api,{system:'',user:'',messages:strict,temperature:0.3,maxTokens:160}));
      if(this.#alive(res)&&cleanText(data?.say,240))reply=cleanText(data.say,240);
    }
    if(!reply)throw new AiError('模型没有给出可用的回应');
    chat.messages.push({from:res.id,name:res.name,say:reply,clock:this.world.clock});
    if(chat.messages.length>60)chat.messages.splice(0,chat.messages.length-60);
    chat.updatedAt=Date.now();
    res.playerTalks=(res.playerTalks||0)+1;
    // 只记录为“建议”，不改变居民的行动、钱包或目标；居民下一次思考会自己决定是否采纳。
    res.userSuggestion={text:message,from:'用户',clock:this.world.clock};
    this.#addMemory(res,`用户对我说：「${message}」`,'talk',3,['player']);
    if(res.status==='idle')res.nextThinkAt=Math.max(res.nextThinkAt??0,this.world.clock+8);
    if(chat.messages.length<=2)this.#recordEvent('player',`用户和 ${res.name} 聊了起来。`,{actorIds:[res.id]});
    this.#touch();
    return {ok:true,reply,messages:chat.messages.slice(-24),at:res.location};
  }
  // 判断居民回复是否明显没接住用户的话（用户问工作，居民却在约拍夜景）。
  #offTopicReply(question,reply){
    const strip=s=>String(s||'').replace(/[\s，。！？、,.!?~～…""''“”‘’：:；;（）()\[\]]/g,'');
    const q=strip(question);
    if(q.length<=3)return false; // 短句（你好/在吗/hello）不判定
    const stop=new Set(['你','您','我','他','她','它','这','那','吗','嘛','呢','吧','啊','呀','哦','么','在','有','是','和','跟','与','要','想','不','去','会','来','看','说','问','什','么','怎','可','以','能','没','好','不','太','很','就','都','还','也','的','了','个','一','些','点','先','请','让','帮','把','给','再','又','然','后','着','过','被','从','向','对','为','到','住','里','上','下','中']);
    const content=[...q].filter(c=>!stop.has(c));
    if(!content.length)return false;
    const r=strip(reply);
    return !content.some(c=>r.includes(c));
  }
  #maybeReflect(){
    const day=Math.floor(this.world.clock/1440)+1;
    const minute=this.world.clock%1440;
    if(minute<22.5*60)return;
    for(const res of [...this.world.residents]){
      if(res.isChild)continue;
      if(res.lastDiaryDay===day)continue;
      if(this.busy.has(res.id)||res.chatId||res.moving||res.status==='thinking'||res.status==='chatting'||res.status==='moving')continue;
      if(res.activity==='sleep')continue;
      this.#reflect(res,day);
    }
  }
  async #reflect(res,day){
    if(this.busy.has(res.id)||!this.#alive(res))return;
    this.busy.add(res.id);
    try{
      const api=this.#apiForResident(res);
      if(!api)throw new AiError('该居民没有可用的模型 API');
      const after=res.lastReflectionAt||0;
      let memories=res.memories.filter(m=>m.clock>=after).slice(-18);
      if(memories.length<3)memories=res.memories.slice(-12);
      const data=await this.limiter.run(()=>this.chat(api,{
        system:'',user:'',messages:reflectionMessages(this.world,res,memories),temperature:0.85,maxTokens:360
      }));
      if(!this.#alive(res))return;
      const diary=cleanText(data?.diary,360);
      if(diary){
        res.diary??=[];
        res.diary.push({id:this.world.diarySeq++,day,clock:this.world.clock,text:diary});
        if(res.diary.length>MAX_DIARY)res.diary.splice(0,res.diary.length-MAX_DIARY);
        this.#addMemory(res,diary,'diary',8);
        this.#recordEvent('diary',`${res.name} 写下了今天的日记。`,{actorIds:[res.id]});
      }
      if(data?.newInterest&&this.#interestAllowed(res,data.newInterest)&&this.#addInterest(res,data.newInterest))this.#recordEvent('growth',`${res.name} 最近对「${cleanText(data.newInterest,12)}」产生了兴趣。`,{actorIds:[res.id]});
      if(data?.growth&&this.#addGrowth(res,data.growth))this.#recordEvent('growth',`${res.name} 似乎有了一点变化：${cleanText(data.growth,60)}`,{actorIds:[res.id]});
      res.lastDiaryDay=day;
      res.lastReflectionAt=this.world.clock;
    }catch(error){
      if(this.#alive(res))res.lastDiaryDay=day; // do not repeatedly pay for a failed diary tonight
      if(this.#alive(res)&&!this.world.lastError){
        this.lastError={at:this.world.clock,message:'日记生成失败：'+cleanError(error),resident:res.name};
        this.world.lastError={...this.lastError};
      }
    }finally{
      this.busy.delete(res.id);
      this.#touch();
    }
  }
  // 性格精简：性格会随对话不断追加，过一段时间/过长时压缩成一段稳定描述。
  #personalityDue(res){
    const len=String(res.personality||'').length;
    if(len<40)return false;
    const last=Number(res.lastPersonalityCompactAt)||0;
    const since=this.world.clock-last;
    if(len>=120)return since>=360; // 太长了：至少间隔 6 个模拟小时
    return this.world.clock%1440>=22*60&&since>=3*1440; // 正常长度：每 3 天晚上整理一次
  }
  #maybeCompactPersonality(){
    for(const res of [...this.world.residents]){
      if(res.isChild)continue;
      if(this.busy.has(res.id)||res.chatId||res.moving||res.status==='thinking'||res.status==='chatting'||res.status==='moving')continue;
      if(res.activity==='sleep')continue;
      if(!this.#personalityDue(res))continue;
      this.#compactPersonality(res);
      break; // 一次只整理一位，避免多人同时被压缩任务占住
    }
  }
  async #compactPersonality(res){
    if(this.busy.has(res.id)||!this.#alive(res))return;
    const old=String(res.personality||'');
    if(!old)return;
    this.busy.add(res.id);
    let next='';
    try{
      const api=this.#apiForResident(res);
      if(api){
        const data=await this.limiter.run(()=>this.chat(api,{
          system:'',user:'',messages:personalityCompactMessages(res),temperature:0.35,maxTokens:180
        }));
        next=cleanText(data?.personality,120);
      }
      if(!next||next.length<12)next=compactPersonalityText(old,120);
    }catch(error){
      next=compactPersonalityText(old,120);
    }finally{
      if(this.#alive(res)){
        res.lastPersonalityCompactAt=this.world.clock;
        if(next&&next!==old){
          res.personality=next;
          res.selfChanges??=[];
          res.selfChanges.push({clock:this.world.clock,by:'自我整理',kind:'personality',from:old,to:next});
          if(res.selfChanges.length>20)res.selfChanges.splice(0,res.selfChanges.length-20);
          this.#recordEvent('self',`${res.name} 把最近的变化整理成了更稳定的性格。`,{actorIds:[res.id]});
        }
      }
      this.busy.delete(res.id);
      this.#touch();
    }
  }
}

export {SIM_MINUTES_PER_SECOND,MAX_TOTAL_RESIDENTS};
