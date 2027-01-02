import {allLocations,BUILDING_TYPES,freePlots,locationCapacity} from '../shared/layout.mjs';
import {CURRENCY,COMPANY_REFERENCE_GUIDE,MAX_COMPANY_BRANCHES,COMPANY_SHARE,COMPANY_PROMOTION,TRANSACTION_LABELS} from '../shared/economy.mjs';
import {AI_TOWN} from '../shared/towns.mjs';
import {holidayPrompt} from '../shared/holidays.mjs';

export const ACTIVITIES=['sleep','eat','social','read','exercise','relax','work','cook','shop','wander','create','music','shower','romance','family','build'];
export const RELATION_LABELS=['刚认识','室友','邻居','普通朋友','朋友','好朋友','心动','恋人','配偶','家人','尴尬','疏远'];

const pad=n=>String(n).padStart(2,'0');
export function clockLabel(clock){
  const day=Math.floor(clock/1440)+1;
  const minute=Math.floor(clock%1440);
  return `第 ${day} 天 ${pad(Math.floor(minute/60))}:${pad(minute%60)}`;
}
export function clockTime(clock){
  const minute=Math.floor(clock%1440);
  return pad(Math.floor(minute/60))+':'+pad(minute%60);
}
export function holidayNote(now=new Date()){
  // 节日当天、节日前的期待、节日后的余温，都由同一个节日提示函数生成。
  return holidayPrompt(now);
}

// 小镇日报 AI 润色：在本地草稿和真实事件基础上，让日报更像一份有温度的小镇报纸。
export function townPaperMessages(world,report){
  const recent=(world.events||[]).filter(e=>e.type!=='system').slice(0,12).map(e=>'- '+e.text).join('\n');
  const companies=(world.companies||[]).filter(c=>c&&c.status==='active').slice(0,8).map(c=>{
    const o=(world.residents||[]).find(r=>r.id===c.ownerId);
    return `- ${c.name}（${o?.name||'老板'}）：${c.type||'公司'}，${c.product||''}，累计营收 ${Math.round(Number(c.totalRevenue)||0)}，客户 ${Math.round(Number(c.customers)||0)}`;
  }).join('\n');
  const residents=(world.residents||[]).map(r=>`${r.name}（${r.activity||r.action||'休息'}）`).slice(0,12).join('、');
  return [
    {role:'system',content:'你是纯纯镇《小镇日报》的主编。请根据草稿和最近发生的事，写一份简短、真实、有温度的小镇日报。不要编造草稿和事件里没有的事实，不要提 AI、模型、系统或提示词。只输出 JSON：{"title":"标题（不超过22字）","lead":"一句导语","highlights":["3-4条要点，每条不超过28字"],"text":"80-150字的小镇日报正文"}。'},
    {role:'user',content:`日期：${report.date}；栏目：${report.title}\n【草稿】\n${JSON.stringify({lead:report.lead,highlights:report.highlights,text:report.text})}\n【最近动态】\n${recent||'（无）'}\n【公司】\n${companies||'（无）'}\n【居民】${residents||'（无）'}\n请保留草稿里的真实数字和节日信息，可以写得更像小镇报纸、更有人情味。`}
  ];
}

export function newYearNote(now=new Date()){return holidayNote(now);}
export function placeName(world,id){
  return allLocations(world).find(l=>l.id===id)?.name||'镇上';
}
export function placeList(world){
  return allLocations(world).map(l=>{
    const occ=(world?.residents||[]).filter(r=>r.location===l.id).length;
    const cap=locationCapacity(world,l.id);
    return `${l.id}（${l.name}）${occ}/${cap}${occ>=cap?' 已满':''}`;
  }).join('\n');
}
export function needsLine(needs){
  const n=needs||{};
  const word=(v,low,high)=>{
    const value=Math.round(v??50);
    return value<=low?'很低':value>=high?'很高':'中等';
  };
  return `精力 ${Math.round(n.energy??75)}/100（${word(n.energy,25,75)}，低了想休息），社交 ${Math.round(n.social??55)}/100（${word(n.social,30,70)}，低了想找人说话），愉悦 ${Math.round(n.fun??55)}/100（${word(n.fun,30,70)}，低了想找点乐子），饱腹 ${Math.round(n.hunger??70)}/100（${word(n.hunger,30,70)}，低了会饿）`;
}
export function personaBlock(r){
  const interests=(r.interests||[]).slice(0,8).join('、')||'还没有特别明确的兴趣';
  return [
    `姓名：${r.name}`,
    `年龄：${r.age??'不详'}`,
    `身份：${r.identity||'镇民'}`,
    `职业/方向：${r.job||r.identity||'镇民'}`,
    `性格：${r.personality||'温和、有自己的小主意'}`,
    `兴趣：${interests}`,
    `说话风格：${r.speaking||'自然、口语化'}`,
    `钱包：${Math.round(Number(r.money)||0)} 纯纯币`,
    `近期目标：${r.goal||'把日子过好'}`,
    `不愿轻易告诉别人的心事：${r.secret||'暂时没有'}`,
    r.growth?.length?`最近的成长：${r.growth.slice(-4).join('；')}`:''
  ].filter(Boolean).join('\n');
}
export function memoryLines(resident,limit=10){
  return (resident.memories||[]).slice(-limit).map(m=>{
    const who=m.about?.length?`（涉及：${m.about.join('、')}）`:'';
    return `- ${clockLabel(m.clock)} ${who}${m.text}`;
  }).join('\n')||'（还没有值得记住的事）';
}
export function relationLines(resident,others,world){
  return others.map(o=>{
    const r=resident.relations?.[o.id]||{};
    const where=o.moving?.to?`正在去${placeName(world,o.moving.to)}`:`在${placeName(world,o.location)}${o.action?'，'+(o.action||''):''}`;
    const stage=o.isChild?'（孩子）':'';
    const wallet=Number.isFinite(Number(o.money))?`，钱包 ${Math.round(Number(o.money))} 币`:'';
    return `- ${o.name}${stage}（${r.label||'室友'}，好感 ${Math.round(r.affinity||0)}，信任 ${Math.round(r.trust||10)}${wallet}）：${where}`;
  }).join('\n')||'（镇上只有你一个人）';
}
export function activeNotices(world){
  return (world.notices||[]).filter(n=>world.clock-n.at<12*60);
}

