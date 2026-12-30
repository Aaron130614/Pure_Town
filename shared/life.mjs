// 作息与家庭相关的小工具。服务端生成、前端展示共用。

export function workplaceFor(identity=''){
  const s=String(identity||'');
  if(/咖啡/.test(s))return {place:'cafe',label:'街角咖啡'};
  if(/书店|图书/.test(s))return {place:'bookstore',label:'纸页书店'};
  if(/健身|教练|运动/.test(s))return {place:'gym',label:'铁树健身房'};
  if(/便利|店员|收银/.test(s))return {place:'store',label:'叮当便利店'};
  if(/医生|护士|诊所/.test(s))return {place:'clinic',label:'青禾诊所'};
  if(/老师|教师|校长/.test(s))return {place:'school',label:'纯纯学堂'};
  if(/公职|镇公所|公务员/.test(s))return {place:'townhall',label:'镇公所'};
  if(/音乐|吉他|歌手/.test(s))return {place:'dock',label:'星光码头'};
  if(/广场|志愿|义工|活动/.test(s))return {place:'plaza',label:'喷泉广场'};
  if(/码头|船|钓鱼/.test(s))return {place:'dock',label:'星光码头'};
  if(/画|插画|设计|摄影/.test(s))return {place:'home',label:'纯纯公寓的工作角'};
  if(/撰稿|写作|编剧|记者/.test(s))return {place:'cafe',label:'街角咖啡的靠窗座位'};
  return {place:'home',label:'家里'};
}

// 一天 24 小时的软作息。居民仍由模型决定，但会知道“这个时间通常该做什么”。
export function routineFor(resident){
  const home=resident?.homeId||'home';
  const work=workplaceFor(resident?.job||resident?.identity);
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
