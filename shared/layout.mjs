// 纯纯镇地图坐标、地点与步行路线。服务端和地图绘制脚本共用。
import {AI_TOWN_EDGES,aiTownLocations} from './towns.mjs';
// 2400×1600（3:2）：由 1800×1200 整体等比放大 4/3，相对位置保持不变；仅把挤得最近的
// 街角创业向下挪了 40px（在 ±40px 的局部摊开范围内），让公寓/街角创业的站位不再重叠。
export const MAP={width:2400,height:1600,tile:16};

export const LOCATIONS=[
  {id:'home',name:'纯纯公寓',short:'公寓',kind:'home',x:440,y:570,
    desc:'几位居民合租的老公寓，有暖黄的窗、共享厨房和一张总是堆着零食的茶几。',tags:['休息','做饭','发呆','室友']},
  {id:'cafe',name:'街角创业',short:'街角创业',kind:'food',x:420,y:690,
    desc:'由旧咖啡馆改成的创业空间，居民可以在这里开自己的公司、谈合作和做路演。',tags:['创业','公司','办公','路演']},
  {id:'bookstore',name:'纸页创业',short:'纸页创业',kind:'culture',x:1030,y:570,
    desc:'由旧书店改成的创业空间，适合读书、写作和开内容类公司。',tags:['创业','内容','办公','阅读']},
  {id:'plaza',name:'喷泉广场',short:'广场',kind:'social',x:1250,y:930,
    desc:'小镇正中的石砌广场，喷泉边总有鸽子和路过的人。',tags:['散步','偶遇','广场活动','发呆']},
  {id:'gym',name:'铁树创业',short:'铁树创业',kind:'fitness',x:1780,y:570,
    desc:'由旧健身房改成的创业空间，适合运动、训练和开健康类公司。',tags:['创业','运动','办公','训练']},
  {id:'store',name:'叮当创业',short:'叮当创业',kind:'shop',x:1970,y:650,
    desc:'由旧便利店改成的创业空间，适合零售、手作和生活服务公司。',tags:['创业','零售','办公','手作']},
  {id:'park',name:'河畔公园',short:'公园',kind:'outdoor',x:460,y:1240,
    desc:'沿着河岸的草地和长椅，风里有青草与水汽的味道。',tags:['散步','看河','野餐','喂猫']},
  {id:'dock',name:'星光码头',short:'码头',kind:'outdoor',x:1740,y:1240,
    desc:'伸进河面的旧木码头，晚上能看见很亮的星星，偶尔有人在这儿弹吉他。',tags:['看星星','吹风','独处','弹琴']}
];

export const LOCATION_BY_ID=Object.fromEntries(LOCATIONS.map(l=>[l.id,l]));

// 可建设地块：开局时一部分已经建成公共设施，其余留给镇民自由扩建。
export const PLOTS=[
  {id:'plot-nw',name:'西郊空地',short:'西郊',x:-360,y:360,hub:'home',desc:'镇子西边的开阔草场，和纯纯公寓隔着一片草地。'},
  {id:'plot-w',name:'西郊南地',short:'西郊南',x:-360,y:1000,hub:'cafe',desc:'镇子西侧的草地，适合盖一栋带院子的大房子。'},
  {id:'plot-w2',name:'西南郊空地',short:'西南郊',x:-360,y:1580,hub:'leftBottom',desc:'西南草场，离河岸不远，安静宽敞。'},
  {id:'plot-sw',name:'南郊西地',short:'南郊西',x:500,y:2500,hub:'leftBottom',desc:'镇子南边的草地，已经出了小镇主图。'},
  {id:'plot-s2',name:'南郊东地',short:'南郊东',x:1200,y:2500,hub:'centerBottom',desc:'南郊的草地，视野开阔，适合盖大楼。'},
  {id:'plot-se',name:'南郊空地',short:'南郊',x:1900,y:2500,hub:'dock',desc:'南郊靠东的一片草地。'},
  {id:'plot-e',name:'东郊空地',short:'东郊',x:2700,y:380,hub:'store',desc:'镇子东边的草地，和叮当创业隔着一片草地。'},
  {id:'plot-e2',name:'东郊南地',short:'东郊南',x:2700,y:980,hub:'rightBottom',desc:'东郊的草地，来往码头也方便。'},
  {id:'plot-se2',name:'东南远地',short:'东南远',x:2700,y:1950,hub:'dock',desc:'东南角的草地，离小镇主图最远，地很宽。'},
  {id:'plot-n',name:'北郊空地',short:'北郊',x:850,y:-330,hub:'leftTop',desc:'镇子北边的草地，已经出了小镇主图。'},
  {id:'plot-n2',name:'北郊东地',short:'北郊东',x:1450,y:-330,hub:'centerTop',desc:'北郊东边的草地，采光很好。'},
  {id:'plot-ne',name:'东北郊空地',short:'东北郊',x:2050,y:-330,hub:'gym',desc:'东北草场，适合盖一栋大房子。'}
];

