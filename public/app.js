import {LOCATIONS,MAP,PLOTS,PLACE_LABEL,BASE_BUILDING_HITBOXES} from '/shared/layout.mjs';
import {APPEARANCE_OPTIONS,normalizeAppearance} from '/shared/appearance.mjs';
import {avatarSvg} from '/avatar.js';
import {buildingSvg} from '/buildings.js';
import {isIndoorLocation,interiorFor,residentFloorIndex} from '/shared/interiors.mjs';
import {interiorFloorSvg,interiorFloorSpots,interiorFloorObjects,FLOOR_WIDTH,FLOOR_HEIGHT} from '/interior.js';
import {uiIconSvg,uiIconName,hydrateUiIcons} from '/ui-icons.js';
import {AI_TOWN} from '/shared/towns.mjs';
import {initNewYear} from '/newyear.js';
import {initHolidays} from '/holiday.js';
import {realClockMinutes} from '/shared/clock.mjs';

const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const pad=n=>String(n).padStart(2,'0');
const ACT_LABEL={sleep:'睡觉',eat:'吃东西',social:'聊天',read:'阅读',exercise:'运动',relax:'放松',work:'忙自己的事',cook:'做饭',shop:'逛创业空间',wander:'闲逛',create:'创作',music:'玩音乐',shower:'洗漱',romance:'恋爱',family:'家庭',build:'建设'};
let state=null,stateAt=0,publicInfo=null,serverDown=false;
let authMode='login',activeTab='feed',selectedId='',locationFilter='',residentSearch='';
let economySig='';
let econFoldInit=false;
let activeMapTown='chun',activeAiTownId=AI_TOWN.id;
let networkZoom=1,networkControlsBound=false,networkTown='all';
let editorId='',editorAppearance=normalizeAppearance({});
let feedFilter='all',talkFilter='all',networkFocusId='';
let aiDraftBusy=false,aiDraftSeq=0,editorDraft=null;
let assistantBusy=false,assistantSeq=0,assistantHistory=[];
let pollTimer=null,lastRdSig='',paintStarted=false;
let actorEls=new Map(),placeBuilt=false,buildingSig='',baseHitsBuilt=false,mapSlots=new Map();
let mapZoom=1,mapPanX=0,mapPanY=0,mapDragging=null,mapMoved=false,suppressMapClick=false,mapZoomAt=0;
let chatResidentId='',chatSending=false,chatDraft='',chatSig='';
let interiorView={id:'',floor:0,companyId:''},interiorSig='';
let interiorObjectState=new Map(),interiorUseNote='';

const request=async(path,method='GET',body)=>{
  const options={method,credentials:'same-origin',headers:{}};
  if(body!==undefined){options.headers['Content-Type']='application/json';options.body=JSON.stringify(body)}
  let response;
  try{
    response=await fetch(path,options);
  }catch(error){
    const failure=new Error('无法连接到纯纯镇服务（Failed to fetch）。请确认运行服务的终端窗口还开着，然后刷新页面重试。');
    failure.network=true;
    failure.cause=error;
    throw failure;
  }
  let data={};
  try{data=await response.json()}catch{}
  if(!response.ok){
    const error=new Error(data.error||('请求失败（'+response.status+'）'));
    error.status=response.status;
    throw error;
  }
  return data;
};
let toastTimer;
function toast(message,type=''){
  const el=$('toast');
  el.textContent=message;
  el.className='toast '+type;
  el.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.hidden=true},3600);
}
const timeParts=clock=>{
  const c=Math.max(0,Number(clock)||0);
  return {day:Math.floor(c/1440)+1,hour:Math.floor((c%1440)/60),minute:Math.floor(c%60)};
};
const clockTime=clock=>{const t=timeParts(clock);return pad(t.hour)+':'+pad(t.minute)};
const clockDay=clock=>'D'+timeParts(clock).day;
const liveClock=()=>{
  if(!state)return 480;
  const w=state.world;
  if(w.realtime&&w.speed===1)return realClockMinutes();
  if(w.paused)return w.clock;
  if(w.realtime)return w.clock+Math.max(0,performance.now()-stateAt)/1000*(w.speed/60);
  return w.clock+Math.max(0,performance.now()-stateAt)/1000*2*w.speed;
};
const loc=id=>state?.world?.locations?.find(l=>l.id===id)||LOCATIONS.find(l=>l.id===id);
const resident=id=>state?.residents.find(r=>r.id===id);
const creationLimit=()=>{
  const me=state?.me||{};
  const limit=Math.max(1,Number(me.residentLimit)||1);
  const owned=Math.max(0,Number(me.ownedCount)||0);
  return {limit,owned,reached:owned>=limit};
};
const avatar=r=>avatarSvg(r.appearance,{label:r.name});
function actionEmoji(r){
  const act=String(r.activity||'').toLowerCase(),txt=String((r.action||'')+' '+(r.status||'')).toLowerCase();
  if(r.status==='error')return '❗';
  if(r.status==='thinking')return '💭';
  if(r.status==='chatting')return '💬';
  if(r.status==='moving'||act==='travel')return '🚶';
  if(act==='sleep'||/睡觉|午睡|打盹/.test(txt))return '💤';
  if(act==='eat'||/吃饭|喝咖啡|吃点心|用餐/.test(txt))return '🍜';
  if(act==='cook'||/做饭|烘焙|煮/.test(txt))return '🍳';
  if(act==='read'||/看书|阅读|写日记/.test(txt))return '📖';
  if(act==='exercise'||act==='gym'||/运动|跑步|瑜伽|健身/.test(txt))return '💪';
  if(act==='music'||/弹琴|唱歌|音乐|乐器/.test(txt))return '🎵';
  if(act==='work'||/经营公司|开发|接单|工作|写代码|创作|画/.test(txt))return '💻';
  if(act==='build'||/盖房|施工|装修|建造/.test(txt))return '🔨';
  if(act==='romance'||/约会|表白|恋爱/.test(txt))return '💗';
  if(act==='family'||/带孩子|家人|家庭/.test(txt))return '🏡';
  if(act==='shop'||/购物|逛街|买东西/.test(txt))return '🛍️';
  if(act==='shower'||/洗澡|洗漱/.test(txt))return '🚿';
  if(act==='social'||/聊天|聊天|散步|闲逛/.test(txt))return '💬';
  if(act==='relax'||/休息|发呆|放松/.test(txt))return '🌿';
  if(act==='create'||/创作|画画|摄影/.test(txt))return '✨';
  return '';
}
const statusOf=r=>{
  if(r.status==='thinking')return {label:'思考中',cls:'thinking'};
  if(r.status==='moving')return {label:'在路上',cls:'moving'};
  if(r.status==='chatting')return {label:'聊天中',cls:'chatting'};
  if(r.status==='error')return {label:'卡住了',cls:'error'};
  if(r.status==='acting'){
    if(r.activity==='sleep')return {label:'睡觉中',cls:'sleeping'};
    return {label:ACT_LABEL[r.activity]||'行动中',cls:'acting'};
  }
  return {label:'发呆',cls:'calm'};
};
const statusPill=r=>{const s=statusOf(r);return `<span class="statusPill ${s.cls}">${esc(s.label)}</span>`};
const eventIconName=type=>({movein:'door',move:'walk',action:'sparkle',chat_start:'chat','chat-start':'chat',conversation:'coffee',growth:'sprout',diary:'diary',error:'warning',system:'wheat',leave:'wave',rename:'pencil',self:'leaf',romance:'heart',marriage:'ring',birth:'baby',build:'construction','build-done':'house',player:'person',newcomer:'people',earn:'coin',spend:'coin',gift:'coin',job:'briefcase',company:'briefcase'}[type]||'dot');
const eventTypeLabel=type=>({movein:'搬入',move:'出门',action:'日常',chat_start:'相遇','chat-start':'相遇',conversation:'对话',growth:'变化',diary:'日记',error:'卡住',system:'小镇',travel:'跨镇',leave:'离开',rename:'改名',self:'自我变化',romance:'恋爱',marriage:'结婚',birth:'新生命',build:'建设','build-done':'完工',player:'用户',newcomer:'用户互动',earn:'收入',spend:'消费',gift:'赠予',job:'方向',company:'公司'}[type]||'动态');
const REL_LABELS=['刚认识','室友','邻居','普通朋友','朋友','好朋友','心动','恋人','配偶','家人','尴尬','疏远'];
const needText=value=>value>=75?'很好':value>=50?'不错':value>=30?'有点低':'很低';
function needBars(r){
  const n=r.needs||{};
  const rows=[['energy','精力',n.energy],['social','社交',n.social],['fun','愉悦',n.fun],['hunger','饱腹',n.hunger]];
  return rows.map(([key,label,value])=>`<div class="needCard"><div class="needHead"><span>${label}</span><b>${Math.round(value??0)}</b></div><div class="needTrack"><div class="needFill ${key}" style="width:${Math.max(0,Math.min(100,Math.round(value??0)))}%"></div></div></div>`).join('');
}

/* ---------------- economy helpers ---------------- */
const economy=()=>state?.world?.economy||null;
const amountNumber=value=>{
  if(value===null||value===undefined||value==='')return null;
  const n=Number(value);
  return Number.isFinite(n)?n:null;
};
const fmtAmount=value=>{
  const n=amountNumber(value);
  return n===null?'暂无':n.toLocaleString('en-US',{maximumFractionDigits:1});
};
const coinIcon=(size=14)=>uiIconSvg('coin',{size});
const jobText=r=>r?.job||r?.identity||'暂无';
const staffingList=()=>state?.world?.staffing||[];
const facilityEffectsText=effects=>{
  const labels={energy:'精力',social:'社交',fun:'愉悦',hunger:'饱腹'};
  return Object.entries(effects||{}).map(([k,v])=>`${labels[k]||k}${Number(v)>0?'+':''}${v}`).join(' · ');
};
const residentStaffRoles=r=>{
  const roles=[];
  for(const s of staffingList()){
    if(s.managerId===r.id)roles.push({role:'manager',label:'负责人',locationName:s.locationName,title:s.managerTitle||'负责人'});
    if((s.employeeIds||[]).includes(r.id))roles.push({role:'employee',label:'成员',locationName:s.locationName,title:s.employeeTitle||'成员'});
  }
  return roles;
};
const staffBadge=r=>{
  const roles=residentStaffRoles(r);
  const manager=roles.some(x=>x.role==='manager'),employee=roles.some(x=>x.role==='employee');
  const label=manager&&employee?'负责人/成员':manager?'负责人':employee?'成员':'居民';
  const cls=manager?'manager':employee?'employee':'resident';
  const title=roles.length?roles.map(x=>`${x.label} · ${x.locationName}（${x.title}）`).join('；'):'暂无空间角色';
  return `<span class="roleTag ${cls}" title="${esc(title)}">${label}</span>`;
};
const facilityLabel=f=>{
  if(!f)return '';
  return [f.name,f.room,f.label,facilityEffectsText(f.effects)].filter(Boolean).join(' · ');
};
const walletValues=r=>{
  const cashRaw=amountNumber(r?.money),savingsRaw=amountNumber(r?.savings),debtRaw=amountNumber(r?.debt);
  return {
    cash:cashRaw===null?null:Math.max(0,cashRaw),
    savings:savingsRaw===null?0:Math.max(0,savingsRaw),
    debt:debtRaw===null?0:Math.max(0,debtRaw),
  };
};
const netWorthOf=r=>{const w=walletValues(r);return (w.cash??0)+w.savings-w.debt;};
const bankName=()=>economy()?.currency?.bankName||'纯纯银行';
const ratePercent=rate=>{const n=amountNumber(rate);return n===null?'暂无':`${Number((n*100).toFixed(3))}%`;};
const nonNegativeOrUndefined=value=>{const n=amountNumber(value);return n===null?undefined:Math.max(0,n);};
const walletChips=r=>{
  const w=walletValues(r);
  return `<span class="resWallet" title="现金">现金 ${coinIcon(11)} ${fmtAmount(w.cash)}</span>${w.savings>0?`<span class="walletMini savings" title="银行存款">存 ${fmtAmount(w.savings)}</span>`:''}${w.debt>0?`<span class="walletMini debt" title="欠款">欠 ${fmtAmount(w.debt)}</span>`:''}`;
};
const residentsByMoney=()=>[...(state?.residents||[])].sort((a,b)=>netWorthOf(b)-netWorthOf(a)||(walletValues(b).cash??0)-(walletValues(a).cash??0));
const TX_LABELS={wage:'旧工资',purchase:'消费',meal:'餐费',rent:'房租',gift:'赠予','player-buy':'用户购买','player-gift':'用户赠予',grant:'初始资金',deposit:'存款',withdraw:'取款',loan:'借款',repay:'还款',interest:'利息',debt:'赊账','company-revenue':'公司营收','company-project':'项目收入','company-sale':'居民购买','company-invest':'公司投入','company-setup':'创业投入','company-equity':'股权购买','company-promo':'公司推广'};
const TX_INCOME_TYPES=new Set(['wage','grant','company-revenue','company-project','company-sale']);
const TX_EXPENSE_TYPES=new Set(['purchase','meal','rent','player-buy','player-gift','company-invest','company-setup','company-promo']);
const txLabel=type=>TX_LABELS[type]||'其他';
const txParty=(id,name)=>{
  // Old ledgers may still say player-buy/player-gift with id "player"; the
  // human behind that key is now simply the logged-in user.
  if(id==='player'||id==='me')return '用户';
  if(name)return String(name);
  if(id==='bank')return bankName();
  if(id==='market')return '外部市场';
  if(id===null||id===undefined||id==='')return '暂无';
  const r=(state?.residents||[]).find(x=>x.id===id);
  return r?.name||String(id);
};
const txTime=tx=>{
  const stamp=amountNumber(tx?.clock)??amountNumber(tx?.at);
  if(stamp===null)return '时间暂无';
  const t=timeParts(stamp);
  return `第 ${t.day} 天 ${pad(t.hour)}:${pad(t.minute)}`;
};
const txPlace=tx=>{
  if(tx?.place==='bank'||tx?.placeName==='bank')return bankName();
  if(tx?.placeName)return String(tx.placeName);
  if(tx?.place){
    const l=(state?.world?.locations||[]).find(x=>x.id===tx.place)||loc(tx.place);
    return l?.name||String(tx.place);
  }
  return '';
};
const txAmountInfo=tx=>{
  const n=amountNumber(tx?.amount);
  if(n===null)return null;
  const type=tx?.type;
  if(TX_INCOME_TYPES.has(type))return {sign:'+',value:Math.abs(n),cls:'income'};
  if(TX_EXPENSE_TYPES.has(type))return {sign:'-',value:Math.abs(n),cls:'expense'};
  if(type==='interest')return tx?.from==='bank'?{sign:'+',value:Math.abs(n),cls:'income'}:{sign:'-',value:Math.abs(n),cls:'expense'};
  if(type==='debt')return {sign:'-',value:Math.abs(n),cls:'expense'};
  return {sign:'',value:Math.abs(n),cls:'neutral'};
};
const sortedTransactions=()=>{
  const list=Array.isArray(economy()?.transactions)?economy().transactions:[];
  return list.map((tx,index)=>({tx,index})).sort((a,b)=>{
    const ta=amountNumber(a.tx?.clock)??amountNumber(a.tx?.at)??-Infinity;
    const tb=amountNumber(b.tx?.clock)??amountNumber(b.tx?.at)??-Infinity;
    return tb-ta||a.index-b.index;
  }).map(entry=>entry.tx);
};
const residentTransactions=(id,limit=5)=>sortedTransactions().filter(tx=>tx?.from===id||tx?.to===id).slice(0,limit);
function txRowHtml(tx,{compact=false}={}){
  const type=String(tx?.type||'');
  const info=txAmountInfo(tx);
  const cls=info?.cls||'neutral';
  const place=txPlace(tx);
  const note=tx?.note?String(tx.note):'暂无';
  const from=txParty(tx?.from,tx?.fromName);
  const to=txParty(tx?.to,tx?.toName);
  const amountHtml=info
    ?`${info.sign?`<span class="txSign">${info.sign}</span>`:''}${coinIcon(11)}${fmtAmount(info.value)}`
    :`${coinIcon(11)}暂无`;
  return `<article class="txRow ${cls}${compact?' compact':''}" data-tx-type="${esc(type)}">
    <div class="txHead"><span class="txType">${esc(txLabel(type))}</span><time class="txTime">${esc(txTime(tx))}</time></div>
    <div class="txMain"><span class="txParties">${esc(from)}<span class="txArrow">→</span>${esc(to)}</span><span class="txAmount">${amountHtml}</span></div>
    <div class="txNote">${esc(note)}${place?` · ${esc(place)}`:''}</div>
  </article>`;
}