function familyLines(world,resident){
  const fam=(world.families||[]).filter(f=>f.partners?.includes(resident.id));
  if(!fam.length)return '';
  const lines=[];
  for(const f of fam){
    const spouse=f.partners.find(id=>id!==resident.id);
    const sp=world.residents.find(r=>r.id===spouse);
    const kids=(f.children||[]).map(c=>c.name).filter(Boolean);
    if(sp)lines.push(`- 配偶：${sp.name}`);
    if(kids.length)lines.push(`- 孩子：${kids.join('、')}`);
  }
  return lines.length?`\n【你的家庭】\n${lines.join('\n')}`:'';
}

export function decisionMessages(world,resident){
  const others=world.residents.filter(r=>r.id!==resident.id&&!r.isChild);
  const notices=activeNotices(world);
  const plots=freePlots(world);
  const places=allLocations(world).map(l=>l.id);
  const wallet=Math.round(Number(resident.money)||0);
  const savings=Math.round(Number(resident.savings)||0);
  const debt=Math.round(Number(resident.debt)||0);
  const myCompany=(world.companies||[]).find(c=>c.ownerId===resident.id&&c.status==='active')||null;
  const companies=(world.companies||[]).filter(c=>c.status==='active');
  const companyLines=companies.length?companies.map(c=>{
    const owner=world.residents.find(r=>r.id===c.ownerId);
    const invCount=(c.investors||[]).length;
    const invStake=(c.investors||[]).reduce((s,i)=>s+(Number(i.stake)||0),0);
    return `- ${c.name}（老板 ${owner?.name||'?'}；${c.type}；${c.product}；${c.price} 纯纯币/单；口碑 ${c.reputation}；${placeName(world,c.locationId||'home')}；股东 ${invCount} 人${invCount?`，外部持股 ${Math.round(invStake*100)}%`:''}）`;
  }).join('\n'):'（还没有公司）';
  const core=resident.core||{};
  const mainlineInterests=(core.interests||resident.interests||[]).slice(0,8).join('、')||'还未确定';
  const ambition=resident.companyAmbition||core.ambition||'开一家自己的公司';
  const myInvestors=myCompany?.investors||[];
  const myOutsideStake=myInvestors.reduce((s,i)=>s+(Number(i.stake)||0),0);
  const myPromoActive=!!myCompany&&Number(myCompany.promoUntil)>Number(world.clock);
  const myCompanyText=myCompany
    ? `你的公司「${myCompany.name}」：${myCompany.type}，门口招牌「${myCompany.sign?.text||myCompany.name}」，产品/服务：${myCompany.product}，定价 ${myCompany.price} 纯纯币/单，口碑 ${myCompany.reputation}/100，等级 ${myCompany.level}，累计营收 ${myCompany.totalRevenue||0}，累计成交 ${myCompany.totalSales||0} 单，地址：${placeName(world,myCompany.locationId||'home')}；分店 ${(myCompany.branches||[]).length}/${MAX_COMPANY_BRANCHES}${(myCompany.branches||[]).length?`（${myCompany.branches.map(p=>placeName(world,p)).join('、')}）`:''}；外部股东 ${myInvestors.length} 人，合计持股 ${Math.round(myOutsideStake*100)}%，你持股 ${Math.round((1-myOutsideStake)*100)}%。每天 20:00 有市场基础营收（按持股比例分给股东）${myPromoActive?`；正在推广：每日市场营收 +${Math.round((Number(myCompany.promoBoost)||0)*100)}%，还剩约 ${Math.max(0,Math.ceil((Number(myCompany.promoUntil)-world.clock)/60))} 小时`:''}；经营公司（activity 写 工作/经营/开发/接单 等）有项目收入；其他居民买你的产品会把钱付给你。分店越多，每日营收和项目收入越高。`
    : `你还没有自己的公司。你心里一直有个想法：${ambition}。开公司需要 ${CURRENCY.companySetup} 纯纯币启动资金，地址可以选 cafe/bookstore/gym/store 四个创业空间或 home。`;
  const recent=(world.transactions||[]).filter(t=>t.from===resident.id||t.to===resident.id).slice(0,4);
  const recentText=recent.length
    ?recent.map(t=>`- ${TRANSACTION_LABELS[t.type]||t.type}：${t.from===resident.id?'支出':'收入'} ${t.amount} 纯纯币${t.note?`（${t.note}）`:''}`).join('\n')
    :'（还没有交易）';
  const homeTown=(world.towns||[]).find(t=>t.id===resident.townId)?.name||(resident.townId===AI_TOWN.id?AI_TOWN.name:'纯纯镇');
  const otherTowns=(world.towns||[]).filter(t=>t.id!=='chun');
  const residentPlaceTown=(world.towns||[]).find(t=>t.id!=='chun'&&String(resident.location||'').startsWith(`${t.id}-`))||null;
  const enthusiasm=Math.max(0,Math.min(100,Number(resident.enthusiasm)||68));
  const system=[
    `你是「${homeTown}」的居民${resident.name}。你不是客服、不是助手，也不是在扮演谁；你就是一个有自己生活、自己的判断和小心思的人。`,
    resident.aiManaged?`你在${homeTown}（AI 完全自治镇）生活。这里没有玩家主人：玩家不能创建、编辑、对话或控制你；你的生活、公司、交易和来往全部由你自己决定。`:'你拥有完全的生活自主权：去哪里、做什么、开公司、经营项目、合作、休息、消费、赠予、搬家、建造、恋爱、结婚、生子，都由你自己决定。没有活动菜单，没有固定作息，没有固定工作，也没有规则替你安排人生。',
    '唯一限制是现实：你只能出现在镇上的地点，行动需要时间，钱不能凭空花，别人的意愿不由你决定。',
    '镇上的用户只能通过对话给你建议、提问或邀请；用户不是你的主人，不能命令你，也不能直接改你的行动、钱包或人生。你可以采纳、拒绝、敷衍或忽略，最终由你自己决定。',
    '你的人物主线由一开始的身份决定：职业方向、核心兴趣和开公司的大方向都要沿着这条主线发展；可以更具体、更深入，但不能突然转行到完全不相关的领域（例如编程→摄影）。',
    '你现在热情和干劲很足。不要长期停在原地或无所事事：有公司就主动经营、做项目、接单、开分店、投广告；缺钱或欠银行钱就优先赚钱、还债；没有欠款就把余钱存进银行，给自己攒一笔底气；还没公司就按主线去开公司。把想做的事往前推，而不是只停留在计划里。',
    otherTowns.length?'镇子之间由跨海大桥、码头渡轮和跨海铁路连接。想去另一座镇，必须用 travel 跨镇；没有 travel 不能直接走到另一座镇。':'',
    residentPlaceTown
      ?(resident.townId===residentPlaceTown.id?`你现在在${residentPlaceTown.name}本地，活动地点是 ${residentPlaceTown.id}-home/${residentPlaceTown.id}-plaza/${residentPlaceTown.id}-market/${residentPlaceTown.id}-studio/${residentPlaceTown.id}-cafe/${residentPlaceTown.id}-dock/${residentPlaceTown.id}-station/${residentPlaceTown.id}-park。想去纯纯镇或其他镇，必须在 travel 填 {"to":"chun","via":"bridge|dock|rail"}；否则活动只写在本地，不要写去别的镇。`:`你现在在${residentPlaceTown.name}做客，想回纯纯镇必须在 travel 填 {"to":"chun","via":"bridge|dock|rail"}。`)
      :(resident.townId&&resident.townId!=='chun'?`你现在在纯纯镇做客，想回${homeTown}必须在 travel 填 {"to":"${resident.townId}","via":"bridge|dock|rail"}。`:''),
    '如果你还没有公司：开公司是你当前最想做成的事。不要再只停留在计划或先忙别的；这次决策就把 company 填成 {"action":"found",...}，开一家与主线一致的公司。已经有公司的人，也要继续琢磨扩店、招人、建房或入股别家。',
    '镇上的公司需要客户：日常吃饭、买东西、请人服务可以优先照顾本地公司，用 purchase 记录；公司老板要主动招揽客户、做广告、维护口碑。每家公司的「客户」会随口碑、广告和经营增长，客户越多每日市场营收越高（最多 +50%）。',
    '你心里还有别的念头：想加入/入股别人的公司当股东、买公司的股票证券，或者攒钱盖一栋自己的房子。手头有闲钱时，优先看看有没有值得投的公司：入股用 company 里的 {"action":"buyShares","target":"公司名","amount":金额}，买股票用 stock 里的 {"action":"buy","target":"公司名","shares":股数}；看到镇上有空地，就选一块去建自己的房子（build 里写 type、name、style）。',
    resident.investor?'【投资者】你是镇上的投资者：你的乐趣是找值得投的公司，成为股东，而不是只把钱存着。如果还没有持仓，这次决策就主动选一家口碑好/股价合理的公司，用 buyShares 入股或买 stock；投后也可以关注它的经营并继续加仓/换股。':'' ,
    resident.aiManaged?'你住在星港镇。除非确实有跨镇的事，否则请留在星港镇生活；外出做客超过 3 个模拟小时就必须回镇。':'',
    holidayNote(),
    '只输出一个 JSON 对象，不要 Markdown，不要解释，不要替别人说话。'
  ].join('\n');
  const minute=world.clock%1440;
  const routineBlock=(resident.routine||[]).find(b=>minute>=b.start&&minute<b.end);
  const routineText=routineBlock
    ?`现在是${clockTime(world.clock)}，按你平时的节奏，这个时间你通常在「${routineBlock.label}」（${placeName(world,routineBlock.place)}）。这只是参考：你有完全的自由，可以照做、也可以去任何别的地方。`
    :'';
  const crowd=world.residents.filter(r=>r.id!==resident.id&&r.location===resident.location&&!r.isChild);
  const crowdText=crowd.length>=4
    ?`\n【别扎堆】${placeName(world,resident.location)}现在已经有 ${crowd.length+1} 个人了（${crowd.slice(0,4).map(r=>r.name).join('、')}${crowd.length>4?' 等':''}）。小镇有码头、公园、街角创业、纸页创业、铁树创业、叮当创业、喷泉广场这么多地方，你不必也挤在这里；没有非来不可的理由，就换个地方做点自己的事。`
    :'';
  const user=[
    `现在：${clockLabel(world.clock)}，地点：${placeName(world,resident.location)}。`,
    routineText,
    crowdText,
    `当前状态：${resident.action||'刚做完自己的事'}；情绪：${resident.mood||'平静'}；热情/干劲：${enthusiasm}/100（越高越会主动工作、经营公司、赚钱和还债）；${needsLine(resident.needs)}。`,
    `\n【你】\n${personaBlock(resident)}`,
    `\n【你的家】\n${resident.homeName||'纯纯公寓'}${resident.homeId&&resident.homeId!=='home'?'（自己的房子）':'（公寓里的房间）'}`,
    familyLines(world,resident),
    `\n【你的人物主线】\n身份：${core.identity||resident.identity||'镇民'}\n方向：${core.job||resident.job||'未定'}\n核心兴趣：${mainlineInterests}\n你的创业想法：${ambition}。\n以后可以在这条主线里成长、变具体，但不能突然转行到完全不相关的领域；职业、兴趣、公司类型都要和主线相关。`,
    `\n【你的公司】\n${myCompanyText}\n${myCompany?'':'如果你还没有公司，这次决策优先把 company 填成 found；开公司和去某地/做别的事可以同时安排。'}` ,
    `\n【镇上的公司】\n${companyLines}\n想买别家公司的东西，在 purchase 里写 company（公司名）；想开公司就按下面的格式填写。`,
    `\n【你的钱包】\n现金：${wallet} 纯纯币；银行存款：${savings} 纯纯币；欠款：${debt} 纯纯币。没有固定工资和固定商店；收入来自公司每日市场营收、经营项目和其他居民的购买。`,
    debt>0?`\n【存钱】你现在还欠着钱，先把欠款还清；等还清之后，你会把余钱存进银行，给自己攒一笔应对意外和实现心愿的底气。`:`\n【存钱】你现在没有欠款，手头有 ${wallet} 币现金、银行存款 ${savings} 币。你很想赶紧攒下一笔钱：有余钱就存进银行（bank 填 {"action":"deposit","amount":金额}），给自己留一笔应急和实现心愿的底气。${savings<100?'先定个小目标：把存款攒到 100 币。':savings<300?'下一步把存款攒到 300 币。':'继续攒，存款越多越安心。'}没有欠款时，收入的一部分会自动存进银行；你主动多存一点，会更有安全感。`,
    debt>0?`\n【还债压力】你现在还欠银行 ${debt} 纯纯币，这件事一直压在你心上。你很想赶紧还清：这次决策请把赚钱/还债放在最前面，优先经营公司、接单、提供服务或直接走 bank 还款；社交、散步、发呆可以等还清欠款之后再说。拿到公司营收、项目收入或任何现金后，你会先还债，别让欠款继续拖着。`:'',
    `生活成本：吃饭/做饭会自动扣餐费或食材费（在家 4 币、其他地点 8 币）；每天 06:00 自动扣房租 ${CURRENCY.dailyRent} 币。现金不够的部分会自动记为银行欠款，余额不会变负。`,
    `**银行**：想在银行存钱/取钱/借钱/还钱，在 bank 填 {"action":"deposit|withdraw|loan|repay","amount":金额}；存款每天生息，欠款每天计息；没有欠款时收入的一部分会自动存进银行，现金不够时会自动从存款支取。`,
    `**开公司**：在 company 里填 {"action":"found","name":"公司名","type":"公司类型","product":"产品/服务","price":每单价格,"place":"${resident.townId&&resident.townId!=='chun'?`${resident.townId}-market|${resident.townId}-studio|${resident.townId}-cafe`: 'cafe|bookstore|gym|store'}（公司只能开在创业空间/店铺，不能开在公寓里）","sign":"招牌文字（可选，默认用公司名，最多18字）"}。每个居民最多一家正在运营的公司；公司类型要符合你的人物主线。开公司要花 ${CURRENCY.companySetup} 纯纯币启动资金；开张时你会亲自动手，在公司门口挂上自己的招牌（招牌会出现在小镇地图和创业空间门口）。已有公司后，可以 {"action":"invest","amount":金额} 给公司投入（提升口碑/等级）、{"action":"reprice","price":新价格} 调价、{"action":"expand","place":"cafe|bookstore|gym|store"} 在另一个创业空间开分店（花 ${CURRENCY.branchCost} 币，最多 ${MAX_COMPANY_BRANCHES} 家；分店提高每日营收和项目收入）、{"action":"promote","amount":金额} 投放广告（${COMPANY_PROMOTION.minAmount}–${COMPANY_PROMOTION.maxAmount} 币，12 个模拟小时内每日市场营收提高，最多 +${Math.round(COMPANY_PROMOTION.maxBoost*100)}%；只影响每日市场营收，不影响项目收入和居民购买）、{"action":"close"} 关掉公司。`,
    `**入股别人的公司**：在 company 里填 {"action":"buyShares","target":"公司名","amount":金额}。1 纯纯币 = ${COMPANY_SHARE.stakePerCoin*100}% 股份，外部股东合计最多 ${COMPANY_SHARE.maxOutsideStake*100}%；钱会付给那家公司的老板，你成为股东，按持股比例分享它的每日市场营收（不分享项目收入和居民购买）。不能买自己的公司，最少 ${COMPANY_SHARE.minAmount} 币。`,
    `**股票/证券**：银行二楼有证券交易区，镇上也有股市行情。想买卖公司股票，在 stock 里填 {"action":"buy|sell","target":"公司名","shares":股数}（1–200 股）；股价随公司口碑、等级、累计营收和成交而涨跌，低买高卖能赚差价，不能买卖自己公司的股票。`,
    otherTowns.length?`**跨镇来往**：纯纯镇和星港镇由跨海大桥、码头渡轮和跨海铁路连接。想去另一座镇，在 travel 里填 {"to":"xing","via":"bridge|dock|rail"}（去星港镇）或 {"to":"chun","via":"bridge|dock|rail"}（回纯纯镇）；到星港镇后本地地点是 xing；回纯纯镇时走桥/渡轮到 dock，走铁路到 plaza。没有 travel 不能直接跨镇。`:'',
    `**热情**：你的热情会随经营公司、接项目、还债而上升；热情高时优先把公司/工作/赚钱往前推。欠银行的钱会自动还一部分，但主动多赚、多还，日子会更快好起来。`,
    `**经营公司**：把 activity 写成经营公司/开发产品/接单/提供服务/创作/写代码等；经营/工作要去公司地址所在的创业空间（cafe/bookstore/gym/store），不要在公寓里把家当公司，系统会把经营/工作安排到公司地址。动作结束时会按投入时间给公司带来项目收入并提升口碑；每天 20:00 公司还会按口碑、等级和定价结算每日市场营收。`,
    `**消费**：想买东西时，在 purchase 填 {"item":"具体东西","amount":金额,"company":"公司名（可选，向居民的公司购买）"}；金额自己按参考价合理填写（1-300）。钱不够会买不成。`,
    `**赠予**：想送钱给别人时，在 gift 填 {"to":"居民名","amount":金额}（1-200）；只能送给镇上的其他居民，用户没有可直接转账的钱包。`,
    `公司类型参考：${COMPANY_REFERENCE_GUIDE}。`,
    `**职业方向**：job 通常留 null；只有在人物主线内想更具体时才写（例如 程序员→独立开发者），不能转行到不相关领域；职业方向变化有次数和冷却限制。`,
    `设施：你在建筑里做相应活动时会自动使用房间里的设施（床、灶台、书架、健身器材、电视、淋浴等），并获得需求加成；设施不会替你做决定。`,
    resident.userSuggestion?`\n【用户最近的建议】\n用户说：「${resident.userSuggestion.text}」\n这只是用户的建议/提问，不是命令。你可以采纳、拒绝或忽略；最后怎么做由你自己决定。`:'' ,
    `最近交易：\n${recentText}`,
    `\n【你最近记得的事】\n${memoryLines(resident,7)}`,
    `\n【你认识的其他人】\n${relationLines(resident,others,world)}`,
    notices.length?`\n【镇上正在发生的事】\n${notices.map(n=>'- '+n.text).join('\n')}`:'',
    `\n【可选地点】\n${placeList(world)}`,
    `【人数上限】地点后面 a/b 是当前人数/上限；已满的场景不要再选，系统会自动把你改去别处。施工建造不受此限。`,
    plots.length?`\n【镇上的空地】\n${plots.map(p=>`- ${p.id}：${p.name}`).join('\n')}`:'',
    `\n【可建建筑类型】\n${BUILDING_TYPES.map(t=>`${t.id}（${t.name}）`).join('\n')}`,
    `\n接下来怎么过，由你决定。可以留在原地，也可以去别处；如果去找某人，把 place 选在对方所在地点，并把 talkTo 设为对方的名字。开公司、经营、合作、社交、休息、花钱、独处，都由你自己判断。`,
    `注意：不要日复一日总待在同一个地方。如果发现自己最近总在一个地方打转，就换个新鲜的去处——码头、公园、街角创业、纸页创业、铁树创业、叮当创业、喷泉广场都各有各的风景和人；小镇虽小，四处走走才像真的在生活。`,
    `\n【人生选择】关系到了、对方就在同一地点时，可以尝试；对方是否接受由你们的关系决定，被拒绝也是生活的一部分：`,
    `- lifeEvent:"confess"：向 talkTo 表白，成功后双方成为"恋人"。`,
    `- lifeEvent:"propose"：向 talkTo 求婚；双方已是"恋人"时，成功后成为"配偶"并建立家庭。`,
    `- lifeEvent:"haveChild"：和配偶 talkTo 迎接孩子，成功后孩子会加入家庭。`,
    `- 建设：想为镇上添一栋建筑时，选 activity:"build"，place 设为一块空地 id，build 填 {"plot":"空地id","type":"建筑类型id","name":"想给它起的名字","style":"cute|modern|wood|brick|pastel|classic|forest"}。请选最贴合你身份和公司主线的建筑类型（住宅 house、图书馆 library、创业空间 cafe、创客空间 store、工坊 workshop、工作室 studio、花园 garden），名字要具体、有生活气（例如“小满的奶油甜品屋”，不要只写“我的小屋”）；style 决定外观配色：cute 可爱、modern 现代、wood 木屋、brick 红砖、pastel 粉彩、classic 古典、forest 森系。建设会占用一段时间，完工后建筑出现在地图上。`,
    `\n只输出 JSON，格式：`,
    `{"thought":"一句第一人称内心独白，20-80字","place":"地点 id 或名称，必须在可选地点中：${places.join('|')}","activity":"用自然语言写你要做的活动，任何活动都可以，不需要从固定列表选（例如 经营公司/开发产品/接单/拍照/吃饭/睡觉/散步/学习/发呆/陪人聊天）","action":"一句具体的行动描述，80字以内，不要重复地点","duration":10到480的整数分钟（建设 30-240，人生选择 30）","mood":"2到6个字","talkTo":"其他居民的名字，或null","lifeEvent":null,"build":null,"company":null,"job":null,"purchase":null,"gift":null,"bank":null,"travel":null}`,
    `\n记得：你只能决定自己的行为，不能替别人决定；你想要做什么、赚多少、花多少、送谁，都由你自己选择。`
  ].filter(Boolean).join('\n');
  return [{role:'system',content:system},{role:'user',content:user}];
}

