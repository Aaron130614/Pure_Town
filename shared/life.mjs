// 作息与家庭相关的小工具。服务端生成、前端展示共用。

export function workplaceFor(identity=''){
  const s=String(identity||'');
  if(/咖啡/.test(s))return {place:'cafe',label:'街角创业'};
  if(/书店|图书/.test(s))return {place:'bookstore',label:'纸页创业'};
  if(/健身|教练|运动/.test(s))return {place:'gym',label:'铁树创业'};
  if(/便利|店员|收银/.test(s))return {place:'store',label:'叮当创业'};
  if(/音乐|吉他|歌手/.test(s))return {place:'dock',label:'星光码头'};
  if(/广场|志愿|义工|活动/.test(s))return {place:'plaza',label:'喷泉广场'};
  if(/码头|船|钓鱼/.test(s))return {place:'dock',label:'星光码头'};
  if(/画|插画|设计|摄影/.test(s))return {place:'home',label:'纯纯公寓的工作角'};
  if(/撰稿|写作|编剧|记者/.test(s))return {place:'cafe',label:'街角创业的靠窗座位'};
  return {place:'home',label:'家里'};
}

// 一天 24 小时的软作息。居民仍由模型决定，但会知道“这个时间通常该做什么”。
export function routineFor(resident, workplaceOverride=null){
  if(resident?.townId&&resident.townId!=='chun'){
    const t=resident.townId;
    return [
      {start:0,end:420,label:'睡觉',place:`${t}-home`},
      {start:420,end:540,label:'起床、早餐、整理自己',place:`${t}-home`},
      {start:540,end:720,label:'去广场和市集看看',place:`${t}-plaza`},
      {start:720,end:1080,label:'在岛上做事、见人、去码头吹风',place:`${t}-market`},
      {start:1080,end:1320,label:'回家或去公园走走',place:`${t}-park`},
      {start:1320,end:1440,label:'回家休息',place:`${t}-home`}
    ];
  }
  const home=resident?.homeId||'home';
  // 有公司的人，工作/创作地点跟随公司所在的创业空间，而不是公寓里的“家里”。
  const work=(workplaceOverride&&workplaceOverride.place)?workplaceOverride:workplaceFor(resident?.job||resident?.identity);
  const workPlace=work.place;
  const workLabel=work.label;
  const blocks=[
    {start:0,end:420,label:'睡觉',place:home},
    {start:420,end:510,label:'起床、早餐、整理自己',place:home},
    {start:510,end:540,label:'出门，准备开始一天',place:workPlace},
    {start:540,end:720,label:`工作 · ${workLabel}`,place:workPlace},
    {start:720,end:810,label:'午饭',place:workPlace==='home'?'cafe':workPlace},
    {start:810,end:1020,label:`工作 · ${workLabel}`,place:workPlace},
    {start:1020,end:1110,label:'下班、晚饭',place:home},
    {start:1110,end:1260,label:'自由时间：散步、聊天、做喜欢的事',place:'plaza'},
    {start:1260,end:1380,label:'回家，洗漱、放松',place:home},
    {start:1380,end:1440,label:'睡觉',place:home}
  ];
  if(/撰稿|写作|音乐|插画|设计|画/.test(String(resident?.job||resident?.identity||''))){
    blocks[3]={start:540,end:660,label:'睡个懒觉、慢慢开始',place:home};
    blocks[4]={start:660,end:810,label:'午饭',place:'home'};
    blocks[5]={start:810,end:1110,label:`创作 · ${workLabel}`,place:workPlace};
    blocks[6]={start:1110,end:1260,label:'晚饭、找灵感',place:'plaza'};
    blocks[7]={start:1260,end:1380,label:'夜间创作',place:workPlace};
  }
  return blocks;
}

export function routineText(routine){
  return (routine||[]).map(b=>`${String(Math.floor(b.start/60)).padStart(2,'0')}:${String(b.start%60).padStart(2,'0')}-${String(Math.floor(b.end/60)).padStart(2,'0')}:${String(b.end%60).padStart(2,'0')} ${b.label}（${b.place}）`).join('；');
}

const CHILD_NAMES=['小芽','小满','小灯','小树','小舟','小星星','小栗','小团子','小雀','小禾','小糖','小北','小雨','小柿'];
export function nextChildName(residents,name){
  const used=new Set((residents||[]).map(r=>r.name));
  const pool=CHILD_NAMES.filter(n=>!used.has(n));
  if(name&&!used.has(name))return name;
  return pool[0]||('小'+String((residents?.length||0)+1));
}