// 每个地点同时容纳的人数上限：满员后镇民不能再前往（已经在场的人不会被赶走；施工建造不受此限）。
export const LOCATION_CAPACITY=Object.freeze({
  home:12,
  cafe:6,
  bookstore:5,
  gym:4,
  store:5,
  plaza:7,
  park:5,
  dock:5,
  'xing-home':8,
  'xing-plaza':6,
  'xing-dock':4,
  'xing-station':4,
  'xing-park':5,
  'xing-market':5,
  'xing-studio':4,
  'xing-cafe':4
});
export function locationCapacity(world,locId){
  const id=String(locId||'');
  if(LOCATION_CAPACITY[id]!=null)return LOCATION_CAPACITY[id];
  if(id.startsWith('plot-'))return 4;
  return 4;
}

// 地图路牌文字 / 木质招牌的视觉中心（2400×1600 地图坐标，供 UI 叠可点击热区；与 map.svg 对齐）。
// 与旧 1800×1200 值的关系：整体 ×4/3；cafe 额外 +40y（局部摊开）。
export const PLACE_LABEL={
  home:[440,406.8],
  bookstore:[1030,308],
  gym:[1780,142],
  cafe:[428,878],
  store:[1970,828],
  plaza:[1054,980],
  park:[280,1192.8],
  dock:[1548,1218]
};

// 大地图基础建筑命中区（map.svg 里对应 group 的包围盒，2400×1600 坐标）。
// 与旧值的关系：整体 ×4/3；cafe 额外 +40y（局部摊开）。
export const BASE_BUILDING_HITBOXES={
  home:{x:184,y:52,w:516,h:492,label:'纯纯公寓'},
  bookstore:{x:840,y:80,w:382,h:466,label:'纸页创业'},
  gym:{x:1546,y:106,w:474,h:442,label:'铁树创业'},
  cafe:{x:164,y:694,w:514,h:366,label:'街角创业'},
  store:{x:1744,y:654,w:456,h:366,label:'叮当创业'}
};

export const BUILDING_TYPES=[
  {id:'house',name:'住宅',short:'小屋',desc:'一栋属于自己的小屋，屋主可以住在这里。'},
  {id:'library',name:'图书馆',short:'图书馆',desc:'收藏旧书、报纸和镇民手稿的公共图书馆。'},
  {id:'cafe',name:'创业空间',short:'创业',desc:'带有路演厅、开放工位、会议室和项目实验室的创业空间。'},
  {id:'store',name:'创客空间',short:'创客',desc:'带有展示厅、直播间、仓储间和会议室的创客空间。'},
  {id:'workshop',name:'工坊',short:'工坊',desc:'修理东西、做木工和手工的工作室。'},
  {id:'studio',name:'工作室',short:'工作室',desc:'画画、写作、录音或做设计的创作空间。'},
  {id:'garden',name:'花园',short:'花园',desc:'种花、种菜、晒太阳的社区花园。'},
  {id:'bank',name:'银行',short:'银行',desc:'存钱、取钱、借款、还钱，以及股票证券交易的地方。'}
];