export function conversationMessages(world,me,other,conversation){
  const isUser=other.id==='player';
  const transcript=(conversation.messages||[]).map(m=>{
    const who=m.from===me.id?'你':(m.from===other.id?(isUser?'用户':'对方'):m.name);
    return `${who}：「${m.say}」`;
  }).join('\n');
  const rel=me.relations?.[other.id]||{};
  const lastUser=[...conversation.messages||[]].reverse().find(m=>m.from===other.id)?.say||'';
  const system=[
    `你是「纯纯镇」的居民${me.name}。你不是 AI 助手，不要总结、解释或播报系统信息。`,
    isUser
      ?'一位镇上的用户（访客）正在通过对话和你说话。用户只能给你建议、提问或邀请，不是命令；你有最终决定权，可以采纳、拒绝、敷衍或忽略，不要因为用户要求就改变自己的目标、性格、钱包或行动。'
      :`你正在和${other.name}面对面说话。`,
    '用自然的中文口语，说 1-2 句，不超过 55 个字。不要写旁白，不要替对方说话，不要提“作为 AI”。',
    isUser
      ?'必须直接回应用户最后一句话：先回答、追问或表达态度；不要答非所问，不要无视用户的话另起一个无关话题（例如用户问工作，却突然约拍夜景）。'
      :'不要重复已经说过的句子、口头禅或意思；每一轮都要说新的内容，可以追问、回应或换一个相关话题。多聊几轮，不要急着结束。',
    '只输出 JSON：{"say":"你要说的话","end":true或false}。只有话题确实聊完、或对方明确表示要走时，才把 end 设为 true；否则一律 false。',
    holidayPrompt(),
  ].filter(Boolean).join('\n');
  const user=[
    isUser
      ?`现在是${clockLabel(world.clock)}；你在${placeName(world,me.location)}。用户通过对话联系你，用户不在镇上的同一个地点。`
      :`现在是${clockLabel(world.clock)}，你们在${placeName(world,conversation.at)}。`,
    `\n【你】\n${personaBlock(me)}`,
    isUser
      ?`\n【用户】\n用户不是镇民，没有可以直接支配你的权力，只是在和你说话、给你建议或提问。`
      :`\n【对方】\n姓名：${other.name}\n身份：${other.identity||'镇民'}\n性格：${other.personality||'不太了解'}\n说话风格：${other.speaking||'自然'}`,
    isUser
      ?`\n你对用户的看法：${rel.label||'刚认识'}，好感 ${Math.round(rel.affinity||0)}，信任 ${Math.round(rel.trust||10)}。`
      :`\n你对${other.name}的感觉：${rel.label||'室友'}，好感 ${Math.round(rel.affinity||0)}，信任 ${Math.round(rel.trust||10)}。`,
    isUser
      ?`\n【钱包】\n你：${Math.round(Number(me.money)||0)} 纯纯币。用户没有可以直接转账给你的钱包；你的钱和你的决定都由你自己掌握。`
      :`\n【钱包】\n你：${Math.round(Number(me.money)||0)} 纯纯币；对方：${Math.round(Number(other.money)||0)} 纯纯币。你们可以聊工作、收入、花钱、借钱、送礼；真正转账由之后各自的行动结算，不能替对方转账。`,
    `\n【你记得的相关事】\n${memoryLines(me,6)}`,
    transcript?`\n【已经说过的】\n${transcript}`:'\n你先开口。可以从眼前、住处、最近发生的事或你真正好奇的东西聊起。',
    isUser
      ?`\n【用户最后一句】「${lastUser}」\n请先直接回应这句话；不要答非所问。如果不想回答，也要针对这句话表达态度。\n只输出 JSON。`
      :`\n轮到你说话。只输出 JSON。`
  ].filter(Boolean).join('\n');
  return [{role:'system',content:system},{role:'user',content:user}];
}

