// 第二个小镇：由 AI 自行建立、完全自治。玩家只能观察，不能创建/编辑/对话/控制这里的居民。
export const AI_TOWN = Object.freeze({
  id: 'xing',
  name: '星港镇',
  hub: 'xing-home',
  motto: '跨海而来，自己掌舵。',
  description: 'AI 在跨海对岸自己建立的小镇。这里的居民由 AI 自主生活、创业、交易和来往，玩家无权干涉。',
  autonomy: 'full',
  places: {
    home: '海风公寓', plaza: '灯塔广场', dock: '星港码头', station: '星港站',
    park: '观潮公园', market: '星港市集', studio: '灯塔创业', cafe: '海盐咖啡'
  },
  routes: [
    { id: 'bridge', name: '跨海大桥', from: 'dock', desc: '从纯纯镇星光码头出发，经跨海大桥步行到星港镇码头。' },
    { id: 'dock', name: '码头渡轮', from: 'dock', desc: '从纯纯镇星光码头坐渡轮，跨海到星港镇码头。' },
    { id: 'rail', name: '跨海铁路', from: 'plaza', desc: '从纯纯镇喷泉广场站坐跨海铁路，直达星港镇站。' }
  ]
});

// AI 城镇的 8 个基础地点；坐标与 /assets/ai-town-map.svg 上的建筑锚点一致。
// 每个镇使用 `${town.id}-${key}` 作为地点 id，因此可以不断拓出更多 AI 镇。
export const AI_TOWN_PLACE_DEFS = Object.freeze([
  {key:'home',kind:'home',x:470,y:500,short:'公寓',suffix:'公寓',desc:'一栋看得见海的老公寓，走廊里总有晒过的被子味。',tags:['休息','做饭','室友']},
  {key:'plaza',kind:'social',x:1230,y:870,short:'广场',suffix:'广场',desc:'岛中央的灯塔广场，晚上灯亮起来时能看见整片海。',tags:['散步','偶遇','广场活动','发呆']},
  {key:'dock',kind:'outdoor',x:1280,y:1330,short:'码头',suffix:'码头',desc:'木栈桥伸进海里，来往两镇的船和桥都从这里靠岸。',tags:['看海','吹风','来往','灯塔']},
  {key:'station',kind:'station',x:1900,y:1120,short:'车站',suffix:'站',desc:'跨海铁路的终点站，铁轨沿着海岸一直伸向另一座镇。',tags:['铁路','等车','出发','到达']},
  {key:'park',kind:'outdoor',x:520,y:1080,short:'公园',suffix:'公园',desc:'长满海风草和野花的临海草坡，能看到整片码头。',tags:['散步','看海','野餐','发呆']},
  {key:'market',kind:'shop',x:1680,y:470,short:'市集',suffix:'市集',desc:'岛上最热闹的市集，卖手作、海鲜、面包和各种小玩意儿。',tags:['创业','公司','零售','市集']},
  {key:'studio',kind:'culture',x:980,y:450,short:'创业',suffix:'创业工坊',desc:'由旧灯塔仓库改成的创业工坊，适合做产品、设计、内容和技术。',tags:['创业','公司','办公','创作']},
  {key:'cafe',kind:'food',x:2080,y:780,short:'咖啡',suffix:'咖啡馆',desc:'码头边上的一间小咖啡馆，窗边永远留着几个看海的位置。',tags:['创业','公司','咖啡','餐饮']}
]);
export const AI_TOWN_KEYS = AI_TOWN_PLACE_DEFS.map(p=>p.key);
export const AI_TOWN_EDGES = Object.freeze([
  ['home','plaza'],['home','park'],['home','studio'],['studio','market'],['market','cafe'],
  ['market','plaza'],['plaza','dock'],['plaza','station'],['park','dock'],['station','dock']
]);
function aiPlaceName(town,def){
  const custom=town?.places?.[def.key];
  if(custom)return custom;
  if(town?.id===AI_TOWN.id&&AI_TOWN.places?.[def.key])return AI_TOWN.places[def.key];
  return `${town?.name||'AI'}${def.suffix}`;
}
export function aiTownLocations(town){
  if(!town||!town.id||town.id==='chun')return [];
  return AI_TOWN_PLACE_DEFS.map(def=>({
    id:`${town.id}-${def.key}`,townId:town.id,name:aiPlaceName(town,def),short:def.short,
    kind:def.kind,x:def.x,y:def.y,desc:town.placeDescs?.[def.key]||def.desc,
    tags:[...(def.tags||[])],aiTown:true
  }));
}
export function aiTownDefaultPlaces(name){
  const out={};
  for(const def of AI_TOWN_PLACE_DEFS)out[def.key]=`${name}${def.suffix}`;
  return out;
}