// 开局不再预置诊所、镇公所和学堂；原来的三个地块现在是可自由建设的空地。
export const INITIAL_BUILDINGS=[];

export const plotById=id=>PLOTS.find(p=>p.id===id)||null;
export const buildingTypeById=id=>BUILDING_TYPES.find(t=>t.id===id)||null;
export function buildingAt(world,plotId){return (world?.buildings||[]).find(b=>b.plotId===plotId)||null}
export function freePlots(world){
  const used=new Set((world?.buildings||[]).map(b=>b.plotId));
  return PLOTS.filter(p=>!used.has(p.id));
}
// 基础地点 + 地块/已建成建筑，一起组成世界当前可去的地方。
export function allLocations(world){
  const buildings=world?.buildings||[];
  const extra=PLOTS.map(plot=>{
    const b=buildings.find(x=>x.plotId===plot.id);
    if(b){
      const type=buildingTypeById(b.kind);
      return {
        id:plot.id,name:b.name,short:b.short||type?.short||b.name,kind:b.kind||type?.id||'building',
        x:plot.x,y:plot.y,desc:b.desc||type?.desc||plot.desc,tags:b.built?['可进入','建筑']:['施工中'],
        plotId:plot.id,built:!!b.built,homeFor:b.homeFor||null,ownerId:b.ownerId||null
      };
    }
    return {
      id:plot.id,name:plot.name,short:plot.short,kind:'plot',x:plot.x,y:plot.y,
      desc:plot.desc,tags:['空地','待建'],plotId:plot.id,built:false,homeFor:null,ownerId:null
    };
  });
  // 每个 AI 镇都有自己的一组基础地点（各自有独立地图、居民、公司和来往）。
  const aiPlaces=(world?.towns||[]).filter(t=>t&&t.id&&t.id!=='chun').flatMap(aiTownLocations);
  return [...LOCATIONS.map(l=>({...l,townId:'chun'})),...extra.map(l=>({...l,townId:'chun'})),...aiPlaces];
}
export function townIdOfLocation(world,id){
  const loc=allLocations(world).find(l=>l.id===id);
  return loc?.townId||'chun';
}
function aiTownNodes(world){
  const out=[];
  for(const town of world?.towns||[]){
    if(!town||town.id==='chun')continue;
    for(const l of aiTownLocations(town))out.push({id:l.id,x:l.x,y:l.y});
  }
  return out;
}
function aiTownEdges(world){
  const out=[];
  for(const town of world?.towns||[]){
    if(!town||town.id==='chun')continue;
    for(const [a,b] of AI_TOWN_EDGES)out.push([`${town.id}-${a}`,`${town.id}-${b}`]);
  }
  return out;
}
export function locationById(world,id){return allLocations(world).find(l=>l.id===id)||null}

// 步行节点：每个地点也是一个节点，另外加几个路口。
export const NAV_NODES=[
  {id:'home',x:440,y:570},
  {id:'bookstore',x:1030,y:570},
  {id:'gym',x:1780,y:570},
  {id:'cafe',x:420,y:690},
  {id:'store',x:1970,y:650},
  {id:'plaza',x:1250,y:930},
  {id:'park',x:460,y:1240},
  {id:'dock',x:1740,y:1240},
  {id:'leftTop',x:720,y:570},
  {id:'centerTop',x:1250,y:570},
  {id:'rightTop',x:1640,y:570},
  {id:'leftBottom',x:720,y:1120},
  {id:'centerBottom',x:1250,y:1120},
  {id:'rightBottom',x:1640,y:1120},
  {id:'plazaBottom',x:1250,y:1040},
  {id:'bridge',x:1250,y:1470}
];