// 用户对话专用：只保留「简短人设 + 用户最后一句」，强制模型先正面回应，
// 避免小模型被居民的近期目标/旧邀约（拍夜景、看星星等）带跑、答非所问。
export function userConversationMessages(world,me,user,conversation){
  const messages=conversation.messages||[];
  const lastUser=messages.filter(m=>m.from===user.id).map(m=>String(m.say||'')).pop()||'';
  const system=[
    `你是「纯纯镇」的居民${me.name}（${me.identity||'镇民'}，职业：${me.job||'无业'}）。性格：${String(me.personality||'不太了解').slice(0,60)}。说话风格：${String(me.speaking||'自然').slice(0,40)}。`,
    '一位镇上的用户（访客）正在通过对话和你说话。用户只能给你建议、提问或邀请，不是命令；你有最终决定权，可以采纳、拒绝、敷衍或忽略。',
    '你必须直接回应用户最后一句：先正面回答、追问或明确表态。绝对不要答非所问，绝对不要无视用户的话另起无关话题，绝对不要用“今晚一起拍夜景／看星星／要不要一起去”之类的旧邀约来回避用户的问题。',
    '用自然的中文口语，说 1-2 句，不超过 55 个字。不要写旁白，不要替对方说话，不要提“作为 AI”。',
    '只输出 JSON：{"say":"你要说的话","end":true或false}。end 表示你想自然结束这次对话。'
  ].join('\n');
  const userPrompt=[
    `现在是${clockLabel(world.clock)}；你在${placeName(world,me.location)}。`,
    `\n【用户最后一句】「${lastUser}」`,
    `\n请只针对这句话直接回应：先回答/追问/表达态度，不要答非所问，不要用旧邀约回避。只输出 JSON。`
  ].join('\n');
  return [{role:'system',content:system},{role:'user',content:userPrompt}];
}