/* ---------------- auth ---------------- */
function showAuth(message=''){
  stopPolling();
  $('bootScreen').hidden=true;
  $('app').hidden=true;
  $('authScreen').hidden=false;
  document.body.classList.remove('booting');
  $('authError').textContent=message;
  serverDown=false;
  authMode=publicInfo?.needsSetup?'register':'login';
  renderAuth();
  for(const d of document.querySelectorAll('dialog[open]'))d.close();
  state=null;selectedId='';locationFilter='';
  resetAssistant();
}
function renderAuth(){
  const needsSetup=!!publicInfo?.needsSetup;
  const allowRegister=publicInfo?.allowRegistration!==false;
  if(needsSetup)authMode='register';
  else if(!allowRegister&&authMode==='register')authMode='login';
  $('authTabs').hidden=needsSetup;
  $('authTabs').querySelectorAll('button').forEach(b=>{
    b.classList.toggle('on',b.dataset.auth===authMode);
    if(b.dataset.auth==='register')b.hidden=!allowRegister;
  });
  const register=authMode==='register';
  $('displayNameField').hidden=!register;
  $('authForm').elements.displayName.required=register;
  $('authLead').textContent=needsSetup
    ?'欢迎来到纯纯镇。先创建一个账号，开始你的小镇生活。'
    :register?'注册一个账号，创建属于你的居民。'
    :(allowRegister?'回到小镇，看看居民们今天过得怎么样。':'新用户注册暂时关闭；已有账号仍可登录。');
  $('authSubmit').textContent=needsSetup?'创建账号并进入':register?'注册并进入':'登录';
  $('authNote').textContent=needsSetup
    ?'第一个注册的账号即可开始使用，账号只保存在这台电脑上。请使用虚构信息。'
    :!allowRegister?'新用户注册暂时关闭，已有账号仍可登录。'
    :register?'注册后即可创建自己的居民。请使用虚构信息。'
    :'账号和密码只保存在这台电脑上，不会发送到外部。';
  $('authForm').elements.password.autocomplete=register?'new-password':'current-password';
  $('authError').textContent='';
}
async function handleAuth(e){
  e.preventDefault();
  const form=$('authForm');
  const data=Object.fromEntries(new FormData(form));
  const register=authMode==='register';
  const payload=register?{username:data.username,displayName:data.displayName,password:data.password}:{username:data.username,password:data.password};
  const button=$('authSubmit');
  button.disabled=true;
  $('authError').textContent='';
  try{
    await request(register?'/api/auth/register':'/api/auth/login','POST',payload);
    publicInfo.needsSetup=false;
    await refreshState();
    if(state)enterApp(state);
  }catch(error){$('authError').textContent=error.message}
  finally{button.disabled=false}
}
function enterApp(next){
  state=next;stateAt=performance.now();serverDown=false;
  publicInfo={...publicInfo,needsSetup:false};
  $('bootScreen').hidden=true;
  $('authScreen').hidden=true;
  $('app').hidden=false;
  document.body.classList.remove('booting');
  initNewYear();
  initHolidays();
  selectedId='';locationFilter='';residentSearch='';activeTab='feed';feedFilter='all';talkFilter='all';networkFocusId='';chatResidentId='';chatSending=false;chatDraft='';chatSig='';buildingSig='';interiorObjectState=new Map();interiorUseNote='';interiorView={id:'',floor:0};
  resetAssistant();
  renderHeader();renderBanner();renderMap();setActiveTab('feed');resetMapView();
  startPolling();
  if(!paintStarted){paintStarted=true;requestAnimationFrame(paint)}
}
function stopPolling(){if(pollTimer)clearInterval(pollTimer);pollTimer=null}
function startPolling(){stopPolling();pollTimer=setInterval(()=>{void refreshState(true)},1500)}
async function refreshState(silent=false){
  try{
    const next=await request('/api/state');
    const previous=state;
    state=next;stateAt=performance.now();serverDown=false;
    if(!$('app').hidden){
      renderHeader();renderBanner();renderMap();renderSidebar();
      if($('residentDialog').open)renderResidentDialog();
      if($('interiorDialog').open)renderInterior();
      const activeEl=document.activeElement;
      const chatBody=$('chatBody');
      const chatEditing=!!activeEl&&!!chatBody&&chatBody.contains(activeEl)&&['INPUT','TEXTAREA','SELECT'].includes(activeEl.tagName);
      // While the user is typing, keep the draft untouched; otherwise pick up
      // new replies and resident status changes from the shared chat log.
      if($('chatDialog').open&&!chatEditing)renderChat();
    }
    if(previous?.me?.id!==next.me?.id)selectedId='';
  }catch(error){
    if(error.status===401){showAuth();return}
    serverDown=true;
    if(!silent)toast(error.message,'err');
    renderBanner();
    paintClock();
  }
}

/* ---------------- header / banner ---------------- */
function renderHeader(){
  if(!state)return;
  const me=state.me;
  $('chatBtn').title='和镇民对话：用户只能引导，最终由镇民决定';
  $('apiBtn').textContent=me.api?.enabled?'模型 API · 个人':'模型 API';
  $('apiBtn').classList.toggle('active',!!me.effectiveApi?.configured);
  $('apiBtn').title=me.effectiveApi?.configured?('当前使用：'+me.effectiveApi.model):'尚未配置模型 API';
  $('accountBtn').textContent=me.displayName||me.username;
  const rt=!!state.world.realtime;
  $('townBadge').textContent=`${state.residents.length} 位居民${rt?' · 现实同步':''}`;
  $('townSub').textContent=state.world.paused?(rt?'小镇暂停中，居民们停在原地；时钟仍与现实同步。':'小镇暂停中，居民们停在原地。'):!me.hasApi?'还没有接入模型，居民无法思考。':'居民们正在按自己的想法生活。';
}
function renderBanner(){
  const banner=$('runBanner');
  if(!state){banner.hidden=true;return}
  if(serverDown){
    banner.className='runBanner error';
    banner.innerHTML=`<span>${uiIconSvg('warning')} 无法连接到纯纯镇服务，正在重试…请确认运行服务的终端窗口还开着（双击 start.cmd 时要保留那个窗口）。</span>`;
    banner.hidden=false;
    return;
  }
  const me=state.me;
  let html='';
  if(!me.hasApi){
    html=`<span>${uiIconSvg('puzzle')} 还没有配置任何模型 API。居民不会思考或行动。部署者可以在服务端配置默认模型，也可以点这里使用自己的模型 API。</span><button data-banner="api">去配置</button>`;
  }else if(!me.effectiveApi?.configured){
    html=`<span>${uiIconSvg('key')} 你没有可用的模型 API（未启用个人 API，且默认模型尚未配置），你的居民不会行动。</span><button data-banner="api">去配置</button>`;
  }
  banner.innerHTML=html;
  banner.hidden=!html;
  banner.className='runBanner'+(html?' warn':'');
}