// 兴趣去重：完全相同、或共享任意二字词（bigram），都视为同一主题；最多保留 8 个，防止被同一主题刷满。
function bigrams(s){
  const chars=[...s];
  const out=new Set();
  for(let i=0;i<chars.length-1;i++)out.add(chars[i]+chars[i+1]);
  return out;
}
export function addInterestUnique(list,word){
  const clean=w=>String(w??'').replace(/\s+/g,' ').trim().slice(0,12);
  const arr=(Array.isArray(list)?list:[]).slice();
  const w=clean(word);
  if(w.length<2)return {list:arr,added:false};
  const low=w.toLowerCase();
  if(arr.some(x=>String(x).toLowerCase()===low))return {list:arr,added:false};
  const B=bigrams(low);
  if(arr.some(x=>{
    const A=bigrams(String(x).toLowerCase());
    for(const b of B)if(A.has(b))return true;
    return false;
  }))return {list:arr,added:false};
  arr.push(w);
  if(arr.length>8)arr.splice(0,arr.length-8);
  return {list:arr,added:true};
}

// 性格精简（无模型时的确定性兜底）：按分号/句号拆段、去掉重复或互相包含的段，
// 保留最开始的核心特质 + 最近的几段变化，总长不超过 max。
export function compactPersonalityText(text,max=110){
  const value=String(text??'').replace(/\s+/g,' ').trim();
  if(!value)return '';
  const parts=value.split(/[；;。\n]+/).map(s=>s.trim()).filter(Boolean);
  const out=[];
  for(const p of parts){
    if(out.some(x=>x===p||x.includes(p)||p.includes(x)))continue;
    out.push(p);
  }
  const join=list=>list.join('；');
  if(join(out).length<=max)return join(out);
  const first=out[0];
  const tail=[];
  for(let i=out.length-1;i>=1;i--){
    const candidate=[first,...tail,out[i]];
    if(join(candidate).length>max)break;
    tail.unshift(out[i]);
  }
  let result=join([first,...tail]);
  if(result.length>max)result=result.slice(0,max-1)+'…';
  return result;
}

// 人物主线：初始身份决定职业方向、核心兴趣和开公司的大方向。
// 旧存档里已经跑偏的居民，用这套预设做一次“回到主线”的修复；新居民则保留用户填写的内容作为主线。
export const CAREER_PRESETS=[
  {field:'商业',re:/老板|创业|企业家|CEO|总裁|董事长|合伙人|科技公司|公司老板|经营公司/,job:'创业者',companyType:'科技公司',product:'软件与互联网产品',ambition:'开一家自己的科技公司（把纯纯科技做起来）',interests:['创业','科技','产品','管理','编程'],personality:'有主见、敢想敢做，喜欢把点子做成产品',goal:'开一家自己的科技公司，把纯纯科技做起来'},
  {field:'编程',re:/编程|程序|代码|开发|工程师|软件|算法|技术|AI|人工智能/,job:'程序员',companyType:'编程工作室',product:'定制网站/小程序/软件',ambition:'开一家自己的编程工作室',interests:['编程','写代码','开源项目','算法','独立开发'],personality:'安静、专注，喜欢用代码解决问题，也愿意和聊得来的人分享想法',goal:'开一家自己的编程工作室，做出让人用着顺手的产品'},
  {field:'摄影',re:/摄影|拍照|拍摄|拍星|摄像|相机|镜头|三脚架|星轨|星空摄影|观星|天文摄影/,job:'摄影师',companyType:'摄影工作室',product:'写真/活动跟拍/修图',ambition:'开一家自己的摄影工作室',interests:['摄影','构图','外拍','光影','后期'],personality:'敏感、爱观察，喜欢用镜头记录人和光',goal:'开一家自己的摄影工作室，拍出有温度的作品'},
  {field:'设计',re:/设计|插画|美术|绘画|画画|画家|艺术/,job:'插画师',companyType:'设计工作室',product:'海报/品牌/插画',ambition:'开一家自己的设计工作室',interests:['插画','绘画','设计','色彩','手绘'],personality:'安静、有想象力，喜欢把脑子里的画面画出来',goal:'开一家自己的设计工作室，靠作品说话'},
  {field:'音乐',re:/音乐|吉他|钢琴|作曲|歌手|乐队|录音/,job:'音乐人',companyType:'音乐工作室',product:'写歌/录音/现场演出',ambition:'开一家自己的音乐工作室',interests:['音乐','写歌','吉他','录音','现场'],personality:'感性、随性，用音乐表达说不出口的话',goal:'开一家自己的音乐工作室，做一张自己的专辑'},
  {field:'写作',re:/写作|撰稿|作家|文案|记者|编辑|小说|编剧/,job:'撰稿人',companyType:'写作工作室',product:'文案/专栏/故事',ambition:'开一家自己的写作工作室',interests:['写作','阅读','故事','采访','书稿'],personality:'细腻、爱想，习惯把生活写下来',goal:'开一家自己的写作工作室，写一本真正想写的书'},
  {field:'书店',re:/书店|图书|阅读|旧书|杂志/,job:'书店店员',companyType:'书店',product:'选书/旧书/阅读活动',ambition:'开一家自己的书店',interests:['阅读','旧书','选书','杂志','书店'],personality:'安静、爱书，记得住每个客人喜欢什么',goal:'开一家自己的书店，让好故事被人读到'},
  {field:'餐饮',re:/咖啡|烘焙|厨师|餐饮|甜点|奶茶/,job:'咖啡师',companyType:'咖啡馆',product:'咖啡/甜点/简餐',ambition:'开一家自己的咖啡馆',interests:['咖啡','烘焙','菜单','甜点','探店'],personality:'热情、手巧，喜欢用一杯热饮让人放松',goal:'开一家自己的咖啡馆，把喜欢的味道做出来'},
  {field:'游戏',re:/游戏|电竞|玩家|打游戏/,job:'游戏玩家',companyType:'游戏工作室',product:'独立游戏/陪玩/游戏内容',ambition:'开一家自己的游戏工作室',interests:['游戏','电竞','独立游戏','游戏设计','玩家社区'],personality:'爱玩、反应快，脑子里总在琢磨怎么把游戏做得更好玩',goal:'开一家自己的游戏工作室，做一款自己的游戏'},
  {field:'运动',re:/羽毛球|健身|运动|教练|体育|篮球|足球|瑜伽|跑步|游泳|运动员/,job:'羽毛球运动员',companyType:'运动工作室',product:'训练课/陪练',ambition:'开一家自己的运动工作室',interests:['羽毛球','运动','训练','比赛','体能'],personality:'直爽、好胜，喜欢在运动场上交朋友',goal:'开一家自己的运动工作室，带人一起训练'},
  {field:'教育',re:/老师|教师|教育|课程|培训|校长|学堂/,job:'老师',companyType:'教育工作室',product:'课程/辅导/讲座',ambition:'开一家自己的教育工作室',interests:['教学','课程','阅读','答疑','学习'],personality:'耐心、清楚，喜欢把复杂的事讲明白',goal:'开一家自己的教育工作室，开一门自己设计的课'},
  {field:'医疗',re:/医生|护士|医疗|诊所|药师|健康/,job:'医生',companyType:'健康工作室',product:'问诊/健康咨询/护理',ambition:'开一家自己的健康工作室',interests:['医学','健康','问诊','科普','护理'],personality:'细致、可靠，习惯先照顾别人的状态',goal:'开一家自己的健康工作室，帮人解决健康小问题'},
  {field:'生活',re:/退休|退役|养老|家庭|生活|做饭|养花/,job:'退休',companyType:'生活工作室',product:'家政/陪伴/生活服务',ambition:'开一家自己的小公司，做点慢慢来的生活服务',interests:['家庭','散步','做饭','养花','阅读'],personality:'温和、念旧，喜欢慢节奏地过日子',goal:'开一家自己的小公司，做点简单但实在的生活服务'}
];