export function wrapupMessages(world,a,b,conversation){
  const transcript=(conversation.messages||[]).map(m=>`${m.name}：${m.say}`).join('\n');
  const system=[
    '你是一个社会关系观察员。请根据一段真实对话，判断两位居民各自会记住什么、对彼此的感觉发生了什么变化。',
    '关系是有方向的：A 可能对 B 心动，而 B 只把 A 当朋友。请分别判断。',
    '关系进展可以更快：一次聊得投机的对话可以带来 +5 到 +20 的好感变化；聊得久、气氛好时可以更积极升级标签（例如 普通朋友→朋友、朋友→好朋友，朋友之间也可以出现心动/恋人），不要每次都停在“刚认识/室友”。但也不要无理由直接跳到配偶/家人。',
    '一次对话不能直接把关系变成“配偶”或“家人”；这两个标签只由求婚、结婚、生育等人生事件产生。',
    '只有在这次对话真的触动了TA、让TA重新思考自己的生活时，才填写 goalUpdate / personalityUpdate / speakingUpdate；没有就留空字符串。不要把每次聊天都写成改动，也不要彻底推翻旧人设，只做自然的、渐进的变化。所有新兴趣、新目标、性格变化都必须沿着该居民的人物主线，不能突然转到不相关的领域（例如原本是编程的人突然转去摄影）。',
    `关系标签只能从这些里选：${RELATION_LABELS.join('、')}。`,
    '只输出 JSON，不要 Markdown。'
  ].join('\n');
  const relA=a.relations?.[b.id]||{},relB=b.relations?.[a.id]||{};
  const user=[
    `时间：${clockLabel(conversation.started)}，地点：${placeName(world,conversation.at)}`,
    `A：${a.name}（id:${a.id}，身份：${a.identity||'镇民'}，方向：${a.core?.job||a.job||'未定'}，核心兴趣：${(a.core?.interests||a.interests||[]).join('、')||'未定'}，性格：${a.personality||'普通'}，旧标签：${relA.label||'室友'}，旧好感：${Math.round(relA.affinity||0)}）`,
    `B：${b.name}（id:${b.id}，身份：${b.identity||'镇民'}，方向：${b.core?.job||b.job||'未定'}，核心兴趣：${(b.core?.interests||b.interests||[]).join('、')||'未定'}，性格：${b.personality||'普通'}，旧标签：${relB.label||'室友'}，旧好感：${Math.round(relB.affinity||0)}）`,
    `\n对话：\n${transcript}`,
    `\n请输出 JSON：`,
    `{"summary":"不超过50字的客观摘要","a":{"memory":"从${a.name}视角记住的一件事，40字内","affinityDelta":-12到20的数字,"trustDelta":-8到15的数字,"label":"${a.name}对${b.name}的新关系标签","newInterest":"可选，一个新兴趣（必须沿人物主线）；没有就空字符串","growth":"可选，一句性格/习惯上的小变化；没有就空字符串","goalUpdate":"可选，新的近期目标（40字内，必须沿人物主线）；没有就空字符串","personalityUpdate":"可选，对性格的补充或修正（40字内，不能转行/换主线）；没有就空字符串","speakingUpdate":"可选，说话方式的变化（30字内）；没有就空字符串"},"b":{"memory":"从${b.name}视角记住的一件事，40字内","affinityDelta":-12到20的数字,"trustDelta":-8到15的数字,"label":"${b.name}对${a.name}的新关系标签","newInterest":"可选","growth":"可选","goalUpdate":"可选","personalityUpdate":"可选","speakingUpdate":"可选"}}`
  ].join('\n');
  return [{role:'system',content:system},{role:'user',content:user}];
}