/* ---------------- map ---------------- */
function placeLabel(id){
  const [x,y]=PLACE_LABEL[id]||[];
  if(x==null)return null;
  return {x:x/MAP.width*100,y:y/MAP.height*100};
}
function renderMap(){
  if(!state)return;
  const aiTown=(state.world?.towns||[]).find(t=>t.id===activeMapTown&&t.id!=='chun')||null;
  if(activeMapTown!=='chun'&&!aiTown)activeMapTown='chun';
  const mainStage=$('mapStage'),aiStage=$('aiMapStage');
  if(mainStage)mainStage.hidden=!!aiTown;
  if(aiStage)aiStage.hidden=!aiTown;
  const tools=document.querySelector('.mapTools');if(tools)tools.hidden=!!aiTown;
  const title=$('mapTownTitle');if(title)title.textContent=aiTown?aiTown.name:'纯纯镇';
  const hint=$('mapHint');if(hint)hint.textContent=aiTown?'星港镇地图（居民与公司信息在右侧「AI镇」栏查看）':'可拖动地图到镇外草场（共 12 块地）· 点击建筑进入平面图 · 点击户外居民查看档案';
  renderMapSwitch();
  if(aiTown){renderAiMap(aiTown);return;}
  // 空镇判断看「本镇还有没有居民」，不能看居民当前是否在主图：
  // 居民去星港镇串门时，主图仍然要正常显示，不能盖上「镇子还很安静」的遮罩。
  const empty=state.residents.filter(r=>(r.townId||'chun')==='chun').length===0;
  $('mapEmpty').hidden=!empty;
  if(empty){
    $('mapEmptyTitle').textContent='镇子还很安静';
    $('mapEmptyText').textContent='还没有居民。点击「创建角色」，让第一位居民搬进来吧。';
  }
  const indoor=state.residents.filter(r=>loc(r.location)?.townId==='chun'&&!r.moving&&isIndoorLocation(state.world,r.location)).length;
  const note=$('mapIndoorNote');
  if(note){
    note.hidden=indoor===0;
    note.textContent=`室内 ${indoor} 位镇民 · 点击建筑进入平面图`;
  }
  syncPlaces();
  syncBaseHits();
  syncBuildings();
  syncCompanySigns();
  syncTownLinks();
  computeMapSlots();
  syncActors();
}
function renderMapSwitch(){
  const el=$('mapTownSwitch');
  if(!el)return;
  if(!el.dataset.built){
    el.addEventListener('click',e=>{const button=e.target.closest('[data-map-town]');if(button)setMapTown(button.dataset.mapTown)});
    el.dataset.built='1';
  }
  const towns=[{id:'chun',name:'纯纯镇'},...(state.world?.towns||[]).filter(t=>t&&t.id!=='chun')];
  if(towns.length<=1){el.hidden=true;el.innerHTML='';activeMapTown='chun';return;}
  el.hidden=false;
  el.innerHTML=towns.map(t=>`<button type="button" class="mapTownBtn${activeMapTown===t.id?' on':''}" data-map-town="${esc(t.id)}">${esc(t.name)}</button>`).join('');
}
function setMapTown(id){
  if(!id||id===activeMapTown)return;
  activeMapTown=id;
  if(id!=='chun')activeAiTownId=id;
  if(id!=='chun'&&activeTab!=='xing')setActiveTab('xing');
  resetMapView();
  renderMap();
  renderSidebar();
}
function handleAiMapPlaceClick(id){
  locationFilter=locationFilter===id?'':id;
  setActiveTab('residents');
  renderSidebar();
}
function renderAiMap(town){
  if(!state)return;
  for(const id of ['aiPlaceLayer','aiActorLayer','aiSignLayer']){const el=$(id);if(el)el.innerHTML='';}
  const note=$('aiMapNote');if(note){note.textContent='';note.hidden=true;}
  const img=$('aiMapImage');if(img)img.alt=`${town.name}像素地图`;
}
function syncPlaces(){
  const layer=$('placeLayer');
  if(!placeBuilt){
    layer.innerHTML=LOCATIONS.map(l=>{
      const p=placeLabel(l.id);
      return p?`<button type="button" class="placePin" data-place="${esc(l.id)}" style="left:${p.x}%;top:${p.y}%" title="${esc(l.name)}：${esc(l.desc)}">${esc(l.short)}</button>`:'';
    }).join('');
    layer.addEventListener('click',e=>{
      const button=e.target.closest('[data-place]');
      if(!button)return;
      handleMapPlaceClick(button.dataset.place);
    });
    placeBuilt=true;
  }
  layer.querySelectorAll('[data-place]').forEach(b=>b.classList.toggle('on',b.dataset.place===locationFilter));
}
function handleMapPlaceClick(id){
  if(!state)return;
  const target=loc(id);
  const plan=interiorFor(state.world,id);
  if(plan){openInterior(id);return}
  if(target?.kind==='plot'){toast('这是一块空地，镇民可以自己在这里建房子。');return}
  if(target&&target.built===false){toast('这栋建筑还在施工中，还不能进去。');return}
  locationFilter=locationFilter===id?'':id;
  setActiveTab('residents');
  renderSidebar();syncPlaces();
}
function syncBaseHits(){
  if(!state)return;
  const layer=$('buildingHitLayer');
  if(!baseHitsBuilt){
    layer.innerHTML=Object.entries(BASE_BUILDING_HITBOXES).map(([id,b])=>{
      const style=`left:${(b.x/MAP.width*100).toFixed(3)}%;top:${(b.y/MAP.height*100).toFixed(3)}%;width:${(b.w/MAP.width*100).toFixed(3)}%;height:${(b.h/MAP.height*100).toFixed(3)}%`;
      return `<button type="button" class="buildingHit" data-place="${esc(id)}" style="${style}" title="点击进入${esc(b.label)}平面图" aria-label="进入${esc(b.label)}平面图"></button>`;
    }).join('');
    layer.addEventListener('click',e=>{
      if(suppressMapClick)return;
      const button=e.target.closest('[data-place]');
      if(button)handleMapPlaceClick(button.dataset.place);
    });
    baseHitsBuilt=true;
  }
}
function mapSlotMetrics(){
  const vw=Math.max(320,$('mapViewport')?.clientWidth||980);
  const u=MAP.width/vw;
  // 紧凑站位：镇民不再强制互相间隔，人数由服务端地点上限控制。
  return {u,dx:46*u,dy:62*u,cx:38*u,cy:50*u,marginX:22*u,marginTop:74*u,marginBottom:12*u};
}
function mapForbiddenZones(m){
  const zones=[];
  const locations=(state?.world?.locations||LOCATIONS).filter(l=>!l.virtual&&(l.townId||'chun')==='chun');
  const buildings=state?.world?.buildings||[];
  for(const l of locations){
    // Keep roughly one character body of clear space around each anchor/sign.
    zones.push({x:l.x-m.cx*0.6,y:l.y-m.cy*0.65,w:m.cx*1.2,h:m.cy*1.3});
    const base=BASE_BUILDING_HITBOXES[l.id];
    if(base){
      // Base buildings: the whole footprint plus a half-body safety margin.
      zones.push({x:base.x-m.cx*0.5,y:base.y-m.cy*0.3,w:base.w+m.cx,h:base.h+m.cy*0.6});
    }else if(String(l.id).startsWith('plot-')){
      const b=buildings.find(x=>x.plotId===l.id);
      if(b&&b.built!==false){
        // Dynamic buildings are drawn above the anchor (translate -50%,-100%).
        const bw=MAP.width*0.23,bh=MAP.height*0.26;
        zones.push({x:l.x-bw/2-m.cx*0.35,y:l.y-bh-m.cy*0.2,w:bw+m.cx*0.7,h:bh+m.cy*0.2});
      }else{
        // Empty plot marker + label sit above the anchor.
        zones.push({x:l.x-MAP.width*0.035,y:l.y-MAP.height*0.05,w:MAP.width*0.07,h:MAP.height*0.06});
      }
    }
  }
  return zones;
}
function computeMapSlots(){
  mapSlots=new Map();
  if(!state)return;
  const m=mapSlotMetrics();
  // 取消镇民之间的“必须间隔”：每个人只在所属地点附近取一个固定小偏移，
  // 不再为了避免互相靠近而被推到远处/角落。人数由服务端的地点上限控制。
  const fan=[[0,0],[-1,0],[1,0],[-2,0],[2,0],[0,-1],[-1,-1],[1,-1],[-2,-1],[2,-1],[0,1],[-1,1],[1,1]];
  const zones=mapForbiddenZones(m);
  const blocked=(x,y)=>zones.some(z=>x>z.x&&x<z.x+z.w&&y>z.y&&y<z.y+z.h);
  const entries=[];
  for(const r of state.residents){
    if(loc(r.location)?.townId!=='chun'||r.moving||isIndoorLocation(state.world,r.location))continue;
    entries.push({id:r.id,locId:r.location});
  }
  const groups=new Map();
  for(const e of entries){
    if(!groups.has(e.locId))groups.set(e.locId,[]);
    groups.get(e.locId).push(e);
  }
  const ordered=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  for(const [locId,list] of ordered){
    const anchor=loc(locId)||LOCATIONS[0];
    const used=new Set();
    let fallbackIndex=0;
    for(const e of list){
      let picked=null;
      let pickedIdx=-1;
      for(let i=0;i<fan.length;i++){
        if(used.has(i))continue;
        const [gx,gy]=fan[i];
        const x=anchor.x+gx*m.dx,y=anchor.y+gy*m.dy;
        if(blocked(x,y))continue;
        picked={x,y};pickedIdx=i;break;
      }
      if(!picked){
        while(used.has(fallbackIndex))fallbackIndex=(fallbackIndex+1)%fan.length;
        const [gx,gy]=fan[fallbackIndex];
        picked={x:anchor.x+gx*m.dx,y:anchor.y+gy*m.dy};
        pickedIdx=fallbackIndex;
      }
      used.add(pickedIdx);
      mapSlots.set(e.id,picked);
    }
  }
}
function syncAmbient(){
  const layer=$('ambientLayer');
  if(!layer||layer.dataset.built)return;
  const cloudHtml='';
  const birds=[[8,'14%',34,-4],[18,'20%',42,-19],[4,'9%',28,-12],[12,'25%',38,-27]];
  const birdHtml=birds.map(([x,top,d,delay])=>`<span class="bird" style="left:${x}%;top:${top};animation-duration:${d}s;animation-delay:${delay}s"><svg viewBox="0 0 26 12" aria-hidden="true"><path d="M1 8 Q7 1 13 7 Q19 1 25 8" fill="none" stroke="#344c43" stroke-width="1.6" stroke-linecap="round"/></svg></span>`).join('');
  let firefly='';
  for(let i=0;i<26;i++){
    const x=3+((i*37+11)%92),y=22+((i*53+17)%70),size=3+(i%3),dur=4+(i%5),delay=-(i*0.73);
    firefly+=`<span class="firefly" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
  }
  let leaves='';
  for(let i=0;i<12;i++){
    const x=4+((i*29+7)%88),y=28+((i*41+9)%52),dur=9+(i%6)*1.8,delay=-(i*1.3);
    const color=['#c98f45','#b86c43','#d8ad54','#6f9c54'][i%4];
    leaves+=`<span class="leaf" style="left:${x}%;top:${y}%;animation-duration:${dur}s;animation-delay:${delay}s;--leaf:${color}"></span>`;
  }
  let mist='';
  for(let i=0;i<8;i++){
    const dx=(i%4)*7-10,dy=(i%3)*5,size=3+(i%3)*2,dur=2.2+(i%3)*0.5,delay=-(i*0.37);
    mist+=`<span class="mist" style="left:${(57.8+dx/10).toFixed(1)}%;top:${(50.5+dy/10).toFixed(1)}%;width:${size}px;height:${size}px;animation-duration:${dur}s;animation-delay:${delay}s"></span>`;
  }
  layer.innerHTML=`${cloudHtml}${birdHtml}<span class="waterShimmer"></span>${firefly}${leaves}${mist}`;
  layer.dataset.built='1';
}
function syncBuildings(){
  if(!state)return;
  const layer=$('buildingLayer');
  const dyn=(state.world?.locations||[]).filter(l=>PLOTS.some(p=>p.id===l.id));
  const sig=JSON.stringify([dyn.map(l=>[l.id,l.name,l.kind,l.built,l.plotId]),state.world?.buildings?.map(b=>[b.plotId,b.kind,b.name,b.built,b.style])]);
  const changed=sig!==buildingSig;
  if(changed)buildingSig=sig;
  const list=[];
  for(const l of dyn){
    const b=(state.world.buildings||[]).find(x=>x.plotId===l.id);
    const pos=`left:${(l.x/MAP.width*100).toFixed(2)}%;top:${(l.y/MAP.height*100).toFixed(2)}%`;
    if(!b){
      list.push(`<button type="button" class="plotMarker" data-place="${esc(l.id)}" style="${pos}" title="${esc(l.name)}：${esc(l.desc||'')}"><span class="plotMark">${uiIconSvg('plus')}</span><span class="plotLabel">${esc(l.name)}</span></button>`);
    }else{
      const buildingState=b.built?'':'under-construction';
      list.push(`<button type="button" class="dynBuilding ${buildingState}" data-place="${esc(l.id)}" style="${pos}" title="${esc(b.name)} · ${esc(l.desc||'')}">${buildingSvg(l.kind,{name:b.name,style:b.style||''})}<span class="dynLabel">${b.built?'':uiIconSvg('construction')}${esc(b.name)}</span>${b.built?'':'<span class="buildTag">施工中</span>'}</button>`);
    }
  }
  if(changed)layer.innerHTML=list.join('');
  layer.querySelectorAll('[data-place]').forEach(b=>b.classList.toggle('on',b.dataset.place===locationFilter));
}
function syncCompanySigns(){
  if(!state)return;
  const layer=$('signLayer');
  if(!layer)return;
  if(!layer.dataset.built){
    layer.addEventListener('click',e=>{
      const button=e.target.closest('[data-sign-owner]');
      if(!button)return;
      e.stopPropagation();
      openResident(button.dataset.signOwner);
    });
    layer.dataset.built='1';
  }
  const companies=(state.world?.companies||[]).filter(c=>c&&c.status!=='closed'&&c.sign?.text);
  const byLoc=new Map();
  for(const company of companies){
    const locId=company.locationId||'home';
    if(!byLoc.has(locId))byLoc.set(locId,[]);
    byLoc.get(locId).push(company);
  }
  const html=[];
  for(const [locId,list] of byLoc){
    const p=placeLabel(locId);
    if(!p)continue;
    const sorted=[...list].sort((a,b)=>(Number(b.totalRevenue)||0)-(Number(a.totalRevenue)||0)||(Number(b.reputation)||0)-(Number(a.reputation)||0));
    const shown=sorted.slice(0,1);
    const more=sorted.length-shown.length;
    const signs=shown.map(c=>`<button type="button" class="companySign" data-sign-owner="${esc(c.ownerId||'')}" title="${esc(c.sign?.text||c.name)} · 老板 ${esc(c.ownerName||'')} · 点击查看老板"><span class="companySignNail"></span><span class="companySignText">${esc(c.sign?.text||c.name)}</span></button>`).join('')+(more>0?`<span class="companySignMore" title="另有 ${more} 家公司的招牌">+${more}</span>`:'');
    html.push(`<div class="companySigns" style="left:${p.x.toFixed(2)}%;top:calc(${p.y.toFixed(2)}% - 10px)">${signs}</div>`);
  }
  layer.innerHTML=html.join('');
  layer.hidden=!html.length;
}
function syncTownLinks(){
  if(!state)return;
  const layer=$('townLinkLayer');
  if(!layer)return;
  if(!layer.dataset.built){
    layer.addEventListener('click',e=>{
      const button=e.target.closest('[data-town-link]');
      if(!button)return;
      e.stopPropagation();
      setMapTown(button.dataset.townLink);
    });
    layer.dataset.built='1';
  }
  const town=(state.world?.towns||[]).find(t=>t.id===AI_TOWN.id);
  if(!town){layer.innerHTML='';layer.hidden=true;return;}
  const dock=placeLabel('dock'),plaza=placeLabel('plaza');
  const html=[];
  if(dock)html.push(`<button type="button" class="townLink" data-town-link="${AI_TOWN.id}" style="left:${dock.x.toFixed(2)}%;top:calc(${dock.y.toFixed(2)}% + 20px)" title="跨海大桥 / 码头渡轮：纯纯镇 ⇄ 星港镇"><span>跨海大桥 · 码头</span><b>→ 星港镇</b></button>`);
  if(plaza)html.push(`<button type="button" class="townLink" data-town-link="${AI_TOWN.id}" style="left:${plaza.x.toFixed(2)}%;top:calc(${plaza.y.toFixed(2)}% + 20px)" title="跨海铁路：纯纯镇 ⇄ 星港镇"><span>跨海铁路</span><b>→ 星港镇</b></button>`);
  layer.innerHTML=html.join('');
  layer.hidden=!html.length;
}
function syncActors(){
  if(!state)return;
  const layer=$('actorLayer');
  const visible=state.residents.filter(r=>loc(r.location)?.townId==='chun'&&(r.moving||!isIndoorLocation(state.world,r.location)));
  const ids=new Set(visible.map(r=>r.id));
  for(const [id,el] of actorEls){
    if(!ids.has(id)){el.remove();actorEls.delete(id)}
  }
  for(const r of visible){
    let el=actorEls.get(r.id);
    if(!el){
      el=document.createElement('button');
      el.type='button';el.className='actor';
      el.innerHTML='<span class="actorBubble"></span><span class="actorFx" aria-hidden="true"></span><span class="actorName"><i class="dot"></i><span class="nm"></span></span><span class="actorSprite"></span>';
      el.addEventListener('click',()=>openResident(r.id));
      layer.append(el);
      actorEls.set(r.id,el);
    }
    const appearanceKey=JSON.stringify(r.appearance);
    if(el.dataset.appearance!==appearanceKey){
      el.dataset.appearance=appearanceKey;
      el.querySelector('.actorSprite').innerHTML=avatarSvg(r.appearance,{label:r.name});
    }
    el.dataset.id=r.id;
    el.querySelector('.nm').textContent=r.name;
    const status=statusOf(r);
    el.classList.toggle('moving',r.status==='moving');
    el.classList.toggle('thinking',r.status==='thinking');
    el.classList.toggle('chatting',r.status==='chatting');
    el.classList.toggle('error',r.status==='error');
    el.classList.toggle('sleeping',r.status==='acting'&&r.activity==='sleep');
    el.classList.toggle('acting',r.status==='acting');
    const actKey=String(r.activity||'').replace(/[^a-z]/g,'')||'idle';
    el.dataset.act=actKey;
    const emoji=actionEmoji(r);
    el.classList.toggle('hasFx',!!emoji);
    const fxEl=el.querySelector('.actorFx');if(fxEl)fxEl.textContent=emoji;
    el.classList.toggle('selected',r.id===selectedId);
    el.classList.toggle('showBubble',['thinking','chatting','error'].includes(r.status));
    const bubble=r.status==='thinking'?'想想中…':r.status==='chatting'?'正在聊天':r.status==='error'?'卡住了':(r.action||'');
    el.querySelector('.actorBubble').textContent=bubble;
    el.title=`${r.name} · ${r.job||r.identity} · ${status.label}${r.action?' · '+r.action:''}`;
    el.setAttribute('aria-label',el.title);
  }
}
function pointOnPath(path,t){
  if(!path?.length)return [0,0];
  const clamped=Math.max(0,Math.min(1,t));
  let total=0;const lengths=[];
  for(let i=1;i<path.length;i++){
    const d=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
    lengths.push(d);total+=d;
  }
  if(!total)return path[0];
  let left=clamped*total;
  for(let i=0;i<lengths.length;i++){
    const d=lengths[i];
    if(left<=d||i===lengths.length-1){
      const f=d?Math.min(1,left/d):1;
      return [path[i][0]+(path[i+1][0]-path[i][0])*f,path[i][1]+(path[i+1][1]-path[i][1])*f];
    }
    left-=d;
  }
  return path.at(-1);
}
function paintActors(){
  if(!state)return;
  const clock=liveClock();
  for(const r of state.residents){
    const el=actorEls.get(r.id);
    if(!el)continue;
    let x=0,y=0;
    if(r.moving){
      const progress=(clock-r.moving.start)/Math.max(1,r.moving.end-r.moving.start);
      [x,y]=pointOnPath(r.moving.path,progress);
      el.style.zIndex='20';
    }else{
      const slot=mapSlots.get(r.id)||loc(r.location)||{x:MAP.width/2,y:MAP.height/2};
      x=slot.x;y=slot.y;
      el.style.zIndex=String(Math.round(y)+8);
    }
    el.style.left=(x/MAP.width*100).toFixed(3)+'%';
    el.style.top=(y/MAP.height*100).toFixed(3)+'%';
  }
}
function paintClock(){
  if(!state)return;
  const clock=liveClock();
  const t=timeParts(clock);
  const paused=state.world.paused;
  $('dayLabel').textContent='第 '+t.day+' 天';
  $('timeLabel').textContent=pad(t.hour)+':'+pad(t.minute);
  $('liveChip').classList.toggle('paused',paused||serverDown);
  $('liveChip').classList.toggle('running',!paused&&!serverDown);
  const rt=!!state.world.realtime;
  $('liveText').textContent=serverDown?'连接中断':paused?(rt?'已暂停 · 时钟同步':'已暂停'):(rt?'运行中 · 现实同步':'运行中');
  const hour=(clock%1440)/60;
  let dark=0;
  if(hour<5||hour>=21)dark=.52;else if(hour<7)dark=.32;else if(hour<9)dark=.15;else if(hour>=19)dark=.28;else if(hour>=17)dark=.1;
  $('night').style.opacity=String(dark);
  $('mapStage')?.classList.toggle('is-night',dark>=.28);
}
function paint(){
  paintClock();
  paintActors();
  requestAnimationFrame(paint);
}
/* ---------------- map zoom / pan ---------------- */
function clampMapPan(){
  // 无限边界：不再限制拖动范围。
}
function applyMapTransform(){
  clampMapPan();
  const stage=$('mapStage');
  if(stage)stage.style.transform=`translate(${mapPanX}px,${mapPanY}px) scale(${mapZoom})`;
  const btn=$('mapZoomReset');
  if(btn)btn.textContent=Math.round(mapZoom*100)+'%';
}
function resetMapView(){mapZoom=1;mapPanX=0;mapPanY=0;applyMapTransform()}
function zoomMapAt(factor,clientX,clientY){
  const box=$('mapViewport');if(!box)return;
  const rect=box.getBoundingClientRect();
  const px=clientX==null?rect.width/2:clientX-rect.left;
  const py=clientY==null?rect.height/2:clientY-rect.top;
  const old=mapZoom;
  const next=Math.max(0.25,Math.min(6,Math.round(old*factor*100)/100));
  if(next===old)return;
  mapPanX=px-(px-mapPanX)*(next/old);
  mapPanY=py-(py-mapPanY)*(next/old);
  mapZoom=next;
  applyMapTransform();
}
function bindMapView(){
  const box=$('mapViewport');if(!box)return;
  box.addEventListener('wheel',e=>{e.preventDefault();zoomMapAt(e.deltaY<0?1.12:1/1.12,e.clientX,e.clientY)},{passive:false});
  box.addEventListener('pointerdown',e=>{
    box.classList.add('dragging');
    mapDragging={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,panX:mapPanX,panY:mapPanY};
    mapMoved=false;
    // 关键：按下时先不 setPointerCapture，否则 pointerup/click 会被重定向到地图容器，
    // 建筑热区收不到 click，点建筑就进不了平面图。只有真的开始拖动才捕获指针。
  });
  box.addEventListener('pointermove',e=>{
    if(!mapDragging||e.pointerId!==mapDragging.id)return;
    const dx=e.clientX-mapDragging.startX,dy=e.clientY-mapDragging.startY;
    if(!mapMoved){
      if(Math.hypot(dx,dy)<=4)return;
      mapMoved=true;
      try{box.setPointerCapture(e.pointerId)}catch{}
    }
    box.classList.add('dragging');
    mapPanX=mapDragging.panX+dx;mapPanY=mapDragging.panY+dy;applyMapTransform();
  });
  const stop=e=>{
    if(!mapDragging)return;
    const moved=mapMoved;mapDragging=null;box.classList.remove('dragging');
    if(moved){suppressMapClick=true;setTimeout(()=>{suppressMapClick=false},220)}
  };
  box.addEventListener('pointerup',stop);box.addEventListener('pointercancel',stop);
  box.addEventListener('click',e=>{if(suppressMapClick){e.preventDefault();e.stopPropagation()}},true);
  $('mapZoomIn').onclick=()=>zoomMapAt(1.22);
  $('mapZoomOut').onclick=()=>zoomMapAt(1/1.22);
  $('mapZoomReset').onclick=resetMapView;
  $('mapSideToggle').onclick=()=>{
    const on=document.body.classList.toggle('side-layout');
    $('mapSideToggle').classList.toggle('on',on);
    $('mapSideToggle').innerHTML=uiIconSvg('sidebar')+(on?' 侧栏：并排':' 侧栏');
    $('mapSideToggle').title=on?'切换为地图优先（全宽）':'切换为地图 + 侧栏并排';
    if(state)computeMapSlots();
    requestAnimationFrame(applyMapTransform);
  };
  $('mapFull').onclick=async()=>{
    const frame=$('mapFrame');
    try{
      if(document.fullscreenElement===frame)await document.exitFullscreen();
      else await frame.requestFullscreen();
    }catch{toast('当前浏览器不支持全屏地图，可以直接用缩放按钮。','err')}
  };
  document.addEventListener('fullscreenchange',()=>{
    $('mapFull').innerHTML=uiIconSvg(document.fullscreenElement?'exitFullscreen':'fullscreen')+(document.fullscreenElement?' 退出全屏':' 全屏');
    setTimeout(()=>{resetMapView();applyMapTransform();if(state)computeMapSlots()},80);
  });
  window.addEventListener('resize',()=>{applyMapTransform();if(state)computeMapSlots()});
  applyMapTransform();
}
/* ---------------- sidebar ---------------- */
function setActiveTab(tab){
  activeTab=tab;
  document.querySelectorAll('.sideTabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  $('residentsPane').hidden=tab!=='residents';
  $('feedPane').hidden=tab!=='feed';
  $('networkPane').hidden=tab!=='network';
  $('talksPane').hidden=tab!=='talks';
  $('economyPane').hidden=tab!=='economy';
  $('xingPane').hidden=tab!=='xing';
  $('sideSearchBox').hidden=tab!=='residents';
  renderSidebar();
}
function renderSidebar(){
  if(!state)return;
  const hasAiTowns=(state.world?.towns||[]).some(t=>t&&t.id!=='chun');
  const xingTab=document.querySelector('.sideTabs [data-tab="xing"]');
  if(xingTab){xingTab.hidden=!hasAiTowns;xingTab.style.display=hasAiTowns?'':'none';}
  if(!hasAiTowns&&$('xingPane'))$('xingPane').hidden=true;
  const mainResidents=state.residents.filter(r=>!r.aiManaged);
  $('residentTabCount').textContent=mainResidents.length;
  $('residentCount').textContent=mainResidents.length;
  if($('xingTabCount'))$('xingTabCount').textContent=hasAiTowns?state.residents.filter(r=>r.townId===activeAiTownId).length:0;
  $('myCount').textContent=state.me.ownedCount?`· 我的 ${state.me.ownedCount} 位`:'';
  $('talkCount').textContent=state.conversations.length?state.conversations.length+' 场':'';
  $('sideSearchBox').hidden=activeTab!=='residents';
  const filter=locationFilter?loc(locationFilter):null;
  const bar=$('locationFilter');
  bar.hidden=!filter;
  if(filter)bar.innerHTML=`正在看：<button type="button" data-clear-filter>${esc(filter.name)} ${uiIconSvg('close')}</button>`;
  const limit=creationLimit();
  const addBtn=$('addResident');
  if(addBtn){
    addBtn.disabled=false;
    addBtn.title=limit.reached?`已达到创建上限（${limit.owned}/${limit.limit} 位）`:`创建一位新居民（上限 ${limit.limit} 位）`;
  }
  renderResidents();
  renderFeed();
  renderTalks();
  renderNetwork();
  renderEconomy();
  renderXing();
}
function renderLocationFilterClick(){
  $('locationFilter').onclick=e=>{
    if(!e.target.closest('[data-clear-filter]'))return;
    locationFilter='';renderSidebar();syncPlaces();
  };
}
function initAiFolds(pane){
  if(!pane)return;
  pane.querySelectorAll('.aiTownBlock').forEach((sec,idx)=>{
    if(sec.dataset.foldReady)return;
    const h=sec.querySelector(':scope > h4');if(!h)return;
    sec.dataset.foldReady='1';sec.classList.add('foldable');
    const keep=/居民/.test(h.textContent||'');
    if(!keep)sec.classList.add('collapsed');
    h.addEventListener('click',()=>sec.classList.toggle('collapsed'));
  });
}
function renderXing(){
  if(!state)return;
  const pane=$('xingPane');
  if(!pane)return;
  const aiTowns=(state.world?.towns||[]).filter(t=>t.id!=='chun');
  if(!aiTowns.length){pane.innerHTML='<p class="emptyNote">还没有 AI 自治镇。</p>';return;}
  let town=aiTowns.find(t=>t.id===activeAiTownId)||aiTowns[0];
  if(activeAiTownId!==town.id)activeAiTownId=town.id;
  const residents=state.residents.filter(r=>r.townId===town.id);
  const visitors=state.residents.filter(r=>r.townId!==town.id&&loc(r.location)?.townId===town.id);
  const companies=(state.world?.companies||[]).filter(c=>c.status!=='closed'&&loc(c.locationId)?.townId===town.id);
  const trips=(state.events||[]).filter(e=>e.type==='travel').slice(0,12);
  const routes=(AI_TOWN.routes||[]).map(r=>`<div class="aiRoute"><b>${esc(r.name)}</b><span>${esc(r.desc)}</span></div>`).join('');
  const places=(state.world?.locations||[]).filter(l=>l.townId===town.id);
  const placeRows=places.map(p=>{const occ=state.residents.filter(r=>r.location===p.id).length;return `<div class="aiPlaceRow"><div><b>${esc(p.name)}</b><span class="soft">${fmtAmount(occ)} 人在场</span></div><p>${esc(p.desc||'')}</p></div>`}).join('');
  const personCard=r=>`<button type="button" class="resCard aiPerson" data-resident="${esc(r.id)}">
    <span class="resAvatar">${avatar(r)}</span>
    <span class="resInfo">
      <span class="resLine"><span class="resName">${esc(r.name)}</span><span class="ownerTag ai">AI 自治</span>${r.aiGenerated?'<span class="ownerTag ai">现场生成</span>':''}${statusPill(r)}</span>
      <span class="resMeta"><span class="resMetaText">${esc(r.job||r.identity||'镇民')} · ${esc(loc(r.location)?.name||town.name)} · 热情 ${fmtAmount(r.enthusiasm||68)}</span></span>
      <span class="resAction">${esc(r.action||'正在想下一步…')}${r.company?' · 公司：「'+esc(r.company.name)+'」':''}</span>
    </span>
  </button>`;
  const tripRows=trips.length?trips.map(e=>`<div class="aiTrip"><span>D${timeParts(e.clock).day} ${pad(timeParts(e.clock).hour)}:${pad(timeParts(e.clock).minute)}</span><p>${esc(e.text)}</p></div>`).join(''):'<p class="emptyNote">还没有跨镇往来。居民会用跨海大桥、码头渡轮或跨海铁路来往。</p>';
  const companyRows=companies.length?companies.map(c=>`<div class="aiCompany"><b>${esc(c.name)}</b><span class="soft">${esc(c.ownerName||'')} · 招牌「${esc(c.sign?.text||c.name)}」 · 客户 ${fmtAmount(c.customers||0)} · 股东 ${fmtAmount((c.investors||[]).length)} · 营收 ${coinIcon(11)}${fmtAmount(c.totalRevenue)}</span></div>`).join(''):'<p class="emptyNote">${esc(town.name)}还没有公司；AI 居民正在自己决定要不要创业。</p>';
  const townTabs=aiTowns.map(t=>`<button type="button" class="aiTownTab${t.id===town.id?' on':''}" data-map-town="${esc(t.id)}">${esc(t.name)}</button>`).join('');
  pane.innerHTML=`
    <div class="paneHead"><div><b>${esc(town.name)}</b> <span class="ownerTag ai">AI 完全自治</span></div><span class="soft">${residents.length} 位居民 · ${companies.length} 家公司</span></div>
    <div class="aiTownTabs">${townTabs}</div>
    <div class="aiTownIntro"><p>${esc(town.motto||'')}</p><p class="soft">${esc(town.description||'')}</p></div>
    <div class="aiTownWarning">玩家完全无权干涉 AI 镇：不能创建、编辑、移除、对话或控制这里的居民；他们由 AI 自己创建、自己生活、自己经营公司。你只能观察和看他们来往。</div>
    <section class="aiTownBlock"><h4>本镇地图</h4><button type="button" class="small primary" data-map-town="${esc(town.id)}">在左侧地图查看 ${esc(town.name)}</button><div class="aiRoutes">${routes}</div></section>
    <section class="aiTownBlock"><h4>本镇地点 <span class="soft">${places.length} 处</span></h4><div class="aiPlaceList">${placeRows||'<p class="emptyNote">还没有地点。</p>'}</div></section>
    <section class="aiTownBlock"><h4>本镇居民 <span class="soft">${residents.length} 位</span></h4><div class="aiTownPeople">${residents.map(personCard).join('')||'<p class="emptyNote">还没有居民。</p>'}</div></section>
    ${visitors.length?`<section class="aiTownBlock"><h4>来访居民 <span class="soft">${visitors.length} 位</span></h4><div class="aiTownPeople">${visitors.map(personCard).join('')}</div></section>`:''}
    <section class="aiTownBlock"><h4>本镇公司 <span class="soft">${companies.length} 家</span></h4><div class="aiCompanyList">${companyRows}</div></section>
    <section class="aiTownBlock"><h4>最近跨镇来往</h4><div class="aiTripList">${tripRows}</div></section>`;
  initAiFolds(pane);
  pane.onclick=e=>{
    const townBtn=e.target.closest('[data-map-town]');
    if(townBtn){setMapTown(townBtn.dataset.mapTown);renderSidebar();return}
    const card=e.target.closest('[data-resident]');
    if(card)openResident(card.dataset.resident);
  };
}
function renderResidents(){
  const list=$('residentList');
  const top=$('residentsPane').scrollTop;
  let rows=[...state.residents].filter(r=>!r.aiManaged);
  if(locationFilter)rows=rows.filter(r=>locationFilter==='moving'?r.moving:r.location===locationFilter);
  const q=residentSearch.trim().toLowerCase();
  if(q)rows=rows.filter(r=>[r.name,r.identity,r.job,r.homeName,loc(r.location)?.name,r.lastFacility?.name,r.lastFacility?.room,...residentStaffRoles(r).map(x=>`${x.label} ${x.locationName} ${x.title}`)].some(v=>String(v||'').toLowerCase().includes(q)));
  rows.sort((a,b)=>Number(b.owned)-Number(a.owned)||Number(b.status==='chatting')-Number(a.status==='chatting')||Number(b.status==='thinking')-Number(a.status==='thinking'));
  if(!rows.length){
    list.innerHTML=`<p class="emptyNote">${q?'没有匹配的角色。':locationFilter?'这里暂时没有居民。':'还没有居民。点击右上角「创建角色」，让第一位居民搬进来吧。'}</p>`;
    return;
  }
  list.innerHTML=rows.map(r=>{
    const at=r.moving?`在路上 → ${loc(r.moving.to)?.name||''}`:loc(r.location)?.name||'';
    const facility=r.lastFacility;
    const facilityTitle=facilityLabel(facility);
    return `<button type="button" class="resCard${r.id===selectedId?' selected':''}" data-resident="${esc(r.id)}">
      <span class="resAvatar">${avatar(r)}</span>
      <span class="resInfo">
        <span class="resLine"><span class="resName">${esc(r.name)}</span>${r.owned?'<span class="ownerTag">我的</span>':''}${r.investor?'<span class="ownerTag inv">投资者</span>':''}${staffBadge(r)}${statusPill(r)}</span>
        <span class="resMeta"><span class="resMetaText">${esc(r.job||r.identity||'镇民')} · ${esc(at)}</span></span>
        <span class="resTags">${walletChips(r)}${facility?`<span class="facilityTag" title="${esc(facilityTitle)}">用了${esc(facility.name||'设施')}</span>`:''}</span>
        <span class="resAction">${esc(r.status==='thinking'?'正在想下一步…':r.status==='error'?('卡住了：'+(r.error||'模型没有回应')):r.action||'发着呆')}</span>
      </span>
    </button>`;
  }).join('');
  list.onclick=e=>{
    const card=e.target.closest('[data-resident]');
    if(card)openResident(card.dataset.resident);
  };
  $('residentsPane').scrollTop=top;
}
const FEED_FILTERS=[['all','全部'],['daily','日常'],['social','社交'],['economy','经济'],['user','用户']];
const feedCategory=type=>{
  if(['earn','spend','gift'].includes(type))return 'economy';
  if(['player','newcomer'].includes(type))return 'user';
  if(['chat_start','chat-start','conversation','romance','marriage','birth'].includes(type))return 'social';
  return 'daily';
};
function renderTownPaper(){
  const el=$('townPaper');if(!el)return;
  const papers=state.papers||[];
  if(!papers.length){el.hidden=true;el.innerHTML='';return;}
  const p=papers[0];
  el.hidden=false;
  el.innerHTML=`<div class="townPaperTop"><span class="townPaperKicker">${esc(p.slotLabel||'日报')}</span><span class="soft">${esc(p.date||'')}</span><span class="townPaperBadge">${p.generatedBy==='ai'?'AI 编辑部':'本地编辑部'}</span></div>
    <h3 class="townPaperTitle">${esc(p.title||'纯纯镇日报')}</h3>
    <p class="townPaperLead">${esc(p.lead||'')}</p>
    <ul class="townPaperList">${(p.highlights||[]).map(h=>`<li>${esc(h)}</li>`).join('')}</ul>
    <p class="townPaperText">${esc(p.text||'')}</p>
    ${papers.length>1?`<details class="townPaperPast"><summary>往期日报</summary>${papers.slice(1,6).map(x=>`<p><b>${esc(x.title||'')}</b> ${esc(x.lead||'')}</p>`).join('')}</details>`:''}`;
}
function renderFeed(){
  renderTownPaper();
  const list=$('feedList');
  const top=$('feedPane').scrollTop;
  // Hide legacy announcement/approval events left over from older versions.
  const events=(state.events||[]).filter(e=>e.type!=='notice'&&!/^\u7ba1\u7406\u5458/.test(String(e.text||'').trim()));
  const filterBar=$('feedFilters');
  if(filterBar){
    filterBar.innerHTML=FEED_FILTERS.map(([id,label])=>{
      const count=id==='all'?events.length:events.filter(e=>feedCategory(e.type)===id).length;
      return `<button type="button" class="filterChip${feedFilter===id?' on':''}" data-feed-filter="${id}">${label}<i>${count}</i></button>`;
    }).join('');
  }
  if(!events.length){list.innerHTML='<p class="emptyNote">小镇还很安静。等居民们开始行动，这里会出现他们的日常。</p>';return}
  const filtered=feedFilter==='all'?events:events.filter(e=>feedCategory(e.type)===feedFilter);
  if(!filtered.length){list.innerHTML='<p class="emptyNote">这个分类下暂时没有动态。</p>';return}
  const dayCounts=new Map();
  for(const e of filtered){const d=timeParts(e.clock).day;dayCounts.set(d,(dayCounts.get(d)||0)+1)}
  let lastDay=null;
  list.innerHTML=filtered.map(e=>{
    const t=timeParts(e.clock);
    let dayHead='';
    if(t.day!==lastDay){
      lastDay=t.day;
      dayHead=`<div class="feedDay"><b>第 ${t.day} 天</b><span class="soft">${dayCounts.get(t.day)||0} 条</span></div>`;
    }
    const actor=(e.actorIds||[]).map(id=>resident(id)).find(Boolean);
    const face=actor?`<span class="feedFace">${avatar(actor)}</span>`:`<div class="feedIcon">${uiIconSvg(eventIconName(e.type))}</div>`;
    const displayType=e.type==='player'?'user':e.type;
    return `${dayHead}<article class="feedItem type-${esc(displayType)}" data-event-type="${esc(displayType)}">
      <div class="feedTime"><b>${pad(t.hour)}:${pad(t.minute)}</b></div>
      ${face}
      <div class="feedText">${esc(e.text)}<small>${eventTypeLabel(e.type)}</small></div>
    </article>`;
  }).join('');
  $('feedPane').scrollTop=top;
}
const TALK_FILTERS=[['all','全部'],['live','进行中'],['done','已结束'],['other','其他']];
const talkBucket=c=>c.status==='live'?'live':c.status==='done'?'done':'other';
function renderTalks(){
  const list=$('talkList');
  const top=$('talksPane').scrollTop;
  const talks=state.conversations||[];
  const filterBar=$('talkFilters');
  if(filterBar){
    filterBar.innerHTML=TALK_FILTERS.map(([id,label])=>{
      const count=id==='all'?talks.length:talks.filter(c=>talkBucket(c)===id).length;
      return `<button type="button" class="filterChip${talkFilter===id?' on':''}" data-talk-filter="${id}">${label}<i>${count}</i></button>`;
    }).join('');
  }
  if(!talks.length){list.innerHTML='<p class="emptyNote">还没有对话。等居民们在同一个地方遇见，就会聊起来。</p>';return}
  const filtered=talkFilter==='all'?talks:talks.filter(c=>talkBucket(c)===talkFilter);
  if(!filtered.length){list.innerHTML='<p class="emptyNote">这个分类下暂时没有对话。</p>';return}
  const dayCounts=new Map();
  for(const c of filtered){const d=timeParts(c.started).day;dayCounts.set(d,(dayCounts.get(d)||0)+1)}
  let lastDay=null;
  list.innerHTML=filtered.map(c=>{
    const t=timeParts(c.started);
    let dayHead='';
    if(t.day!==lastDay){
      lastDay=t.day;
      dayHead=`<div class="talkDay"><b>第 ${t.day} 天</b><span class="soft">${dayCounts.get(t.day)||0} 场</span></div>`;
    }
    const members=(c.members||[]).map(id=>resident(id)).filter(Boolean);
    const avatars=members.map(r=>avatar(r)).join('');
    const names=members.length?members.map(r=>r.name).join(' × '):(c.memberNames||[]).join(' × ');
    const where=loc(c.at)?.name||'';
    const status=c.status==='live'?'进行中':c.status==='done'?'已结束':c.status==='failed'?'没有开始':'被打断';
    const details=(c.messages||[]).length?`<details class="talkDetails"><summary>看原话（${c.messages.length} 句）</summary><div class="talkMessages">${c.messages.map(m=>`<div class="talkLine"><b>${esc(m.name)}</b><span>${esc(m.say)}</span></div>`).join('')}</div></details>`:'';
    return `${dayHead}<article class="talkCard">
      <div class="talkTop"><span class="miniAvatars">${avatars}</span><span class="talkNames">${esc(names)}</span><span class="where">${esc(where)} · ${clockTime(c.started)}</span></div>
      ${c.summary?`<p class="talkSummary">${esc(c.summary)}</p>`:''}
      <div class="talkStatus ${c.status==='live'?'live':c.status==='failed'?'error':''}">${status}${c.error?' · '+esc(c.error):''}${c.ended!=null?' · '+clockTime(c.ended):''}</div>
      ${details}
    </article>`;
  }).join('');
  $('talksPane').scrollTop=top;
}

/* ---------------- economy sidebar ---------------- */
function renderEconomy(){
  if(!state)return;
  const body=$('economyBody');if(!body)return;
  const e=economy();
  const sig=JSON.stringify([e,(state.residents||[]).map(r=>[r.id,r.name,r.job,r.identity,r.money,r.savings,r.debt,r.company?.name,r.company?.reputation,r.companyAmbition]),(state.world?.companies||[]).map(c=>[c.id,c.name,c.price,c.reputation,c.level,c.totalRevenue,c.totalSales])]);
  if(sig===economySig)return;
  economySig=sig;
  const pane=$('economyPane');
  const top=pane?pane.scrollTop:0;
  const openDetails=new Set([...body.querySelectorAll('details[data-econ-details]')].filter(d=>d.open).map(d=>d.dataset.econDetails));
  if(!econFoldInit){econFoldInit=true;openDetails.add('companies');}
  body.innerHTML=economyHtml(e,openDetails);
  for(const details of body.querySelectorAll('details[data-econ-details]'))details.open=openDetails.has(details.dataset.econDetails);
  if(pane)pane.scrollTop=top;
}
﻿function companyIncomeHtml(rankedCompanies){
  const rows=(rankedCompanies||[]).map(c=>{
    const inc=c.income||{};const pct=Math.round((Number(inc.outsideStake)||0)*100);
    const promo=inc.promo?` × 推广 ${(1+Number(inc.promo)).toFixed(2)}`:'';
    return `<div class="econCompany"><span class="econResName">${esc(c.name||'未命名公司')} <small class="soft">${esc(c.ownerName||'')}</small></span><span class="econResJob">今日市场营收 ≈ ${coinIcon(10)}${fmtAmount(inc.revenue)} = (基础 ${fmtAmount(inc.base)} + 等级 ${fmtAmount(inc.levelBonus)} + 口碑 ${fmtAmount(inc.reputationBonus)} + 分店 ${fmtAmount(inc.branchBonus)}) × 需求 ${Number(inc.demand||0).toFixed(2)} × 客户 ${Number(inc.crowd||1).toFixed(2)}${promo} · 店铺租金 -${fmtAmount(inc.rent)} · 外部股东 ${pct}%（约分红 ${fmtAmount(inc.shareholderShare)}）· 老板约 ${fmtAmount(inc.ownerNet)}</span></div>`;
  }).join('');
  return `<details class="econSection" data-econ-details="income">
    <summary class="econSectionHead"><h3>公司进账怎么算</h3><span class="soft">每天 20:00 结算 · 可对照每家公司</span></summary>
    <p class="bankNote"><b>每日市场营收</b> =（基础 4 + 等级×2 + 口碑×0.05 + 分店×3）×（1 + 推广加成）× 需求系数 × 客户系数。需求系数 = 1.3 − 定价/60（范围 0.25–1.3）；客户系数 = 1 + 客户数/60（最高 1.5，即最多 +50%）。</p>
    <p class="bankNote"><b>20:00 结算</b>：市场营收先按外部股东持股比例分红（项目收入、居民购买不分红），老板拿剩余；老板每天 06:00 交店铺租金 4 币/天（每开一家分店再加 2 币/天）。</p>
    <p class="bankNote"><b>项目收入</b>：每次经营公司/开发产品/接单结束按投入时间结算，全额归老板并提升口碑；居民直接向公司购买也全额归老板。</p>
    <p class="bankNote">${esc(rankedCompanies[0]?.income?.projectFormula||'项目收入 = (4 + 等级×3 + 口碑×0.06 + 分店×2) × 需求系数 × (投入分钟/60)')}</p>
    ${rows||'<p class="emptyNote">还没有公司，暂时没有进账可算。</p>'}
  </details>`;
}

function economyHtml(e,openDetails){
  const currency=e?.currency||{};
  const curName=currency.name||'纯纯币';
  const companies=Array.isArray(e?.companies)?e.companies:[];
  const stockMarket=Array.isArray(e?.stockMarket)?e.stockMarket:[];
  const txs=Array.isArray(e?.transactions)?e.transactions:[];
  const notice=e?'':'<p class="econNotice">经济数据暂未就绪，先显示“暂无”；账本上线后会自动刷新。</p>';
  // The server may expose the full ledger count; fall back to the recent slice.
  const txCount=amountNumber(e?.transactionCount)??(Array.isArray(e?.transactions)?txs.length:null);
  const stat=(label,value,cls='')=>`<div class="econStat ${cls}"><span>${label}</span><b>${coinIcon(12)}${fmtAmount(value)}</b></div>`;
  const bank=currency.bankName||'纯纯银行';
  const bankNote=`<p class="bankNote"><b>${esc(bank)}</b> · 存款日息 ${esc(ratePercent(currency.savingsRatePerDay))} · 欠款日息 ${esc(ratePercent(currency.debtRatePerDay))} · 借款上限 ${currency.loanLimit===undefined||currency.loanLimit===null?'暂无':fmtAmount(currency.loanLimit)} 币</p>`;
  const overview=`<section class="econOverview" aria-label="${esc(curName)}总览">
    <div class="econHero">
      <div class="econHeroIcon">${coinIcon(28)}</div>
      <div class="econHeroText">
        <span class="econHeroLabel">${esc(curName)} · 居民钱包合计</span>
        <strong>${fmtAmount(e?.totalMoney)}</strong>
      </div>
    </div>
    <div class="econStats">
      ${stat('居民平均',e?.avgMoney)}
      ${stat('银行存款合计',nonNegativeOrUndefined(e?.residentSavings),'savings')}
      ${stat('欠款合计',nonNegativeOrUndefined(e?.residentDebt),'debt')}
      ${stat('累计收入',e?.totalEarned,'income')}
      ${stat('累计支出',e?.totalSpent,'expense')}
      <div class="econStat"><span>公司数</span><b>${fmtAmount(companies.length)}<small> 家</small></b></div>
      <div class="econStat"><span>交易数</span><b>${txCount===null?'暂无':`${fmtAmount(txCount)}<small> 条</small>`}</b></div>
    </div>
    ${bankNote}
  </section>`;

  const residentRows=residentsByMoney().map(r=>{
    const companyTxt=r.company?`${r.company.name} · ${r.company.type}`:`目标：${r.companyAmbition||'开一家自己的公司'}`;
    const w=walletValues(r);
    return `<button type="button" class="econResident" data-econ-resident="${esc(r.id)}" title="查看 ${esc(r.name||'居民')} 的档案">
      <span class="econResName">${esc(r.name||'居民')}</span>
      <span class="econResJob">${esc(jobText(r))} · ${esc(companyTxt)}</span>
      <span class="econResWalletGrid">
        <span class="walletCell cash"><em>现金</em><b>${coinIcon(10)} ${fmtAmount(w.cash)}</b></span>
        <span class="walletCell savings"><em>存款</em><b>${w.savings>0?`存 ${fmtAmount(w.savings)}`:'—'}</b></span>
        <span class="walletCell debt${w.debt>0?' on':''}"><em>欠款</em><b>${w.debt>0?`欠 ${fmtAmount(w.debt)}`:'—'}</b></span>
      </span>
    </button>`;
  }).join('');
  const residentsHtml=`<details class="econSection" data-econ-details="residents">
    <summary class="econSectionHead"><h3>居民钱包</h3><span class="soft">按综合余额从高到低</span></summary>
    ${residentRows?`<div class="econResidentList">${residentRows}</div>`:'<p class="emptyNote">镇上还没有居民。</p>'}
  </details>`;

  const recent=sortedTransactions().slice(0,30);
  const ledgerHtml=`<details class="econSection" data-econ-details="ledger">
    <summary class="econSectionHead"><h3>最近交易账本</h3><span class="soft">${txs.length?`最近 ${Math.min(txs.length,30)} 条`:'实时'}</span></summary>
    ${recent.length?`<div class="txList">${recent.map(tx=>txRowHtml(tx)).join('')}</div>`:'<p class="emptyNote">还没有交易</p>'}
  </details>`;

  const rankedCompanies=[...companies].sort((a,b)=>(Number(b.totalRevenue)||0)-(Number(a.totalRevenue)||0)||(Number(b.reputation)||0)-(Number(a.reputation)||0));
  const companyRows=rankedCompanies.map((c,i)=>`<div class="econCompany${i===0?' top':''}">
    <span class="econResName"><span class="companyRank">#${i+1}</span> ${esc(c.name||'未命名公司')} <small class="soft">${esc(c.ownerName||'')}</small></span>
    <span class="econResJob">${esc(c.type||'公司')} · ${esc(c.product||'')} · ${coinIcon(10)}${fmtAmount(c.price)}/单 · ${esc(c.locationName||'')}</span>
    <span class="companyMeta" title="股东：${esc((c.investors||[]).map(x=>x.name).filter(Boolean).join('、')||'暂无')}">客户 ${fmtAmount(c.customers||0)} · 口碑 ${fmtAmount(c.reputation)} · 等级 ${fmtAmount(c.level)} · 分店 ${fmtAmount((c.branches||[]).length)} · 股东 ${fmtAmount((c.investors||[]).length)}${c.promoActive?` · 推广 +${Math.round((Number(c.promoBoost)||0)*100)}%`:''} · 成交 ${fmtAmount(c.totalSales)} 单 · 营收 ${coinIcon(10)}${fmtAmount(c.totalRevenue)}</span>
  </div>`).join('');
  const companiesHtml=`<details class="econSection" data-econ-details="companies">
    <summary class="econSectionHead"><h3>小镇公司榜</h3><span class="soft">${companies.length?`按营收排序 · ${companies.length} 家在运营`:'居民可以直接开公司'}</span></summary>
    ${companyRows?`<div class="econResidentList">${companyRows}</div>`:'<p class="emptyNote">还没有公司。居民们正在盘算自己的创业方向。</p>'}
  </details>`;

  const stockRows=stockMarket.map(s=>`<div class="econCompany">
    <span class="econResName">${esc(s.companyName||'未命名公司')} <small class="soft">${esc(s.ownerName||'')}</small></span>
    <span class="econResJob">股价 <b>${coinIcon(10)}${fmtAmount(s.price)}</b> / 股</span>
  </div>`).join('');
  const stocksHtml=`<details class="econSection" data-econ-details="stocks">
    <summary class="econSectionHead"><h3>纯纯股市</h3><span class="soft">股价随口碑、等级、累计营收和成交涨跌</span></summary>
    ${stockRows?`<div class="econResidentList">${stockRows}</div>`:'<p class="emptyNote">还没有可交易的股票。</p>'}
  </details>`;

  return `${notice}${overview}${companiesHtml}${companyIncomeHtml(rankedCompanies)}${stocksHtml}${residentsHtml}${ledgerHtml}`;
}

const REL_LINE_TYPES=[
  {cls:'intimate',label:'恋人 / 配偶 / 家人',color:'#b65c75'},
  {cls:'friend',label:'好朋友 / 朋友',color:'#5b8f7a'},
  {cls:'crush',label:'心动',color:'#d78ca5'},
  {cls:'acquaintance',label:'刚认识 / 室友 / 邻居 / 普通朋友',color:'#9aa9a0'},
  {cls:'awkward',label:'尴尬 / 疏远',color:'#8d8a86'}
];
const relationLineType=label=>{
  const s=String(label||'');
  if(['恋人','配偶','家人'].includes(s))return REL_LINE_TYPES[0];
  if(['好朋友','朋友'].includes(s))return REL_LINE_TYPES[1];
  if(s==='心动')return REL_LINE_TYPES[2];
  if(['尴尬','疏远'].includes(s))return REL_LINE_TYPES[4];
  return REL_LINE_TYPES[3];
};
function renderNetwork(){
  const box=$('networkGraph');
  if(!box||!state)return;
  const townDefs=[{id:'chun',name:'纯纯镇'},...(state.world?.towns||[]).filter(t=>t&&t.id!=='chun').map(t=>({id:t.id,name:t.name}))];
  if(!['all',...townDefs.map(t=>t.id)].includes(networkTown))networkTown='all';
  const adults=state.residents.filter(r=>!r.isChild);
  const list=adults.filter(r=>networkTown==='all'||(r.townId||'chun')===networkTown);
  if(!list.length){box.innerHTML='<p class="emptyNote">这里的成年居民还没有形成关系网络。</p>';box.onclick=null;box.onkeydown=null;return}
  if(networkFocusId&&!list.some(r=>r.id===networkFocusId))networkFocusId='';
  // 全屏时画面铺满整个页面：按窗口尺寸重新铺开节点，而不是把一个 352×300 的小图放大。
  const fs=!!document.fullscreenElement&&document.fullscreenElement.id==='networkPane';
  const W=fs?Math.max(900,Math.round(window.innerWidth)):352;
  const H=fs?Math.max(560,Math.round(window.innerHeight)):300;
  const nodeR=fs?Math.max(24,Math.round(Math.min(W,H)*0.032)):19;
  const mainList=list.filter(r=>(r.townId||'chun')!=='xing');
  const starList=list.filter(r=>r.townId==='xing');
  const twoClusters=networkTown==='all'&&mainList.length>0&&starList.length>0;
  const pos=new Map();
  const put=(arr,cx,cy,rx,ry)=>{arr.forEach((r,i)=>{const a=-Math.PI/2+(Math.PI*2*i)/arr.length;pos.set(r.id,{x:cx+Math.cos(a)*rx,y:cy+Math.sin(a)*ry})})};
  let clusterLabels='';
  if(fs){
    const topPad=Math.max(120,Math.round(H*0.14)),botPad=Math.max(80,Math.round(H*0.09));
    const usableH=H-topPad-botPad;
    const cy=topPad+usableH*0.48;
    if(twoClusters){
      const mcx=W*0.31,scx=W*0.72,mrx=W*0.17,mry=usableH*0.36,srx=W*0.10,sry=usableH*0.26;
      put(mainList,mcx,cy,mrx,mry);put(starList,scx,cy,srx,sry);
      clusterLabels=`<text class="netClusterLabel" x="${mcx.toFixed(0)}" y="${(cy-mry-nodeR-16).toFixed(0)}" text-anchor="middle">纯纯镇</text><text class="netClusterLabel" x="${scx.toFixed(0)}" y="${(cy-sry-nodeR-16).toFixed(0)}" text-anchor="middle">星港镇</text>`;
    }else{
      const rx=W*0.31,ry=usableH*0.38;
      list.forEach((r,i)=>{const a=-Math.PI/2+(Math.PI*2*i)/list.length;const cx=W/2;pos.set(r.id,{x:cx+Math.cos(a)*rx,y:cy+Math.sin(a)*ry})});
    }
  }else if(twoClusters){
    // 两镇同图：左边一团纯纯镇，右边一团星港镇，跨镇关系从中间穿过。
    put(mainList,86,168,80,66);
    put(starList,268,168,48,40);
    clusterLabels='<text class="netClusterLabel" x="86" y="74" text-anchor="middle">纯纯镇</text><text class="netClusterLabel" x="268" y="74" text-anchor="middle">星港镇</text>';
  }else{
    const cx=W/2,cy=H/2,radius=Math.min(100,H/2-52);
    list.forEach((r,i)=>{const a=-Math.PI/2+(Math.PI*2*i)/list.length;pos.set(r.id,{x:cx+Math.cos(a)*radius,y:cy+Math.sin(a)*radius})});
  }
  const isClose=rel=>!!rel&&(['朋友','好朋友','心动','恋人','配偶','家人'].includes(rel.label)||(rel.affinity||0)>=20);
  const edges=[];
  for(const a of list){
    for(const b of list){
      if(a.id===b.id)continue;
      const rel=a.relations?.[b.id];
      if(!rel)continue;
      const label=rel.label||'室友';
      edges.push({a,b,rel,label,line:relationLineType(label),close:isClose(rel)});
    }
  }
  const edgeKey=(from,to)=>`${from}>${to}`;
  const edgeSet=new Set(edges.map(e=>edgeKey(e.a.id,e.b.id)));
  const closeEdgeSet=new Set(edges.filter(e=>e.close).map(e=>edgeKey(e.a.id,e.b.id)));
  // A one-way close tie is drawn as one arrow: drop the weak reverse record for
  // that pair (the focus detail still lists both directions).
  const drawnEdges=edges.filter(e=>e.close||!closeEdgeSet.has(edgeKey(e.b.id,e.a.id)));
  const svgEdges=drawnEdges.map(e=>{
    const A=pos.get(e.a.id),B=pos.get(e.b.id);
    const dx=B.x-A.x,dy=B.y-A.y,len=Math.hypot(dx,dy)||1;
    const ux=dx/len,uy=dy/len;
    const r=nodeR;
    const sx=A.x+ux*r,sy=A.y+uy*r,ex=B.x-ux*r,ey=B.y-uy*r;
    const mutual=edgeSet.has(edgeKey(e.b.id,e.a.id));
    const mutualClose=e.close&&closeEdgeSet.has(edgeKey(e.b.id,e.a.id));
    const sign=e.a.id<e.b.id?1:-1;
    const bend=(mutual?14:5)*sign;
    const mx=(sx+ex)/2-uy*bend,my=(sy+ey)/2+ux*bend;
    const focus=!!networkFocusId&&(e.a.id===networkFocusId||e.b.id===networkFocusId);
    const dim=!!networkFocusId&&!focus;
    return `<path class="netEdge ${e.line.cls}${mutualClose?' mutual':''}${focus?' focus':''}${dim?' dim':''}" data-rel-label="${esc(e.label)}" d="M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}" marker-end="url(#netArrow-${e.line.cls})"/>`;
  }).join('');
  const markers=REL_LINE_TYPES.map(t=>`<marker id="netArrow-${t.cls}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="${t.color}"/></marker>`).join('');
  const connected=new Set();
  for(const e of drawnEdges){if(!networkFocusId||e.a.id===networkFocusId||e.b.id===networkFocusId){connected.add(e.a.id);connected.add(e.b.id)}}
  const nodes=list.map(r=>{
    const p=pos.get(r.id);
    const focus=r.id===networkFocusId;
    const dim=!!networkFocusId&&!focus&&!connected.has(r.id);
    return `<g class="netNode${focus?' focus':''}${dim?' dim':''}" data-net-focus="${esc(r.id)}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(r.name)}：聚焦关系">
      ${focus?'<circle class="netHalo" r="'+(nodeR+7)+'"/>':''}
      <circle r="${nodeR}"/><text y="${Math.round(nodeR*0.22)}">${esc(r.name.slice(0,fs?6:3))}</text>
    </g>`;
  }).join('');
  const involved=new Set(edges.filter(e=>e.close).flatMap(e=>[e.a.id,e.b.id]));
  const isolated=list.filter(r=>!involved.has(r.id));
  const townTabs=townDefs.length>1?`<div class="netTownTabs"><span class="netFocusLabel">城镇</span>${[{id:'all',name:'全部'},...townDefs].map(t=>`<button type="button" class="netChip${networkTown===t.id?' on':''}" data-net-town="${t.id}">${t.name}</button>`).join('')}</div>`:'';
  const chips=`<div class="netFocusChips"><span class="netFocusLabel">聚焦</span><button type="button" class="netChip${!networkFocusId?' on':''}" data-net-focus="">全部</button>${list.map(r=>`<button type="button" class="netChip${networkFocusId===r.id?' on':''}" data-net-focus="${esc(r.id)}">${esc(r.name)}</button>`).join('')}</div>`;
  const focus=list.find(r=>r.id===networkFocusId)||null;
  let detail='';
  if(focus){
    const relRows=[];
    for(const other of list){
      if(other.id===focus.id)continue;
      const out=focus.relations?.[other.id];
      const back=other.relations?.[focus.id];
      if(!out&&!back)continue;
      const outClose=isClose(out),backClose=isClose(back);
      const mutual=outClose&&backClose;
      const dir=mutual?{text:'双向',cls:'both'}:outClose!==backClose?{text:'单向',cls:'one'}:{text:'未亲近',cls:'none'};
      relRows.push(`<div class="netRelCard">
        <div class="netRelHead"><b>${esc(focus.name)} ↔ ${esc(other.name)}</b><span class="netDir ${dir.cls}">${dir.text}</span></div>
        ${out?`<div class="netRelLine"><span class="netRelWho">${esc(focus.name)} → ${esc(other.name)}</span><span class="netTag">${esc(out.label||'室友')}</span><span class="netScore">好感 ${Math.round(out.affinity||0)} · 信任 ${Math.round(out.trust??10)}</span></div>`:''}
        ${back?`<div class="netRelLine"><span class="netRelWho">${esc(other.name)} → ${esc(focus.name)}</span><span class="netTag">${esc(back.label||'室友')}</span><span class="netScore">好感 ${Math.round(back.affinity||0)} · 信任 ${Math.round(back.trust??10)}</span></div>`:''}
      </div>`);
    }
    detail=`<div class="netDetail">
      <div class="netDetailHead"><div><b>${esc(focus.name)}</b> ${staffBadge(focus)} <span class="soft">${esc(jobText(focus))} · ${esc(chatPlace(focus))}</span></div><button type="button" class="small net-profile" data-net-profile="${esc(focus.id)}">查看档案</button></div>
      <div class="netRelList">${relRows.length?relRows.join(''):'<p class="emptyNote">还没有记录和其他居民的关系。</p>'}</div>
    </div>`;
  }else{
    detail='<p class="netHint">点击上方居民或图中的节点，聚焦 TA 的有向关系；点击「查看档案」可打开居民档案。</p>';
  }
  box.innerHTML=`${townTabs}${chips}
    <div class="networkZoomStage" style="transform:scale(${networkZoom})">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="居民关系网络">
        <defs>${markers}</defs>
        ${clusterLabels}${svgEdges}${nodes}
      </svg>
    </div>
    <div class="netLegend">
      ${REL_LINE_TYPES.map(t=>`<span class="netLegendItem"><i class="netLegendLine ${t.cls}"></i>${esc(t.label)}</span>`).join('')}
      <span class="netLegendNote">箭头由 A 指向 B；双向亲近为两条相反箭头 · ${drawnEdges.length} 条有向关系 · ${list.length} 位成年居民</span>
    </div>
    <div class="netIsolated"><span class="netIsolatedLabel">孤立者</span>${isolated.length?isolated.map(r=>`<button type="button" class="netPersonChip${networkFocusId===r.id?' on':''}" data-net-focus="${esc(r.id)}">${esc(r.name)}</button>`).join(''):'<span class="soft">暂无孤立者</span>'}</div>
    ${detail}`;
  box.onclick=e=>{
    const townBtn=e.target.closest('[data-net-town]');
    if(townBtn){networkTown=townBtn.dataset.netTown||'all';networkFocusId='';renderNetwork();return}
    const focusBtn=e.target.closest('[data-net-focus]');
    if(focusBtn){networkFocusId=focusBtn.dataset.netFocus||'';renderNetwork();return}
    const profile=e.target.closest('[data-net-profile]');
    if(profile){openResident(profile.dataset.netProfile);return}
  };
  box.onkeydown=e=>{
    if(e.key!=='Enter'&&e.key!==' ')return;
    const node=e.target.closest('[data-net-focus]');
    if(!node)return;
    e.preventDefault();
    networkFocusId=node.dataset.netFocus||'';renderNetwork();
  };
  if(!networkControlsBound){
    networkControlsBound=true;
    document.addEventListener('fullscreenchange',()=>{if(state&&$('networkPane')&&!$('networkPane').hidden)renderNetwork()});
    const setZoom=v=>{networkZoom=Math.max(0.6,Math.min(3,Math.round(v*10)/10));renderNetwork()};
    $('netZoomOut')?.addEventListener('click',()=>setZoom(networkZoom-0.2));
    $('netZoomIn')?.addEventListener('click',()=>setZoom(networkZoom+0.2));
    $('netZoomReset')?.addEventListener('click',()=>{networkZoom=1;renderNetwork()});
    $('netFull')?.addEventListener('click',()=>{const pane=$('networkPane');if(!pane)return;if(document.fullscreenElement)document.exitFullscreen();else if(pane.requestFullscreen)pane.requestFullscreen();});
    box.addEventListener('wheel',e=>{if(!e.ctrlKey&&Math.abs(e.deltaY)<2)return;e.preventDefault();setZoom(networkZoom+(e.deltaY<0?0.2:-0.2))},{passive:false});
  }
}

/* ---------------- building interiors ---------------- */
function openInterior(locationId,floor=0,companyId=''){
  if(!state)return;
  const companies=(state.world?.companies||[]).filter(c=>c.status!=='closed'&&(c.locationId||'')===locationId).sort((a,b)=>(Number(b.totalRevenue)||0)-(Number(a.totalRevenue)||0));
  const chosenCompany=companyId||companies[0]?.id||'';
  const plan=interiorFor(state.world,locationId,chosenCompany);
  if(!plan){toast('这里没有可进入的室内平面图。');return}
  const floorIndex=Math.max(0,Math.min(plan.floors.length-1,floor));
  interiorView={id:locationId,floor:floorIndex,companyId:chosenCompany};
  interiorObjectState=new Map();
  interiorUseNote='';
  interiorSig='';
  if(!$('interiorDialog').open)$('interiorDialog').showModal();
  renderInterior();
}
function interiorFloorFallbackSpots(count,spots){
  const out=[...(spots||[])];
  if(!out.length)out.push({x:120,y:540},{x:880,y:540},{x:500,y:540});
  let k=0;
  while(out.length<count&&k<200){
    const col=k%10,row=Math.floor(k/10);
    out.push({x:80+col*94,y:560-row*70});
    k++;
  }
  return out;
}
function renderInterior(){
  if(!state||!interiorView.id)return;
  const plan=interiorFor(state.world,interiorView.id,interiorView.companyId);
  if(!plan){$('interiorDialog').close();return}
  const body=$('interiorBody');
  const prevScroll=body?.scrollTop||0;
  const floorIndex=Math.max(0,Math.min(plan.floors.length-1,interiorView.floor));
  interiorView.floor=floorIndex;
  const floor=plan.floors[floorIndex];
  const inside=state.residents.filter(r=>r.location===plan.id&&!r.moving);
  const staff=(state.world?.staffing||[]).find(s=>s.locationId===plan.id)||null;
  const sig=JSON.stringify([interiorView.companyId,plan.id,plan.name,plan.subtitle,floorIndex,inside.map(r=>[r.id,r.name,r.job,r.appearance]),staff?[staff.managerId,staff.managerName,staff.managerTitle,(staff.employees||[]).map(e=>e.id),staff.employeeTitle]:null]);
  if(sig===interiorSig)return;
  interiorSig=sig;
  const counts=plan.floors.map((_,i)=>inside.filter(r=>residentFloorIndex(r,plan)===i).length);
  $('interiorTitle').textContent=plan.name;
  $('interiorSub').textContent=`${plan.subtitle||'纯纯镇建筑'} · 共 ${plan.floors.length} 层 · 室内 ${inside.length} 位镇民`;
  const staffEl=$('interiorStaff');
  if(staffEl){
    if(staff){
      const manager=staff.managerName?`${staff.managerName}（${staff.managerTitle||'负责人'}）`:'暂无';
      const employees=(staff.employees||[]).length?staff.employees.map(e=>`${e.name}（${staff.employeeTitle||'成员'}）`).join('、'):'暂无';
      staffEl.textContent=`负责人：${manager} · 成员：${employees}`;
      staffEl.hidden=false;
    }else{staffEl.textContent='';staffEl.hidden=true;}
  }
  const locationCompanies=(state.world?.companies||[]).filter(c=>c.status!=='closed'&&(c.locationId||'home')===plan.id);
  const signsEl=$('interiorSigns');
  if(signsEl){
    signsEl.hidden=!locationCompanies.length;
    signsEl.innerHTML=locationCompanies.length
      ?`<span class="interiorSignsLead">门口招牌</span>${locationCompanies.map(c=>`<span class="interiorSignBadge"><b>${esc(c.sign?.text||c.name)}</b><small>${esc(c.ownerName||'')}</small></span>`).join('')}`
      :'';
  }
  const companyTabsEl=$('interiorCompanyTabs');
  if(companyTabsEl){
    companyTabsEl.hidden=!locationCompanies.length;
    companyTabsEl.innerHTML=locationCompanies.length?`<span class="interiorCompanyLead">公司办公室</span>${locationCompanies.map(c=>`<button type="button" class="interiorCompanyTab${interiorView.companyId===c.id?' on':''}" data-interior-company="${esc(c.id)}">${esc(c.name)}</button>`).join('')}`:'';
  }
  $('interiorFloorTabs').innerHTML=plan.floors.map((f,i)=>`<button type="button" data-interior-floor="${i}" class="${i===floorIndex?'on':''}" role="tab" aria-selected="${i===floorIndex}">${esc(f.name||((i+1)+'F'))}${f.label?` · ${esc(f.label)}`:''}<small>${counts[i]} 人</small></button>`).join('');
  const floorResidents=inside.filter(r=>residentFloorIndex(r,plan)===floorIndex);
  const spots=interiorFloorFallbackSpots(floorResidents.length,interiorFloorSpots(plan,floorIndex));
  const svg=interiorFloorSvg(plan,floorIndex);
  const actorsHtml=floorResidents.map((r,i)=>{
    const s=spots[i]||{x:500,y:540};
    const style=`left:${(s.x/FLOOR_WIDTH*100).toFixed(2)}%;top:${(s.y/FLOOR_HEIGHT*100).toFixed(2)}%`;
    const fx=actionEmoji(r);
    return `<button type="button" class="interiorActor${fx?' hasFx':''}" data-interior-resident="${esc(r.id)}" data-act="${esc(String(r.activity||'').replace(/[^a-z]/g,'')||'idle')}" style="${style}" title="${esc(r.name)} · ${esc(r.job||r.identity||'镇民')} · ${esc(r.action||'')} · 点击查看档案"><span class="intName">${esc(r.name)}</span><span class="intFx" aria-hidden="true">${fx}</span><span class="intSprite">${avatarSvg(r.appearance,{label:r.name})}</span><span class="intJob">${esc(r.job||r.identity||'镇民')}</span></button>`;
  }).join('');
  const emptyNote=floorResidents.length?'':'<p class="interiorEmpty">这一层现在没有人。镇民可能在别层、户外，或正在路上。</p>';
  const hint=`<div class="interiorHint">${uiIconSvg('eye')} 点击物件即可互动（灯、电视、咖啡、绿植等） · 用户互动会被屋里居民记住，也会拉近和用户的关系；用户不能直接控制镇民</div>`;
  $('interiorBody').innerHTML=`
    ${hint}
    <div class="interiorStage">
      ${svg}
      <div class="interiorActors">${actorsHtml}</div>
    </div>
    <p class="interiorUseNote" id="interiorUseNote" hidden></p>
    ${emptyNote}
    <p class="interiorNote">${floor.rooms?.length?`本层设施：${floor.rooms.map(room=>`${room.name}（${(room.facilities||[]).map(f=>f.name).join('、')}）`).join('；')}。`:'点击人物查看档案。'}镇民进入建筑后会从大地图消失，在这里继续生活。点击物件可以和屋里居民产生互动；用户不能直接控制镇民，但你的来访会被他们记住。</p>`;
  applyInteriorLocalState();
  if(body)body.scrollTop=prevScroll;
}
function syncInteriorUseNote(){
  const note=$('interiorUseNote');
  if(!note)return;
  note.hidden=!interiorUseNote;
  if(interiorUseNote)note.innerHTML=interiorUseNote;
}
function applyInteriorLocalState(){
  const floorIndex=interiorView.floor;
  document.querySelectorAll('#interiorBody [data-object-id]').forEach(el=>{
    const key=`${interiorView.id}:${floorIndex}:${el.getAttribute('data-object-id')}`;
    if(interiorObjectState.get(key))el.setAttribute('data-active','1');
    else el.removeAttribute('data-active');
  });
  syncInteriorUseNote();
}
const INTERIOR_FX_LABEL={
  light:['打开','关掉'],tv:['打开','关掉'],screen:['打开','关掉'],fire:['生火','熄火'],
  water:['放水','关水'],music:['播放','停止'],fridge:['打开','关上'],plant:['浇了水','放回去'],
  clock:['上了发条','停下'],bed:['躺下','起来'],seat:['坐下','站起'],steam:['打开','关掉'],ambient:['把玩一下','放回去']
};
function interiorObjectLabel(obj,on){
  const pair=INTERIOR_FX_LABEL[obj.fx]||['使用','放回去'];
  return on?pair[0]:pair[1];
}
function spawnInteriorSpark(x,y){
  const stage=document.querySelector('#interiorBody .interiorStage');
  if(!stage)return;
  const s=document.createElement('span');
  s.className='intSpark';
  s.style.left=`${(x/FLOOR_WIDTH*100).toFixed(2)}%`;
  s.style.top=`${(y/FLOOR_HEIGHT*100).toFixed(2)}%`;
  stage.appendChild(s);
  setTimeout(()=>s.remove(),680);
}
function interactInteriorObject(id){
  if(!state)return false;
  const plan=interiorFor(state.world,interiorView.id,interiorView.companyId);
  if(!plan)return false;
  const obj=(interiorFloorObjects(plan,interiorView.floor)||[]).find(o=>o.id===id);
  if(!obj)return false;
  const key=`${interiorView.id}:${interiorView.floor}:${obj.id}`;
  const on=!interiorObjectState.get(key);
  if(on)interiorObjectState.set(key,true);else interiorObjectState.delete(key);
  applyInteriorLocalState();
  interiorUseNote=`<b>${esc(obj.name)}</b>：${interiorObjectLabel(obj,on)}`;
  syncInteriorUseNote();
  if(on)spawnInteriorSpark(obj.x+obj.w/2,obj.y+obj.h/2);
  const locId=interiorView.id,floor=interiorView.floor;
  // 互动会真正传到服务端：屋里的人会收到需求/关系/记忆变化，并在动态里留下一条用户来访记录。
  request('/api/interior/interact','POST',{locationId:locId,floor,objectId:obj.id,on,companyId:interiorView.companyId}).then(res=>{
    if(!interiorView.id||interiorView.id!==locId)return;
    if(res?.message){interiorUseNote=`<b>${esc(obj.name)}</b>：${esc(res.message)}`;syncInteriorUseNote();}
    if(res?.changed)void refreshState(true);
  }).catch(()=>{});
  return true;
}
function bindInteriorEvents(){
  $('interiorCompanyTabs')?.addEventListener('click',e=>{
    const b=e.target.closest('[data-interior-company]');if(!b)return;
    interiorView.companyId=b.dataset.interiorCompany;interiorView.floor=0;interiorObjectState=new Map();interiorUseNote='';interiorSig='';
    renderInterior();$('interiorBody').scrollTop=0;
  });
  $('interiorFloorTabs').addEventListener('click',e=>{
    const b=e.target.closest('[data-interior-floor]');if(!b)return;
    const plan=interiorFor(state.world,interiorView.id,interiorView.companyId);
    const next=Math.max(0,Math.min((plan?.floors.length||1)-1,Number(b.dataset.interiorFloor)||0));
    interiorView.floor=next;interiorUseNote='';
    interiorSig='';renderInterior();
    $('interiorBody').scrollTop=0;
  });
  $('interiorBody').addEventListener('click',e=>{
    const objectButton=e.target.closest('[data-object-id]');
    if(objectButton){interactInteriorObject(objectButton.dataset.objectId);return}
    const residentButton=e.target.closest('[data-interior-resident]');
    if(residentButton){openResident(residentButton.dataset.interiorResident);return}
  });
  // Objects are SVG groups with role=button; Enter/Space toggles the focused one.
  $('interiorBody').addEventListener('keydown',e=>{
    if(e.key!=='Enter'&&e.key!==' ')return;
    const objectButton=e.target.closest?.('[data-object-id]');
    if(!objectButton)return;
    e.preventDefault();
    interactInteriorObject(objectButton.dataset.objectId);
  });
  $('interiorDialog').addEventListener('close',()=>{
    interiorObjectState=new Map();interiorUseNote='';
    interiorView={id:'',floor:0,companyId:''};interiorSig='';
  });
}

/* ---------------- resident detail ---------------- */
function openResident(id){
  const r=resident(id);
  if(!r)return;
  selectedId=id;lastRdSig='';
  renderResidentDialog(true);
  if(!$('residentDialog').open)$('residentDialog').showModal();
  if($('residentsPane'))renderResidents();
  paintActors();
}
function relationBlock(r,other,reverse){
  const rel=r.relations?.[other.id]||{label:'室友',affinity:0,trust:10};
  const reverseRel=other.relations?.[r.id]||{label:'室友',affinity:0,trust:10};
  return `<div class="relItem">
    <div class="relTop"><b>${esc(other.name)}</b><span class="tag">${esc(rel.label||'室友')}</span></div>
    <div class="relMeter aff"><span>好感 ${Math.round(rel.affinity||0)}</span><div class="needTrack"><div class="needFill" style="width:${Math.max(0,Math.min(100,(Number(rel.affinity)||0)+100)/2)}%"></div></div></div>
    <div class="relMeter trust"><span>信任 ${Math.round(rel.trust||10)}</span><div class="needTrack"><div class="needFill" style="width:${Math.max(0,Math.min(100,Number(rel.trust)||0))}%"></div></div></div>
    <div class="relBack">${esc(other.name)}→${esc(r.name)}：${esc(reverseRel.label||'室友')}，好感 ${Math.round(reverseRel.affinity||0)}</div>
  </div>`;
}
function renderResidentDialog(force=false){
  const r=resident(selectedId);
  if(!r){$('residentDialog').close();selectedId='';return}
  $('rdName').textContent=r.name;
  const relatedTx=residentTransactions(r.id,5);
  const roles=residentStaffRoles(r);
  const sig=JSON.stringify([r,selectedId,relatedTx,roles]);
  if(!force&&sig===lastRdSig)return;
  lastRdSig=sig;
  const body=$('rdBody');const top=body.scrollTop;
  const status=statusOf(r);
  const at=r.moving?`${loc(r.moving.from)?.name||''} → ${loc(r.moving.to)?.name||''}`:loc(r.location)?.name||'';
  const others=state.residents.filter(o=>o.id!==r.id);
  const memories=[...(r.memories||[])].reverse().slice(0,26);
  const diaries=[...(r.diary||[])].reverse().slice(0,6);
  const rels=others.map(o=>relationBlock(r,o)).join('');
  const canEdit=r.canEdit;
  const canChat=r.canChat!==false&&!r.isChild;
  const ownerLabel=r.aiManaged?'星港镇 · AI 完全自治居民':(r.isChild?'镇上的孩子':(r.ownerId==='town'?'纯纯镇 · 自主居民':(r.owned?'我的角色':(r.ownerName||'其他居民'))));
  const family=(state.world?.families||[]).find(f=>(f.partners||[]).includes(r.id));
  const spouse=family?state.residents.find(x=>x.id!==r.id&&family.partners.includes(x.id)):null;
  const kids=family?((family.children||[]).map(c=>state.residents.find(x=>x.id===c.id)||c).filter(Boolean)):[];
  const routineHtml=(r.routine||[]).map(b=>`<div class="routineRow"><b>${pad(Math.floor(b.start/60))}:${pad(b.start%60)}–${pad(Math.floor(b.end/60))}:${pad(b.end%60)}</b><span>${esc(b.label)} · ${esc(loc(b.place)?.name||b.place)}</span></div>`).join('');
  const selfHtml=(r.selfChanges||[]).map(c=>`<div class="selfChange"><b>${esc(c.kind==='goal'?'目标':c.kind==='personality'?'性格':c.kind==='speaking'?'说话方式':'变化')}</b> · ${c.by==='自我整理'?'自己整理':`与${esc(c.by||'别人')}聊过后`}<br>${esc(c.to)}</div>`).join('');
  const company=r.company||null;
  const companyPromoOn=!!company&&Number(company.promoUntil)>Number(state.world.clock);
  const companyLine=company?`${company.name} · ${company.type} · ${coinIcon(11)}${fmtAmount(company.price)}/单 · 口碑 ${fmtAmount(company.reputation)} · 分店 ${fmtAmount((company.branches||[]).length)} · 股东 ${fmtAmount((company.investors||[]).length)}${companyPromoOn?` · 推广 +${Math.round((Number(company.promoBoost)||0)*100)}%`:''}`:`还没有公司 · 创业想法：${r.companyAmbition||'开一家自己的公司'}`;
  const mainline=r.mainline||{};
  const roleText=roles.length?roles.map(x=>`${x.label} · ${x.locationName}（${x.title}）`).join('；'):'暂无空间角色';
  const facility=r.lastFacility||null;
  const wallet=walletValues(r);
  const relatedHtml=relatedTx.length?`<div class="txList">${relatedTx.map(tx=>txRowHtml(tx,{compact:true})).join('')}</div>`:'<p class="emptyNote">暂无相关交易</p>';
  body.innerHTML=`
    <div class="rdTop">
      <div class="rdAvatar">${avatar(r)}</div>
      <div class="rdIntro">
        <div class="rdOwner">${esc(ownerLabel)}${r.isChild?' · 孩子':''}</div>
        <h3>${esc(r.name)}</h3>
        <p class="rdIdentity">${esc(r.job||'镇民')}${r.identity&&r.identity!==r.job?' · '+esc(r.identity):''}${r.age?' · '+esc(r.age)+' 岁':''}</p>
        <p class="rdNow">${statusPill(r)} ${esc(at)}${r.action?' · '+esc(r.action):''}</p>
        <div class="rdChips">
          <span class="tag wallet" title="现金">现金 ${coinIcon(11)} ${fmtAmount(wallet.cash)}</span>
          ${wallet.savings>0?`<span class="tag bank" title="银行存款">存 ${fmtAmount(wallet.savings)}</span>`:''}
          ${wallet.debt>0?`<span class="tag debt" title="欠款">欠 ${fmtAmount(wallet.debt)}</span>`:''}
          <span class="tag forest">心情：${esc(r.mood||'平静')}</span>
          ${(r.interests||[]).slice(0,8).map(i=>`<span class="tag">${esc(i)}</span>`).join('')}
          ${r.growth?.length?`<span class="tag plum">变化：${esc(r.growth.at(-1))}</span>`:''}
        </div>
      </div>
      <div class="rdActions">
        ${canChat?`<button type="button" class="talkBtn" data-rd-action="talk">和TA聊聊</button>`:''}
        ${canEdit?`<button type="button" data-rd-action="edit">编辑设定</button><button type="button" class="danger" data-rd-action="delete">移除</button>`:''}
      </div>
    </div>
    <div class="needGrid">${needBars(r)}</div>
    <div class="rdGrid">
      <section class="rdCard full">
        <h4>此刻心里</h4>
        <blockquote class="quote">${esc(r.thought||(r.status==='error'?('卡住了：'+(r.error||'模型没有回应')):'还没有新的内心独白。'))}</blockquote>
        ${r.lastAction?`<p class="soft">上一件事：${esc(r.lastAction)}</p>`:''}
        ${r.growth?.length?`<p class="soft">最近的成长：${r.growth.map(g=>esc(g)).join('；')}</p>`:''}
      </section>
      <section class="rdCard">
        <h4>性格与目标</h4>
        <p><b>性格：</b>${esc(r.personality||'')}</p>
        <p><b>说话风格：</b>${esc(r.speaking||'')}</p>
        <p><b>近期目标：</b>${esc(r.goal||'')}</p>
        <p><b>不愿轻易告诉别人的心事：</b>${r.secret?esc(r.secret):(canEdit?'（还没有填写）':'（只有本人可见）')}</p>
      </section>
      <section class="rdCard full">
        <h4>公司 · 人物主线</h4>
        <p><b>人物主线：</b>${esc(mainline.identity||r.identity||'镇民')} → ${esc(mainline.job||r.job||'未定')}；核心兴趣：${esc((mainline.interests||r.interests||[]).slice(0,8).join('、')||'未定')}</p>
        <p><b>创业想法：</b>${esc(r.companyAmbition||'开一家自己的公司')}</p>
        ${company?`<p><b>公司：</b>${esc(company.name)}（${esc(company.type)} · ${esc(company.product)} · ${coinIcon(11)}${fmtAmount(company.price)}/单 · 口碑 ${fmtAmount(company.reputation)} · 等级 ${fmtAmount(company.level)} · 分店 ${fmtAmount((company.branches||[]).length)} · 股东 ${fmtAmount((company.investors||[]).length)}${companyPromoOn?` · 推广 +${Math.round((Number(company.promoBoost)||0)*100)}%`:''} · 成交 ${fmtAmount(company.totalSales)} 单 · 累计营收 ${coinIcon(11)}${fmtAmount(company.totalRevenue)}）</p>`:'<p class="soft">还没有自己的公司。等到居民想开公司时，这里会出现 TA 的公司。</p>'}
        ${r.holdings?.length?`<p><b>入股：</b>${r.holdings.map(h=>`${esc(h.companyName)}（${fmtAmount(Math.round(h.stake*1000)/10)}%）`).join('、')}</p>`:''}
        <p class="soft">职业、兴趣、公司类型都被人物主线约束；只能沿主线成长，不能突然转行。股东按持股比例分享公司每日市场营收。</p>
      </section>
      <section class="rdCard">
        <h4>家 · 作息</h4>
        <div class="rdLife">
          <p><b>职业/方向：</b>${esc(r.job||r.identity||'镇民')}</p>
          <p><b>空间角色：</b>${esc(roleText)}</p>
          <p><b>最近使用设施：</b>${facility?`${esc(facility.name||'设施')}（${esc(facility.room||'室内')} · ${esc(facility.label||'使用')}${facilityEffectsText(facility.effects)?` · ${esc(facilityEffectsText(facility.effects))}`:''}）`:'暂无'}</p>
          <p><b>家：</b>${esc(r.homeName||'纯纯公寓')}${r.homeId&&r.homeId!=='home'?'（自己的房子）':'（公寓里的房间）'}</p>
          ${spouse?`<p><b>配偶：</b>${esc(spouse.name)}</p>`:''}
          ${kids.length?`<p><b>孩子：</b>${kids.map(k=>esc(k.name)).join('、')}</p>`:''}
          ${r.isChild?`<p><b>父母：</b>${(r.parents||[]).map(id=>state.residents.find(x=>x.id===id)?.name).filter(Boolean).map(esc).join('、')||'不在这座小镇'}</p>`:''}
          ${r.playerTalks?`<p><b>和用户：</b>聊过 ${r.playerTalks} 次</p>`:''}
          <div class="routineList">${routineHtml||'<span class="soft">暂时没有固定作息。</span>'}</div>
        </div>
      </section>
      <section class="rdCard full">
        <h4>钱包 · 最近交易</h4>
        <div class="rdWalletBar">
          <span class="rdWalletBalance">${coinIcon(18)}<b>${fmtAmount(wallet.cash)}</b><small>现金</small></span>
          <span class="rdWalletBank">
            <span class="rdWalletCell savings"><small>存款</small><b>${wallet.savings>0?`存 ${fmtAmount(wallet.savings)}`:'—'}</b></span>
            <span class="rdWalletCell debt${wallet.debt>0?' on':''}"><small>欠款</small><b>${wallet.debt>0?`欠 ${fmtAmount(wallet.debt)}`:'无欠款'}</b></span>
          </span>
          <span class="soft">${esc(jobText(r))} · ${esc(companyLine)}</span>
        </div>
        ${relatedHtml}
      </section>
      <section class="rdCard full">
        <h4>自我变化</h4>
        ${selfHtml||'<p class="emptyNote">还没有因为谁而改变自己。真正被触动的时候，目标、性格或说话方式会自然变化。</p>'}
      </section>
      <section class="rdCard">
        <h4>关系 · ${others.length} 人</h4>
        <div class="relList">${rels||'<p class="emptyNote">镇上还没有别人。</p>'}</div>
      </section>
      <section class="rdCard full">
        <h4>最近的记忆</h4>
        ${memories.length?`<div class="memoryList">${memories.map(m=>{
          const t=timeParts(m.clock);
          return `<div class="memoryItem"><span class="memoryTime">D${t.day} ${pad(t.hour)}:${pad(t.minute)}</span><span class="memoryText"><span class="memoryKind ${esc(m.kind||'')}">${esc(m.kind==='talk'?'对话':m.kind==='diary'?'日记':m.kind==='reflection'?'回顾':'生活')}</span>${esc(m.text)}</span></div>`;
        }).join('')}</div>`:'<p class="emptyNote">还没有值得记住的事。</p>'}
      </section>
      <section class="rdCard full">
        <h4>日记</h4>
        ${diaries.length?diaries.map(d=>`<div class="diaryItem"><div class="dmeta">D${d.day} · ${clockTime(d.clock)}</div><p>${esc(d.text)}</p></div>`).join(''):'<p class="emptyNote">还没有日记。居民通常会在 22:30 之后写下一段。</p>'}
      </section>
    </div>`;
  body.scrollTop=top;
}
function handleResidentDialogClick(e){
  const action=e.target.closest('[data-rd-action]')?.dataset.rdAction;
  if(!action)return;
  if(action==='talk'){
    const id=selectedId;
    $('residentDialog').close();
    openChat(id);
    return;
  }
  if(action==='edit')openEditor(selectedId);
  if(action==='delete')removeResident(selectedId);
}
async function removeResident(id){
  const r=resident(id);
  if(!r)return;
  if(!confirm(`确定移除「${r.name}」？这会结束 TA 正在进行的对话，历史记录保留。`))return;
  try{
    await request('/api/residents/'+id,'DELETE');
    $('residentDialog').close();selectedId='';
    await refreshState();
    toast('居民已离开小镇。');
  }catch(error){toast(error.message,'err')}
}

/* ---------------- editor ---------------- */
const APPEARANCE_GROUPS=[
  ['肤色','skin','color'],['发型','hair','text'],['发色','hairColor','color'],
  ['上衣','top','text'],['上衣颜色','topColor','color'],['下装','bottom','text'],
  ['下装颜色','bottomColor','color'],['配饰','accessory','text']
];
function renderAppearanceControls(){
  const box=$('appearanceControls');
  const html=APPEARANCE_GROUPS.map(([label,group,type])=>{
    const options=APPEARANCE_OPTIONS[group]||[];
    const buttons=options.map(option=>{
      const chosen=editorAppearance[group]===option.id;
      if(type==='color')return `<button type="button" class="swatch color${chosen?' chosen':''}" data-app-group="${group}" data-app-value="${esc(option.id)}"><i style="background:${esc(option.color)}"></i>${esc(option.name)}</button>`;
      return `<button type="button" class="swatch${chosen?' chosen':''}" data-app-group="${group}" data-app-value="${esc(option.id)}">${esc(option.name)}</button>`;
    }).join('');
    return `<div class="swatchGroup"><div class="swatchLabel">${label}</div><div class="swatchRow">${buttons}</div></div>`;
  }).join('');
  box.innerHTML=`<div class="swatchGroup"><button type="button" class="swatch" data-random-appearance>${uiIconSvg('dice')} 随机搭配</button></div>${html}`;
  $('avatarPreview').innerHTML=avatarSvg(editorAppearance,{label:'角色预览'});
  const draftAvatar=$('draftAvatar');if(draftAvatar)draftAvatar.innerHTML=avatarSvg(editorAppearance,{label:'角色预览'});
}
function openEditor(id='', options={}){
  const existing=id?resident(id):null;
  editorId=id||'';
  editorDraft=null;
  editorAppearance=normalizeAppearance(existing?.appearance||{});
  const form=$('editorForm');
  form.reset();
  form.elements.name.value=existing?.name||'';
  form.elements.age.value=existing?.age||'';
  form.elements.identity.value=existing?.identity||'';
  form.elements.job.value=existing?.job||existing?.identity||'';
  form.elements.personality.value=existing?.personality||'';
  form.elements.interests.value=(existing?.interests||[]).join(', ');
  form.elements.goal.value=existing?.goal||'';
  form.elements.speaking.value=existing?.speaking||'';
  form.elements.secret.value=existing?.secret||'';
  $('editorTitle').textContent=existing?'编辑居民':'创建居民';
  $('editorError').textContent='';
  const createErr=$('createError');if(createErr)createErr.textContent='';
  const hint=$('editorHint');
  if(hint){
    if(existing){hint.hidden=true;hint.textContent='';}
    else{
      const limit=creationLimit();
      hint.hidden=false;
      hint.textContent=limit.reached
        ?`已达到创建上限：每位用户最多创建 ${limit.limit} 位居民（当前 ${limit.owned} 位）。继续提交会被服务端拒绝；你仍可以编辑已有角色。`
        :`当前账号最多可创建 ${limit.limit} 位居民，已创建 ${limit.owned} 位。`;
    }
  }
  const submit=form.querySelector('button[type=submit]');
  if(submit)submit.textContent=existing?'保存修改':'保存居民';
  const aiCreate=$('aiCreate');if(aiCreate)aiCreate.hidden=!!existing;
  const details=$('manualDetails');if(details)details.open=!!existing;
  const ideaEl=$('createIdea');if(ideaEl)ideaEl.value=existing?'':String(options.idea||'');
  const preview=$('createPreview');if(preview){preview.hidden=true;preview.innerHTML='';}
  aiDraftSeq++;aiDraftBusy=false;
  setAiDraftBusy(false);
  renderAppearanceControls();
  if($('editorDialog').open)$('editorDialog').close();
  $('editorDialog').showModal();
  const scroller=document.querySelector('#editorDialog .editorScroll');if(scroller)scroller.scrollTop=0;
  if(!existing&&String(options.idea||'').trim().length>=3)void generateAiDraft();
}
function fillFormFromDraft(draft){
  const form=$('editorForm');if(!form)return;
  form.elements.name.value=draft?.name||'';
  form.elements.age.value=draft?.age??'';
  form.elements.identity.value=draft?.identity||'';
  form.elements.job.value=draft?.job||draft?.identity||'';
  form.elements.personality.value=draft?.personality||'';
  form.elements.interests.value=Array.isArray(draft?.interests)?draft.interests.join(', '):String(draft?.interests||'');
  form.elements.goal.value=draft?.goal||'';
  form.elements.speaking.value=draft?.speaking||'';
  form.elements.secret.value=draft?.secret||'';
  editorAppearance=normalizeAppearance(draft?.appearance||{});
  renderAppearanceControls();
}
function draftFormSnapshot(){
  const form=$('editorForm');
  return {
    name:form.elements.name?.value||'',
    identity:form.elements.identity?.value||'',
    job:form.elements.job?.value||'',
    personality:form.elements.personality?.value||'',
    goal:form.elements.goal?.value||''
  };
}
function syncDraftPreviewFromForm(){
  const preview=$('createPreview');if(!preview||preview.hidden)return;
  const v=draftFormSnapshot();
  const name=$('draftName');if(name)name.textContent=v.name||'未命名';
  const sub=$('draftSub');if(sub)sub.textContent=`身份：${v.identity||'暂无'} · 职业：${v.job||'暂无'}`;
  const personality=$('draftPersonality');if(personality)personality.textContent=v.personality||'暂无';
  const goal=$('draftGoal');if(goal)goal.textContent=v.goal||'暂无';
}
function renderDraftPreview(){
  const preview=$('createPreview');if(!preview)return;
  const v=draftFormSnapshot();
  preview.innerHTML=`<div class="draftCard">
    <div class="draftHead">
      <div class="draftAvatar" id="draftAvatar">${avatarSvg(editorAppearance,{label:'角色预览'})}</div>
      <div class="draftMeta">
        <span class="draftKicker">AI 草稿预览</span>
        <h3 id="draftName">${esc(v.name||'未命名')}</h3>
        <p id="draftSub" class="soft">身份：${esc(v.identity||'暂无')} · 职业：${esc(v.job||'暂无')}</p>
      </div>
    </div>
    <div class="draftBody">
      <div class="draftRow"><span>性格</span><p id="draftPersonality">${esc(v.personality||'暂无')}</p></div>
      <div class="draftRow"><span>近期目标</span><p id="draftGoal">${esc(v.goal||'暂无')}</p></div>
    </div>
    <div class="draftActions">
      <button type="button" class="primary" id="draftCreateBtn">就这样，创建</button>
      <button type="button" class="ghost" id="draftTweakBtn">再改改</button>
    </div>
  </div>`;
  preview.hidden=false;
  syncDraftPreviewFromForm();
  preview.scrollIntoView({block:'nearest'});
}
function setAiDraftBusy(busy){
  aiDraftBusy=!!busy;
  const btn=$('createGenerate');
  if(btn){btn.disabled=!!busy;btn.textContent=busy?'AI 正在生成…':'AI 生成';}
  const idea=$('createIdea');if(idea)idea.disabled=!!busy;
  for(const id of ['draftCreateBtn','draftTweakBtn']){const b=$(id);if(b)b.disabled=!!busy;}
}
async function generateAiDraft(){
  if(aiDraftBusy)return;
  const ideaEl=$('createIdea');
  const idea=String(ideaEl?.value||'').trim();
  const errEl=$('createError');
  if(idea.length<3){toast('先写几句你对这个角色的想法。','err');ideaEl?.focus();return;}
  if(errEl)errEl.textContent='';
  $('editorError').textContent='';
  const seq=++aiDraftSeq;
  setAiDraftBusy(true);
  try{
    const result=await request('/api/residents/ai-draft','POST',{idea});
    if(seq!==aiDraftSeq||!$('editorDialog')?.open)return;
    const draft=result?.draft;
    if(!draft)throw new Error('AI 没有返回草稿，请再试一次。');
    editorDraft=draft;
    fillFormFromDraft(draft);
    renderDraftPreview();
  }catch(error){
    if(seq!==aiDraftSeq)return;
    const message=error.message||'AI 生成失败，请稍后再试。';
    if(errEl)errEl.textContent=message;
    toast(message,'err');
  }finally{
    if(seq===aiDraftSeq)setAiDraftBusy(false);
  }
}
function tweakDraft(){
  const details=$('manualDetails');if(!details)return;
  if(!details.open){
    details.open=true;
    if(editorDraft)fillFormFromDraft(editorDraft);
  }
  syncDraftPreviewFromForm();
  details.scrollIntoView({block:'nearest'});
  const name=$('editorForm').elements.name;
  setTimeout(()=>{if(name){name.focus();name.select?.()}},0);
}
async function createResidentFromDraft(){
  if(editorId||aiDraftBusy)return;
  const form=$('editorForm');
  if(!form)return;
  const details=$('manualDetails');
  const valid=form.checkValidity();
  if(!valid){
    if(details)details.open=true;
    form.reportValidity();
    return;
  }
  const body=editorFormBody();
  const btn=$('draftCreateBtn');
  const tweak=$('draftTweakBtn');
  const manual=form.querySelector('button[type=submit]');
  const label=btn?.textContent||'就这样，创建';
  if(btn){btn.disabled=true;btn.textContent='创建中…';}
  if(tweak)tweak.disabled=true;
  if(manual)manual.disabled=true;
  $('editorError').textContent='';
  try{
    const result=await request('/api/residents','POST',body);
    selectedId=result?.id||'';
    $('editorDialog').close();
    await refreshState();
    toast('新居民搬进了纯纯镇。');
  }catch(error){
    const message=error.message||'创建失败，请稍后再试。';
    $('editorError').textContent=message;
    toast(message,'err');
  }finally{
    if(btn){btn.disabled=false;btn.textContent=label;}
    if(tweak)tweak.disabled=false;
    if(manual)manual.disabled=false;
  }
}
function randomAppearance(){
  const pick=group=>APPEARANCE_OPTIONS[group][Math.floor(Math.random()*APPEARANCE_OPTIONS[group].length)].id;
  editorAppearance=normalizeAppearance({skin:pick('skin'),hair:pick('hair'),hairColor:pick('hairColor'),top:pick('top'),topColor:pick('topColor'),bottom:pick('bottom'),bottomColor:pick('bottomColor'),accessory:pick('accessory')});
  renderAppearanceControls();
}
function handleAppearanceClick(e){
  if(e.target.closest('[data-random-appearance]')){randomAppearance();return}
  const button=e.target.closest('[data-app-group]');
  if(!button)return;
  editorAppearance[button.dataset.appGroup]=button.dataset.appValue;
  renderAppearanceControls();
}
function editorFormBody(){
  const form=$('editorForm');
  const data=Object.fromEntries(new FormData(form));
  return {
    name:data.name,age:data.age?Number(data.age):undefined,identity:data.identity,job:data.job,
    personality:data.personality,interests:data.interests,goal:data.goal,speaking:data.speaking,secret:data.secret,
    appearance:editorAppearance
  };
}
async function submitEditor(e){
  e.preventDefault();
  const form=$('editorForm');
  const body=editorFormBody();
  const button=form.querySelector('button[type=submit]');
  button.disabled=true;$('editorError').textContent='';
  try{
    if(editorId)await request('/api/residents/'+editorId,'PATCH',body);
    else{
      const result=await request('/api/residents','POST',body);
      selectedId=result.id||'';
    }
    $('editorDialog').close();
    await refreshState();
    toast(editorId?'居民设定已更新。':'新居民搬进了纯纯镇。');
  }catch(error){
    $('editorError').textContent=error.message;
    if(!editorId)toast(error.message||'创建失败，请稍后再试。','err');
  }
  finally{button.disabled=false}
}

/* ---------------- feedback ---------------- */
function openFeedback(){
  const form=$('feedbackForm');if(!form)return;
  form.reset();
  const err=$('feedbackError');if(err)err.textContent='';
  const submit=form.querySelector('button[type=submit]');
  if(submit){submit.disabled=false;submit.textContent='提交反馈';}
  if(!$('feedbackDialog').open)$('feedbackDialog').showModal();
  setTimeout(()=>form.elements.text?.focus(),0);
}
async function submitFeedback(e){
  e.preventDefault();
  const form=e.target;
  const text=String(form.elements.text?.value||'').trim();
  const category=String(form.elements.category?.value||'');
  const contact=String(form.elements.contact?.value||'').trim();
  const err=$('feedbackError');
  if(text.length<2){if(err)err.textContent='请写几句反馈内容。';form.elements.text?.focus();return;}
  const btn=form.querySelector('button[type=submit]');
  if(btn){btn.disabled=true;btn.textContent='提交中…';}
  if(err)err.textContent='';
  try{
    await request('/api/feedback','POST',{text,category,contact});
    $('feedbackDialog').close();
    form.reset();
    toast('已收到，谢谢你的反馈');
  }catch(error){
    if(err)err.textContent=error.message||'反馈提交失败，请稍后再试。';
    toast(error.message||'反馈提交失败，请稍后再试。','err');
  }finally{
    if(btn){btn.disabled=false;btn.textContent='提交反馈';}
  }
}

/* ---------------- AI assistant ---------------- */
function assistantScroll(){
  const log=$('assistantLog');if(log)log.scrollTop=log.scrollHeight;
}
function appendAssistantMessage(role,text,extraHtml=''){
  const log=$('assistantLog');if(!log)return null;
  const row=document.createElement('div');row.className=`assistantMsg ${role}`;
  const bubble=document.createElement('div');bubble.className='assistantBubble';
  if(text){const p=document.createElement('p');p.textContent=text;bubble.appendChild(p);}
  if(extraHtml)bubble.insertAdjacentHTML('beforeend',extraHtml);
  row.appendChild(bubble);log.appendChild(row);assistantScroll();return row;
}
function appendAssistantTyping(){
  const row=appendAssistantMessage('bot','');
  const bubble=row?.querySelector('.assistantBubble');
  if(bubble)bubble.innerHTML='<span class="assistantTyping"><i></i><i></i><i></i> 正在想…</span>';
  return row;
}
function setAssistantBusy(busy){
  assistantBusy=!!busy;
  const input=$('assistantInput'),button=$('assistantSend');
  if(input)input.disabled=!!busy;
  if(button){button.disabled=!!busy;button.textContent=busy?'发送中…':'发送';}
  const dialog=$('assistantDialog');
  if(dialog){dialog.classList.toggle('busy',!!busy);dialog.setAttribute('aria-busy',busy?'true':'false');}
}
function resetAssistant(){
  assistantSeq++;
  assistantBusy=false;
  assistantHistory=[];
  const log=$('assistantLog');if(log)log.innerHTML='';
  const input=$('assistantInput');if(input)input.value='';
  const err=$('assistantError');if(err)err.textContent='';
  setAssistantBusy(false);
  if($('assistantDialog')?.open)$('assistantDialog').close();
}
function openAssistant(){
  if(!state)return;
  const dialog=$('assistantDialog');if(!dialog)return;
  const log=$('assistantLog');
  if(log&&!log.childElementCount)appendAssistantMessage('bot','你好，我是纯纯镇的 AI 助手。用大白话说你想做什么，我来帮你办。');
  if(!dialog.open)dialog.showModal();
  assistantScroll();
  setTimeout(()=>$('assistantInput')?.focus(),0);
}
function handleAssistantResult(result,userText){
  const action=String(result?.action||'help');
  const reply=String(result?.reply||'').trim();
  if(reply)assistantHistory.push({role:'assistant',content:reply});
  if(assistantHistory.length>20)assistantHistory=assistantHistory.slice(-20);
  if(action==='create_resident'){
    const idea=String(result.idea||userText||'').trim()||String(userText||'').trim();
    if(reply)appendAssistantMessage('bot',reply);
    if(reply)toast(reply);
    setTimeout(()=>{
      if($('assistantDialog')?.open)$('assistantDialog').close();
      openEditor('',{idea});
    },420);
    return;
  }
  if(action==='chat'){
    if(reply)appendAssistantMessage('bot',reply);
    const id=result.resident||'';
    const name=String(result.residentName||'').trim();
    if(!id){
      toast(name?`找不到居民「${name}」，换个名字试试。`:'找不到这位居民，换个名字试试。','err');
      return;
    }
    if(reply)toast(reply);
    setTimeout(()=>{
      if($('assistantDialog')?.open)$('assistantDialog').close();
      openChat(id);
    },420);
    return;
  }
  appendAssistantMessage('bot',reply||'我可以帮你创建居民，或者打开和某位居民的对话。你想做哪一件？');
}
async function submitAssistant(e){
  e?.preventDefault();
  if(assistantBusy)return;
  const input=$('assistantInput');
  const text=String(input?.value||'').trim();
  if(text.length<2){toast('先说说你想做什么','err');input?.focus();return;}
  const err=$('assistantError');if(err)err.textContent='';
  appendAssistantMessage('user',text);
  input.value='';
  assistantHistory.push({role:'user',content:text});
  if(assistantHistory.length>20)assistantHistory=assistantHistory.slice(-20);
  const typing=appendAssistantTyping();
  const seq=++assistantSeq;
  setAssistantBusy(true);
  try{
    const result=await request('/api/assistant','POST',{text,history:assistantHistory.slice(0,-1).slice(-10)});
    if(seq!==assistantSeq)return;
    typing?.remove();
    handleAssistantResult(result,text);
  }catch(error){
    if(seq!==assistantSeq)return;
    typing?.remove();
    if(assistantHistory.at(-1)?.role==='user')assistantHistory.pop();
    const message=error.message||'助手暂时没响应，请稍后再试。';
    if(err)err.textContent=message;
    appendAssistantMessage('error',message);
    toast(message,'err');
    if(input&&!input.value)input.value=text;
  }finally{
    if(seq===assistantSeq){
      setAssistantBusy(false);
      if($('assistantDialog')?.open)$('assistantInput')?.focus();
    }
  }
}

/* ---------------- API dialog ---------------- */
const API_PRESETS={
  ollama:{baseUrl:'http://127.0.0.1:11434/v1',model:'qwen3:8b'},
  deepseek:{baseUrl:'https://api.deepseek.com/v1',model:'deepseek-chat'},
  openai:{baseUrl:'https://api.openai.com/v1',model:'gpt-4o-mini'},
  custom:{baseUrl:'',model:''}
};
function openApi(){
  const form=$('apiForm');
  form.reset();
  const config=state.me.api||{};
  $('apiTitle').textContent='我的模型 API';
  $('apiScopeNote').textContent='你可以使用自己的 API；关闭下面的开关时，会使用部署者通过 .env 配置的默认模型。API Key 只保存在本机并加密存储。';
  form.elements.enabled.checked=!!state.me.api?.enabled;
  form.elements.ollamaNative.checked=config.style==='ollama'||(!config.style&&/:11434\b/.test(config.baseUrl||''));
  form.elements.baseUrl.value=config.baseUrl||'';
  form.elements.model.value=config.model||'';
  form.elements.apiKey.value='';
  form.elements.apiKey.placeholder=config.hasKey?'已保存，留空保持不变':'API Key（Ollama 可留空）';
  form.elements.clearKey.checked=false;
  $('apiKeyHint').textContent=config.hasKey?'已保存一个 API Key；留空表示继续使用它。':'还没有保存 API Key。';
  $('apiError').textContent='';$('apiStatus').textContent='';$('apiStatus').className='apiStatus';
  $('apiTest').disabled=false;
  markPreset(form.elements.baseUrl.value);
  $('apiDialog').showModal();
}
function markPreset(baseUrl){
  let match='custom';
  for(const [key,preset] of Object.entries(API_PRESETS)){
    if(preset.baseUrl&&baseUrl===preset.baseUrl)match=key;
  }
  document.querySelectorAll('#apiForm [data-preset]').forEach(b=>b.classList.toggle('on',b.dataset.preset===match));
}
function apiFormBody(){
  const form=$('apiForm');
  return {
    baseUrl:form.elements.baseUrl.value.trim(),
    model:form.elements.model.value.trim(),
    apiKey:form.elements.apiKey.value,
    clearKey:form.elements.clearKey.checked,
    style:form.elements.ollamaNative.checked?'ollama':'openai',
    enabled:form.elements.enabled.checked
  };
}
async function saveApi(e){
  e.preventDefault();
  const body=apiFormBody();
  const button=$('apiForm').querySelector('button[type=submit]');
  button.disabled=true;$('apiError').textContent='';$('apiStatus').textContent='';
  try{
    if(body.enabled&&(!body.baseUrl||!body.model))throw new Error('启用个人 API 时，请填写 Base URL 和模型名。');
    await request('/api/me/api','PUT',body);
    $('apiDialog').close();
    await refreshState();
    toast('模型 API 已保存。');
  }catch(error){$('apiError').textContent=error.message}
  finally{button.disabled=false}
}
async function testApiConnection(){
  const button=$('apiTest');
  button.disabled=true;$('apiError').textContent='';$('apiStatus').textContent='正在测试…';$('apiStatus').className='apiStatus';
  try{
    const body=apiFormBody();
    const result=await request('/api/me/api/test','POST',body);
    $('apiStatus').textContent=`连接成功 · ${result.model} · ${result.latencyMs}ms`;
    $('apiStatus').className='apiStatus ok';
  }catch(error){
    $('apiStatus').textContent=error.message;
    $('apiStatus').className='apiStatus err';
  }finally{button.disabled=false}
}

/* ---------------- account ---------------- */
function openAccount(){
  $('accountInfo').innerHTML=`当前登录：<b>${esc(state.me.displayName)}</b>（@${esc(state.me.username)}）<br>我的角色：${state.me.ownedCount} 位`;
  $('accountForm').reset();
  $('accountError').textContent='';
  $('accountDialog').showModal();
}
async function submitAccount(e){
  e.preventDefault();
  const form=$('accountForm');
  const button=form.querySelector('button[type=submit]');
  button.disabled=true;$('accountError').textContent='';
  try{
    await request('/api/auth/password','POST',{current:form.elements.current.value,password:form.elements.password.value});
    form.reset();$('accountError').textContent='';
    toast('密码已修改。');
  }catch(error){$('accountError').textContent=error.message}
  finally{button.disabled=false}
}
async function logout(){
  try{await request('/api/auth/logout','POST',{})}catch{}
  state=null;selectedId='';
  try{publicInfo=await request('/api/public')}catch{publicInfo={needsSetup:false,allowRegistration:true}}
  showAuth();
}

/* ---------------- user ↔ resident chat ---------------- */
function chatPlace(r){
  if(!r)return '地点未知';
  if(r.moving)return `在路上 → ${loc(r.moving.to)?.name||'路上'}`;
  return loc(r.location)?.name||'地点未知';
}
function openChat(residentId=''){
  if(!state)return;
  const target=residentId?resident(residentId):null;
  if(residentId&&target?.aiManaged){chatResidentId='';toast('星港镇居民由 AI 完全自主驱动，玩家无权与他们对话。','err');}
  else if(residentId&&target?.isChild){chatResidentId='';toast('孩子还太小，暂时不能对话。','err');}
  else if(residentId&&target){chatResidentId=target.id;chatDraft='';}
  else if(chatResidentId&&!resident(chatResidentId))chatResidentId='';
  if(!$('chatDialog').open)$('chatDialog').showModal();
  chatSig='';
  renderChat(true);
}
function chatStateSig(){
  const selected=resident(chatResidentId);
  return JSON.stringify([
    chatResidentId,chatSending,
    state.residents.map(r=>[r.id,r.name,r.job,r.identity,r.location,r.status,r.moving?1:0,r.isChild?1:0,r.owned?1:0]),
    selected?.status||'',selected?.location||'',selected?.moving||null,
    selected?(state.playerChats?.[selected.id]?.messages||[]):null
  ]);
}
function renderChat(force=false){
  const body=$('chatBody');if(!body||!state)return;
  if(!force&&chatStateSig()===chatSig)return;
  chatSig=chatStateSig();
  const top=body.scrollTop;
  const residents=[...state.residents].filter(r=>r.canChat!==false);
  let selected=resident(chatResidentId);
  if(selected?.isChild||selected?.canChat===false){chatResidentId='';selected=null;}
  const roster=residents.length?residents.map(r=>{
    const on=r.id===chatResidentId;
    return `<button type="button" class="chatPerson${on?' on':''}" data-chat-resident="${esc(r.id)}"${r.isChild?' disabled title="孩子还太小，暂时不能对话"':''}>
      <span class="chatPersonAva">${avatar(r)}</span>
      <span class="chatPersonText">
        <span class="chatPersonName">${esc(r.name)}${r.isChild?'<span class="tag">孩子</span>':''}${r.owned?'<span class="ownerTag">我的</span>':''}${statusPill(r)}</span>
        <span class="chatPersonMeta">${esc(jobText(r))} · ${esc(chatPlace(r))}</span>
      </span>
    </button>`;
  }).join(''):'<p class="emptyNote">镇上还没有居民，暂时无法对话。</p>';
  let panel;
  if(!selected){
    panel='<section class="chatPanel"><div class="chatEmpty">从左侧选择一位镇民开始对话。孩子还太小，暂时不能对话。</div></section>';
  }else{
    const msgs=state.playerChats?.[selected.id]?.messages||[];
    const busy=['thinking','chatting'].includes(selected.status);
    panel=`<section class="chatPanel">
      <div class="chatPanelHead"><span>与 ${esc(selected.name)} 对话</span><span class="soft">${esc(jobText(selected))} · ${esc(chatPlace(selected))}</span></div>
      <div class="chatThread" id="chatThread">${msgs.length?msgs.map(m=>{
        const mine=m.from==='player';
        return `<div class="pm ${mine?'user':'resident'}"><b>${esc(m.name||(mine?'用户':selected.name))}</b>${esc(m.say)}</div>`;
      }).join(''):'<div class="chatEmpty">还没有对话。先说点什么吧。</div>'}</div>
      <form id="chatForm" class="chatForm">
        <input id="chatMessage" name="message" maxlength="240" autocomplete="off" placeholder="对${esc(selected.name)}说点什么…" value="${esc(chatDraft)}"${chatSending?' disabled':''}>
        <button type="submit"${chatSending?' disabled':''}>${chatSending?'…':'发送'}</button>
      </form>
      <p class="chatNote">${chatSending?'正在等 TA 回应…':busy?'TA 现在正在思考或和别人说话，消息可能会被婉拒。':'你的话只是建议，TA 会自己决定怎么回应。'}</p>
    </section>`;
  }
  body.innerHTML=`<p class="chatIntro">任意登录用户都可以和镇里的成年居民聊天。用户只能引导，最终由镇民决定；TA 可以拒绝、敷衍或忽略你的话。</p>
    <div class="chatGrid">
      <aside class="chatRoster" aria-label="镇民列表"><div class="chatRosterHead">全镇镇民 <span class="soft">${residents.length} 位</span></div>${roster}</aside>
      ${panel}
    </div>`;
  body.scrollTop=top;
  const thread=body.querySelector('.chatThread');if(thread)thread.scrollTop=thread.scrollHeight;
}
async function sendUserMessage(form){
  if(chatSending||!chatResidentId||!form)return;
  const selected=resident(chatResidentId);
  if(!selected)return;
  if(selected.isChild){toast('孩子还太小，暂时不能对话。','err');return}
  const input=form.elements.message;
  const text=input.value.trim();
  if(!text){input.focus();return}
  chatDraft=text;chatSending=true;
  if(input)input.blur();
  renderChat(true);
  try{
    await request('/api/user/chat','POST',{residentId:chatResidentId,message:text});
    chatDraft='';
    await refreshState();
    chatSending=false;
    renderChat(true);
    $('chatMessage')?.focus();
  }catch(error){
    chatSending=false;
    toast(error.message||'消息没有发出去，请稍后再试。','err');
    renderChat(true);
    $('chatMessage')?.focus();
  }
}

/* ---------------- economy wiring (read-only) ---------------- */
function bindEconomyEvents(){
  const body=$('economyBody');if(!body)return;
  body.addEventListener('click',e=>{
    const card=e.target.closest('[data-econ-resident]');
    if(card)openResident(card.dataset.econResident);
  });
}
function bindChatEvents(){
  const body=$('chatBody');if(!body)return;
  body.addEventListener('click',e=>{
    const card=e.target.closest('[data-chat-resident]');
    if(!card||card.disabled)return;
    chatResidentId=card.dataset.chatResident;chatDraft='';chatSig='';
    renderChat(true);
  });
  body.addEventListener('submit',async e=>{
    if(e.target.id!=='chatForm')return;
    e.preventDefault();
    await sendUserMessage(e.target);
  });
  body.addEventListener('input',e=>{
    if(e.target.id==='chatMessage')chatDraft=e.target.value;
  });
  $('chatDialog').addEventListener('close',()=>{chatDraft='';chatSig='';});
}

/* ---------------- global event wiring ---------------- */
async function boot(){
  $('bootScreen').hidden=false;
  try{publicInfo=await request('/api/public')}catch(error){
    publicInfo={needsSetup:false,allowRegistration:true};
    showAuth('无法连接服务，请确认终端里的纯纯镇服务已经启动。');
    return;
  }
  if(publicInfo.needsSetup){showAuth();return}
  try{
    const next=await request('/api/state');
    enterApp(next);
  }catch(error){
    if(error.status===401)showAuth();
    else showAuth(error.message);
  }
}
document.querySelectorAll('[data-auth]').forEach(button=>button.onclick=()=>{authMode=button.dataset.auth;renderAuth()});
$('authForm').addEventListener('submit',handleAuth);
$('authForm').addEventListener('input',()=>{$('authError').textContent=''});
$('logoutBtn').onclick=logout;
$('assistantBtn').onclick=openAssistant;
$('chatBtn').onclick=()=>openChat();
$('apiBtn').onclick=()=>openApi();
$('accountBtn').onclick=openAccount;
$('residentSearch').addEventListener('input',e=>{residentSearch=e.target.value||'';renderResidents()});
$('feedFilters').addEventListener('click',e=>{
  const chip=e.target.closest('[data-feed-filter]');if(!chip)return;
  feedFilter=chip.dataset.feedFilter||'all';renderFeed();
});
$('talkFilters').addEventListener('click',e=>{
  const chip=e.target.closest('[data-talk-filter]');if(!chip)return;
  talkFilter=chip.dataset.talkFilter||'all';renderTalks();
});
$('buildingLayer').addEventListener('click',e=>{
  if(suppressMapClick)return;
  const b=e.target.closest('[data-place]');if(!b)return;
  handleMapPlaceClick(b.dataset.place);
});
$('assistantForm').addEventListener('submit',submitAssistant);
$('assistantInput').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('assistantForm').requestSubmit();}
});
$('createGenerate').addEventListener('click',generateAiDraft);
$('createPreview').addEventListener('click',e=>{
  if(e.target.closest('#draftCreateBtn')){void createResidentFromDraft();return}
  if(e.target.closest('#draftTweakBtn')){tweakDraft();return}
});
$('editorForm').addEventListener('input',e=>{
  if(e.target.id==='createIdea'){const err=$('createError');if(err)err.textContent='';return}
  syncDraftPreviewFromForm();
});
$('feedbackBtn').onclick=openFeedback;
$('feedbackForm').addEventListener('submit',submitFeedback);
$('addResident').onclick=()=>{
  const limit=creationLimit();
  if(limit.reached){toast(`已达到创建上限：每位用户最多创建 ${limit.limit} 位居民（当前 ${limit.owned} 位）。`,'err');return}
  openEditor();
};
document.querySelectorAll('.sideTabs button').forEach(button=>button.onclick=()=>setActiveTab(button.dataset.tab));
document.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>button.closest('dialog')?.close());
$('residentDialog').addEventListener('click',handleResidentDialogClick);
$('residentDialog').addEventListener('close',()=>{selectedId='';lastRdSig='';if(state)paintActors()});
$('editorForm').addEventListener('submit',submitEditor);
$('appearanceControls').addEventListener('click',handleAppearanceClick);
$('apiForm').addEventListener('submit',saveApi);
$('apiTest').onclick=testApiConnection;
document.querySelectorAll('#apiForm [data-preset]').forEach(button=>button.onclick=()=>{
  const preset=API_PRESETS[button.dataset.preset];
  const form=$('apiForm');
  form.elements.baseUrl.value=preset.baseUrl;
  form.elements.model.value=preset.model;
  form.elements.ollamaNative.checked=button.dataset.preset==='ollama';
  form.elements.enabled.checked=true;
  markPreset(preset.baseUrl);
});
$('apiForm').addEventListener('input',e=>{
  if($('apiForm').elements.enabled&&['baseUrl','model','apiKey','ollamaNative'].includes(e.target.name)){
    $('apiForm').elements.enabled.checked=true;
  }
  $('apiError').textContent='';$('apiStatus').textContent='';
});
$('runBanner').addEventListener('click',e=>{
  if(e.target.closest('[data-banner="api"]'))openApi();
});
$('residentDialog').addEventListener('click',e=>{
  if(e.target.id==='rdBackdrop')$('residentDialog').close();
});
$('accountForm').addEventListener('submit',submitAccount);
$('logoutAll').onclick=async()=>{
  if(!confirm('退出这个账号在所有设备上的登录？当前页面也会退出。'))return;
  try{await request('/api/auth/logout-all','POST',{})}catch{}
  $('accountDialog').close();
  state=null;selectedId='';stopPolling();
  showAuth('已退出所有设备。');
};
renderLocationFilterClick();
syncAmbient();
hydrateUiIcons();
bindMapView();
bindInteriorEvents();
bindEconomyEvents();
bindChatEvents();
void boot();