export function careerPresetFor(text){
  const s=String(text||'');
  return CAREER_PRESETS.find(p=>p.re.test(s))||null;
}
export function careerFamilies(text){
  const s=String(text||'');
  return [...new Set(CAREER_PRESETS.filter(p=>p.re.test(s)).map(p=>p.field))];
}
export function companyAmbitionFor(res){
  const preset=careerPresetFor(res?.identity||'')||careerPresetFor(res?.job||'');
  if(preset)return preset.ambition;
  const job=String(res?.job||res?.identity||'小生意').trim();
  return `开一家自己的${job}公司`;
}
// 判断一个文本（职业、兴趣、公司类型/产品）是否还在人物初始主线内。
// 先用职业领域判断；领域未覆盖时，再看是否与初始身份/职业/兴趣共享有意义的双字词。
const GENERIC_MAINLINE_BIGRAMS=new Set(['工作','作室','公司','自己','一家','开一','自由','独立','创业','老板','产品','服务','项目','生活','喜欢','擅长','现在']);
export function mainlineRelated(core,text){
  const s=String(text||'').trim();
  if(!s)return false;
  const coreFields=Array.isArray(core?.fields)?core.fields:[];
  const fam=careerFamilies(s);
  if(fam.some(f=>coreFields.includes(f)))return true;
  const coreText=[core?.identity,core?.job,...(core?.interests||[])].filter(Boolean).join(' ');
  const A=bigrams(s),B=bigrams(coreText);
  for(const g of A)if(!GENERIC_MAINLINE_BIGRAMS.has(g)&&B.has(g))return true;
  return false;
}
// 兴趣/目标允许自然生长：只要不明确跳到另一条职业主线（例如程序员转摄影）即可。
// 没有命中任何职业领域的兴趣/目标（如“画展”“看星星”）按普通生活变化放行。
export function mainlineDriftAllowed(core,text){
  const s=String(text||'').trim();
  if(!s)return false;
  const fam=careerFamilies(s);
  if(!fam.length)return true;
  const coreFields=Array.isArray(core?.fields)?core.fields:[];
  return fam.some(f=>coreFields.includes(f));
}