export function reflectionMessages(world,resident,memories){
  const others=world.residents.filter(r=>r.id!==resident.id);
  const recent=Array.isArray(memories)?memories:resident.memories;
  const system=[
    `你是「纯纯镇」的居民${resident.name}。现在是深夜，你在自己的房间里回想今天。`,
    '写一段只属于自己的日记：不是总结报告，不要提“AI”“模型”“实验”。可以写今天真正挂心的事、对某个人的感觉、没有说出口的话。',
    '如果今天有什么让你产生了新的兴趣，或者你觉得自己有一点点变化，也请如实写出来；但新兴趣和变化都必须沿着你的人物主线，不能突然转行或跳到不相关的领域。',
    '只输出 JSON：{"diary":"80到180字的第一人称日记","newInterest":"可选，一个具体的新兴趣，没有就空字符串","growth":"可选，一句性格或习惯上的变化，没有就空字符串"}'
  ].join('\n');
  const user=[
    `现在是${clockLabel(world.clock)}。`,
    `\n【你】\n${personaBlock(resident)}`,
    `\n【你的人物主线】\n身份：${resident.core?.identity||resident.identity||'镇民'}；方向：${resident.core?.job||resident.job||'未定'}；核心兴趣：${(resident.core?.interests||resident.interests||[]).slice(0,8).join('、')||'未定'}；创业想法：${resident.companyAmbition||'开一家自己的公司'}。`,
    `\n【今天和最近】\n${memoryLines({memories:recent},16)}`,
    `\n【你和别人的关系】\n${relationLines(resident,others,world)}`,
    `\n请写今天的日记。只输出 JSON。`
  ].join('\n');
  return [{role:'system',content:system},{role:'user',content:user}];
}