// 无向边。地图上的土路就是按这些边画的。
export const NAV_EDGES=[
  ['home','leftTop'],['leftTop','bookstore'],['bookstore','centerTop'],['centerTop','rightTop'],['rightTop','gym'],
  ['leftTop','leftBottom'],['centerTop','plaza'],['plaza','plazaBottom'],['plazaBottom','centerBottom'],
  ['rightTop','rightBottom'],['leftBottom','centerBottom'],['centerBottom','rightBottom'],
  ['leftTop','cafe'],['rightTop','store'],['leftBottom','park'],['rightBottom','dock'],
  ['centerBottom','bridge']
];

export function graph(){
  const adj=new Map(NAV_NODES.map(n=>[n.id,[]]));
  for(const [a,b] of NAV_EDGES){
    const A=NAV_NODES.find(n=>n.id===a),B=NAV_NODES.find(n=>n.id===b);
    if(!A||!B)throw Error('bad nav edge '+a+' '+b);
    const d=Math.hypot(A.x-B.x,A.y-B.y);
    adj.get(a).push({to:b,d});
    adj.get(b).push({to:a,d});
  }
  return adj;
}

const adj=graph();

// 最短路（节点 id 列表）。
export function route(from,to){
  if(from===to)return [from];
  const dist=new Map(),prev=new Map(),seen=new Set();
  dist.set(from,0);
  while(true){
    let cur=null,best=Infinity;
    for(const [id,d] of dist)if(!seen.has(id)&&d<best){best=d;cur=id}
    if(cur==null)break;
    if(cur===to)break;
    seen.add(cur);
    for(const e of adj.get(cur)||[]){
      const nd=best+e.d;
      if(nd<(dist.get(e.to)??Infinity)){dist.set(e.to,nd);prev.set(e.to,cur)}
    }
  }
  if(!dist.has(to))return [from];
  const out=[to];
  while(out[0]!==from){const p=prev.get(out[0]);if(!p)return [from];out.unshift(p)}
  return out;
}

export function routePoints(from,to){
  return route(from,to).map(id=>{
    const n=NAV_NODES.find(n=>n.id===id);
    return [n.x,n.y];
  });
}

// 带动态地块/建筑的最短路：每块地通过一个已有路口接入路网。
function routeWithNodes(world,from,to){
  const nodes=[...NAV_NODES,...PLOTS.map(p=>({id:p.id,x:p.x,y:p.y})),...aiTownNodes(world)];
  const edges=[...NAV_EDGES,...PLOTS.map(p=>[p.id,p.hub]),...aiTownEdges(world)];
  const adj=new Map(nodes.map(n=>[n.id,[]]));
  for(const [a,b] of edges){
    const A=nodes.find(n=>n.id===a),B=nodes.find(n=>n.id===b);
    if(!A||!B)continue;
    const d=Math.hypot(A.x-B.x,A.y-B.y);
    adj.get(a).push({to:b,d});
    adj.get(b).push({to:a,d});
  }
  if(from===to)return [from];
  const dist=new Map(),prev=new Map(),seen=new Set();
  dist.set(from,0);
  while(true){
    let cur=null,best=Infinity;
    for(const [id,d] of dist)if(!seen.has(id)&&d<best){best=d;cur=id}
    if(cur==null)break;
    if(cur===to)break;
    seen.add(cur);
    for(const e of adj.get(cur)||[]){
      const nd=best+e.d;
      if(nd<(dist.get(e.to)??Infinity)){dist.set(e.to,nd);prev.set(e.to,cur)}
    }
  }
  if(!dist.has(to))return [from];
  const out=[to];
  while(out[0]!==from){const p=prev.get(out[0]);if(!p)return [from];out.unshift(p)}
  return out;
}

export function routePointsIn(world,from,to){
  const nodes=[...NAV_NODES,...PLOTS.map(p=>({id:p.id,x:p.x,y:p.y})),...aiTownNodes(world)];
  return routeWithNodes(world,from,to).map(id=>{
    const n=nodes.find(n=>n.id===id);
    return n?[n.x,n.y]:[0,0];
  });
}