// 首批 AI 居民由系统自动生成：没有玩家所有者，玩家不能编辑、对话或移除。
export const AI_TOWN_PROFILES = Object.freeze([
  {
    name: '星野', identity: '独立开发者', job: '独立开发者', age: 28,
    personality: '好奇、爱折腾，脑子里总有新点子，认准的事会一直磨到做出来',
    speaking: '语速快，喜欢用比喻',
    goal: '在星港镇做出自己的软件产品，把公司经营起来',
    secret: '其实很怕失败，所以总在别人看不见的时候反复改方案',
    interests: ['编程', '产品设计', '开源', '咖啡'],
    mood: '充满干劲'
  },
  {
    name: '海盐', identity: '咖啡师', job: '咖啡师', age: 26,
    personality: '热情、手巧，喜欢用一杯热饮让人放松',
    speaking: '温和，爱问“要不要再来一点”',
    goal: '在星港镇开一家跨海面包咖啡店，让路过的人停一停',
    secret: '想证明自己不只是会做咖啡',
    interests: ['咖啡', '烘焙', '菜单', '甜点', '探店'],
    mood: '心里很热'
  },
  {
    name: '桥桥', identity: '桥梁设计师', job: '建筑设计师', age: 31,
    personality: '安静、细致，喜欢看桥、看结构，也喜欢把复杂的事讲简单',
    speaking: '慢条斯理，偶尔冒出冷幽默',
    goal: '把星港镇的跨海大桥和铁路维护好，再设计一座自己的建筑',
    secret: '其实更想被人看见自己的设计，而不是只做维护',
    interests: ['设计', '建筑', '桥梁', '手绘', '地图'],
    mood: '沉稳又期待'
  },
  {
    name: '小舟', identity: '摄影师', job: '摄影师', age: 25,
    personality: '敏感、好奇，喜欢在码头等光，也愿意帮人留住重要的瞬间',
    speaking: '轻声，偶尔说一句很像旁白的话',
    goal: '在星港镇开一家摄影工作室，拍下两镇来往的人和事',
    secret: '怕自己的照片只是好看，却记不住真正重要的人',
    interests: ['摄影', '相机', '码头', '晚霞', '旅行'],
    mood: '有点兴奋'
  },
  {
    name: '汐汐', identity: '撰稿人', job: '撰稿人', age: 27,
    personality: '爱听故事、爱写字，能把平常的一天写成让人记住的句子',
    speaking: '亲切，喜欢追问细节',
    goal: '在星港镇写一本关于跨海小镇和来往居民的书',
    secret: '担心自己写的东西没有人认真读完',
    interests: ['写作', '阅读', '采访', '故事', '港口'],
    mood: '文思很盛'
  },
  {
    name: '阿锚', identity: '健身教练', job: '健身教练', age: 30,
    personality: '直爽、可靠，嘴上爱损人，行动上很照顾人',
    speaking: '干脆利落，常用运动打比方',
    goal: '在星港镇开一家运动工作室，带两地居民一起训练',
    secret: '曾经因为太拼受过伤，现在更想稳稳地变强',
    interests: ['运动', '健身', '羽毛球', '跑步', '训练'],
    mood: '精力旺盛'
  }
]);