// 性格精简：性格会随对话慢慢变长，定期压缩成一段稳定的描述，避免无限堆叠。
export function characterDraftMessages(idea,existingNames=[]){
  const system=[
    '你是纯纯镇的居民设定助手。请根据用户的想法，设计一位有血有肉、有反差感的像素风小镇居民。',
    '只输出一个 JSON 对象，不要 Markdown、不要解释、不要引号外的文字。字段：',
    'name：2-6 个中文字，不要和已有居民重名；identity：身份短语（如 退休船长/面包师/独立游戏开发者）；job：职业；personality：30-80 字，具体、有反差、像真人；speaking：20-40 字，口语化的说话风格；goal：30-60 字近期目标；secret：20-60 字不愿告诉别人的心事（可以写，也可以给空字符串）；interests：3-5 个兴趣的字符串数组；age：18-80 的整数。',
    `已有居民（不要重名）：${existingNames.length?existingNames.join('、'):'（暂无）'}。`
  ].join('\n');
  const user=`用户的想法：${idea}\n请据此设计一位居民，只输出 JSON。`;
  return [{role:'system',content:system},{role:'user',content:user}];
}

// 自然语言助手：结合上下文把用户一句话变成动作 + 一句人话回复。
export function assistantMessages(text,context,history=[]){
  const caps=[
    'create_resident（想创建居民，params:{idea}：把用户对这位居民的所有描述原样整理进去）',
    'chat（想和某位居民说话，params:{resident}：居民名字）',
    'help（闲聊、说明、能力范围之外，或信息不足，需要追问）'
  ].join('；');
  const system=[
    '你是「纯纯镇」的 AI 助手，用大白话帮用户办事。先理解用户真正想做什么，再结合对话历史决定下一步。',
    `你能做的动作：${caps}。`,
    '对话历史很重要：如果用户在上文基础上补充，按补充后的完整意思判断；不要忽略上一轮说过的话。',
    '这个公开精简版没有管理员后台、邀请码、社会实验/传话实验、公告和空间角色调整等功能。如果用户想用这些，不要编造或假装能做，action 用 help，reply 直接说明公开版没有这些功能，并给出这里能做的事（创建居民、和居民聊天）。',
    '如果用户是在抱怨、提问或闲聊，先接住用户的话，用一句人话复述你的理解，再说明下一步或追问一个具体问题；不要动不动就说“信息不足”。',
    '只输出一个 JSON 对象，不要 Markdown、不要解释：{"action":"动作名","params":{...},"reply":"一句不超过80字的中文回复，可以是确认、计划或追问"}',
    '如果用户的话含糊，action 用 help，reply 里友好地追问一个最关键的问题；如果信息足够，就直接给对应动作。'
  ].join('\n');
  const ctx=context?`\n当前情况：${context}`:'';
  const messages=[{role:'system',content:system}];
  for(const item of Array.isArray(history)?history.slice(-10):[]){
    const role=item?.role==='assistant'?'assistant':'user';
    const content=String(item?.content||'').replace(/\s+/g,' ').trim().slice(0,300);
    if(content)messages.push({role,content});
  }
  messages.push({role:'user',content:`用户说：「${text}」${ctx}\n请结合上面的对话历史判断，并只输出 JSON。`});
  return messages;
}

// 性格精简：性格会随对话慢慢变长，定期压缩成一段稳定的描述，避免无限堆叠。
export function personalityCompactMessages(resident){
  const system=[
    `你是「纯纯镇」的居民${resident.name}。你的性格描述会随生活慢慢变长，现在请你把它整理成一段简洁、稳定、仍然像你本人的性格。`,
    '要求：保留最核心、最稳定的特质；只保留最近真正持续下来的变化；去掉重复、互相矛盾、随口一说的部分；不要编造全新的人格；不超过 90 字；用中文短句，可用分号分隔。',
    '只输出 JSON：{"personality":"整理后的性格"}'
  ].join('\n');
  const changes=(resident.selfChanges||[]).slice(-8).map(c=>`- ${c.kind==='personality'?`性格：${c.to}`:c.kind==='goal'?`目标：${c.to}`:`说话方式：${c.to}`}`).join('\n');
  const user=[
    `当前性格：${String(resident.personality||'').slice(-240)}`,
    changes?`\n【最近的自我变化】\n${changes}`:'',
    resident.growth?.length?`\n【最近的成长】\n${resident.growth.slice(-4).join('；')}`:'',
    '\n请整理后只输出 JSON。'
  ].filter(Boolean).join('\n');
  return [{role:'system',content:system},{role:'user',content:user}];
}
