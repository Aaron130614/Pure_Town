// 纯纯镇 · 节日日历与彩蛋文案（北京时间）。服务端和前端共用同一份日期规则。
import {realParts} from './clock.mjs';

const CNY={2025:[1,29],2026:[2,17],2027:[2,6],2028:[1,26],2029:[2,13],2030:[2,3],2031:[1,23],2032:[2,11],2033:[1,31],2034:[2,19],2035:[2,8]};
const DRAGON={2025:[5,31],2026:[6,19],2027:[6,9],2028:[5,28],2029:[6,16],2030:[6,5],2031:[6,24],2032:[6,12],2033:[6,1],2034:[6,20],2035:[6,10]};
const QIXI={2025:[8,29],2026:[8,19],2027:[8,8],2028:[8,26],2029:[8,16],2030:[8,5],2031:[8,24],2032:[8,12],2033:[8,2],2034:[8,20],2035:[8,10]};
const MID={2025:[10,6],2026:[9,25],2027:[9,15],2028:[10,3],2029:[9,22],2030:[9,12],2031:[10,1],2032:[9,19],2033:[9,8],2034:[9,27],2035:[9,16]};

const DEFS={
  newyear:{emoji:'🎆',theme:'newyear',particle:'fireworks',decor:'lanterns',colors:['#b8332c','#7e1e1b','#fff3d6','#f3cf7a'],name:'元旦',sub:'跨年焰火 · 新岁皆得所愿',
    note:'现在是跨年/新年期间：镇上挂起了红灯笼，广场和码头会有跨年焰火；今晚可以约人一起跨年、互道新年快乐、写下新年愿望或新年目标，说话做事都可以喜庆一点。',
    greeting:'新年到了！纯纯镇挂起了红灯笼，广场和码头放起跨年焰火。',
    memory:'新的一年开始了。镇上挂起红灯笼，广场和码头有跨年焰火，我想和重要的人一起迎接新的一年。'},
  spring:{emoji:'🧧',theme:'spring',particle:'embers',decor:'lanterns',colors:['#b8332c','#7e1e1b','#fff3d6','#f3cf7a'],name:'春节',sub:'张灯结彩 · 拜年迎春',
    note:'现在是春节/除夕期间：镇上有红灯笼和鞭炮声，适合拜年、吃年夜饭、发红包、守岁、贴春联、许新年愿望，见到熟人可以说一声“新年好”。',
    greeting:'春节到了！纯纯镇挂起灯笼、贴上春联，家家户户准备年夜饭。',
    memory:'春节到了。镇上的灯笼红了，我想去给朋友们拜年，说一句“新年好”。'},
  lantern:{emoji:'🏮',theme:'lantern',particle:'stars',decor:'lanterns',colors:['#a9642f','#6e3a1c','#fff3d6','#ffd98a'],name:'元宵节',sub:'花灯映月 · 团团圆圆',
    note:'现在是元宵节：镇上会有花灯、汤圆和灯谜，适合约人看灯、猜灯谜、吃一碗热汤圆，团团圆圆。',
    greeting:'元宵节到了！纯纯镇挂起花灯，空气里飘着汤圆的甜味。',
    memory:'元宵节到了，我想去猜灯谜、吃汤圆，和朋友们一起看花灯。'},
  valentine:{emoji:'💗',theme:'valentine',particle:'hearts',decor:'hearts',colors:['#d4567a','#8e2c4c','#fff0f4','#ffb3c6'],name:'情人节',sub:'把喜欢说出口',
    note:'今天是情人节：适合向喜欢的人告白、送花或小礼物，也可以约人喝咖啡、散步。',
    greeting:'情人节到了！纯纯镇飘起粉色的心，空气里都是甜甜的味道。',
    memory:'今天是情人节。我想把藏在心里的话，告诉那个特别的人。'},
  women:{emoji:'🌷',theme:'women',particle:'petals',decor:'flowers',colors:['#c25b7a','#7c3550','#fff2f5','#ffc2d1'],name:'妇女节',sub:'致敬每一个她',
    note:'今天是妇女节：可以给身边的女性朋友、家人送一句祝福或一朵花，谢谢她们的付出。',
    greeting:'妇女节到了！纯纯镇的空气里飘着花香。',
    memory:'今天是妇女节，我想谢谢身边每一位认真生活的她。'},
  arbor:{emoji:'🌱',theme:'arbor',particle:'leaves',decor:'flowers',colors:['#4e8060','#2f5640','#f3fff6','#a8d6a0'],name:'植树节',sub:'种下一棵树，等它慢慢长大',
    note:'今天是植树节：适合去公园、草地走走，给植物浇浇水，或者决定在自己的空地上种点什么。',
    greeting:'植树节到了！纯纯镇今天适合种树、浇花、亲近泥土。',
    memory:'今天是植树节，我想去草地走走，种下一棵会慢慢长大的小树。'},
  fool:{emoji:'🃏',theme:'fool',particle:'confetti',decor:'',colors:['#e39a2d','#8f4f17','#fff9e8','#ffd27a'],name:'愚人节',sub:'今天可以开个无伤大雅的玩笑',
    note:'今天是愚人节：可以开个无伤大雅的小玩笑、讲个冷笑话，但别拿别人的真心情开玩笑。',
    greeting:'愚人节到了！纯纯镇今天可以适度地皮一下。',
    memory:'今天是愚人节，我想逗逗朋友们，但要把握好分寸。'},
  qingming:{emoji:'🌿',theme:'qingming',particle:'rain',decor:'',colors:['#4c7a63','#2d4f3e','#eff8f2','#9ac7ae'],name:'清明',sub:'春雨寄思 · 踏青插柳',
    note:'现在是清明时节：天上下着细雨，适合踏青、插柳、怀念故人，也可以安静地写写日记。',
    greeting:'清明到了，纯纯镇下起了细细的春雨。',
    memory:'清明时节雨纷纷，我想去河边走走，安静地想一想从前的人。'},
  labour:{emoji:'🛠️',theme:'labour',particle:'confetti',decor:'flags',colors:['#c25b3f','#8a3a24','#fff5e6','#ffd28a'],name:'劳动节',sub:'致敬每一份认真生活',
    note:'今天是劳动节：可以给自己的小店、工作室或房间做一次大扫除，也可以好好休息，犒劳认真生活的自己。',
    greeting:'劳动节到了！纯纯镇今天致敬每一位认真生活的人。',
    memory:'今天是劳动节。我想把自己的小天地收拾干净，再好好休息一下。'},
  mother:{emoji:'💐',theme:'mother',particle:'petals',decor:'flowers',colors:['#d47a9a','#8c4260','#fff0f5','#ffc2d6'],name:'母亲节',sub:'给妈妈打个电话',
    note:'今天是母亲节：记得给妈妈或像妈妈一样照顾过你的人发条消息、说声谢谢，也可以聊聊小时候的事。',
    greeting:'母亲节到了，纯纯镇今天适合说一声“谢谢你，妈妈”。',
    memory:'今天是母亲节，我想给妈妈发条消息，说声谢谢。'},
  children:{emoji:'🎈',theme:'children',particle:'confetti',decor:'balloons',colors:['#f08a4b','#b94e21','#fff8e8','#ffd27a'],name:'儿童节',sub:'今天可以理直气壮地幼稚',
    note:'今天是儿童节：可以吃一颗糖、买个小玩具、玩一会儿游戏，或者和朋友们做一件小时候才会做的傻事。',
    greeting:'儿童节到了！纯纯镇飘起彩色气球，今天允许大人们也幼稚一下。',
    memory:'今天是儿童节，我想吃一颗糖，做一件小时候才会做的开心事。'},
  dragon:{emoji:'🐉',theme:'dragon',particle:'leaves',decor:'lanterns',colors:['#3f7a5a','#28513c','#f2fff6','#9ed6a6'],name:'端午节',sub:'吃粽子 · 赛龙舟',
    note:'今天是端午节：适合吃粽子、看龙舟，在门口挂艾草，也可以约朋友一起包粽子。',
    greeting:'端午节到了！纯纯镇飘着粽叶的香气，河边传来龙舟鼓声。',
    memory:'今天是端午节，我想吃一个粽子，再去河边看龙舟。'},
  father:{emoji:'👔',theme:'father',particle:'stars',decor:'',colors:['#4a6b8f','#2c425e','#f2f7ff','#a8c8e8'],name:'父亲节',sub:'给爸爸发条消息',
    note:'今天是父亲节：记得给爸爸或像爸爸一样照顾过你的人发条消息、说声谢谢。',
    greeting:'父亲节到了，纯纯镇今天适合说一声“谢谢你，爸爸”。',
    memory:'今天是父亲节，我想给爸爸发条消息，问问他最近好不好。'},
  qixi:{emoji:'💞',theme:'qixi',particle:'stars',decor:'hearts',colors:['#8f5aa8','#4e2d6e','#f6efff','#e2b8ff'],name:'七夕',sub:'星河鹊桥 · 有情人终成眷属',
    note:'今天是七夕：传说今晚星河最亮，适合向喜欢的人表达心意、约人看星星，也可以写一封不寄出的信。',
    greeting:'七夕到了！纯纯镇的夜空升起星河，传闻鹊桥会在今晚搭起。',
    memory:'今天是七夕。我想约喜欢的人一起看星星，把心里的话说出口。'},
  teacher:{emoji:'🍎',theme:'teacher',particle:'petals',decor:'flowers',colors:['#b65c48','#7a3628','#fff3ec','#ffc2a8'],name:'教师节',sub:'谢谢教过我们的人',
    note:'今天是教师节：可以给教过你的老师或给过你启发的朋友发条消息、说声谢谢。',
    greeting:'教师节到了！纯纯镇今天适合说一声“老师，谢谢你”。',
    memory:'今天是教师节，我想起了一位教会我很多事的老师。'},
  midautumn:{emoji:'🌕',theme:'midautumn',particle:'stars',decor:'moon',colors:['#3d5685','#243657','#fff8df','#ffe08a'],name:'中秋节',sub:'月圆人团圆 · 一起吃月饼',
    note:'今天是中秋节：晚上月亮最圆，适合赏月、吃月饼、和家人朋友团聚，也可以给想念的人发条消息。',
    greeting:'中秋节到了！纯纯镇升起一轮圆月，空气里是月饼和桂花的香气。',
    memory:'今天是中秋节。我想和朋友一起赏月、分一块月饼，给想念的人发条消息。'},
  national:{emoji:'🇨🇳',theme:'national',particle:'fireworks',decor:'flags',colors:['#b8332c','#7e1e1b','#fff3d6','#f3cf7a'],name:'国庆节',sub:'山河无恙 · 家国同庆',
    note:'现在是国庆假期：镇上有红旗和烟花，适合出门走走、看烟火、和朋友聚餐，也可以写下此刻想实现的愿望。',
    greeting:'国庆节到了！纯纯镇挂起红旗，晚上会在广场和码头放烟花。',
    memory:'国庆节到了。我想去广场看烟花，和朋友们一起庆祝。'},
  halloween:{emoji:'🎃',theme:'halloween',particle:'bats',decor:'pumpkins',colors:['#d9741f','#6a2a0c','#fff4e0','#ffbe4d'],name:'万圣节',sub:'不给糖就捣蛋',
    note:'今天是万圣节：可以做个南瓜灯、戴个小面具、准备糖果，和朋友玩“不给糖就捣蛋”。',
    greeting:'万圣节到了！纯纯镇的南瓜灯亮了起来，蝙蝠在夜色里飞。',
    memory:'今天是万圣节，我想刻一个南瓜灯，再准备一把糖果。'},
  thanksgiving:{emoji:'🍂',theme:'thanksgiving',particle:'leaves',decor:'',colors:['#b06a32','#6d3d1a','#fff6e6','#f0c080'],name:'感恩节',sub:'谢谢一路同行的人',
    note:'今天是感恩节：适合给一直帮助过你的人写一句感谢，或者烤点好吃的和大家分享。',
    greeting:'感恩节到了！纯纯镇落满金黄的叶子，适合说一声“谢谢你”。',
    memory:'今天是感恩节，我想谢谢一路陪我走过来的朋友们。'},
  christmas:{emoji:'🎄',theme:'christmas',particle:'snow',decor:'tree',colors:['#1f6b4a','#124432','#f4fff4','#ffd97a'],name:'圣诞节',sub:'圣诞快乐 · 交换礼物',
    note:'今天是圣诞节：镇上有圣诞树、彩灯和雪，适合交换礼物、唱圣诞歌、约朋友吃顿好的，再偷偷许个愿。',
    greeting:'圣诞节到了！纯纯镇点亮了圣诞树，天空中飘起雪花。',
    memory:'今天是圣诞节。我想准备一份小礼物，送给心里重要的人。'},
  winter:{emoji:'🥟',theme:'winter',particle:'snow',decor:'',colors:['#4f6f8f','#2e4560','#f5f9ff','#c8dcf0'],name:'冬至',sub:'冬至大如年 · 记得吃饺子',
    note:'今天是冬至：白天最短、夜晚最长，适合吃饺子或汤圆，早点回家，和朋友们聚一聚。',
    greeting:'冬至到了！纯纯镇天寒地冻，屋里飘着饺子的热气。',
    memory:'今天是冬至，我想煮一碗热腾腾的饺子，给朋友们发一句“别忘了吃饺子”。'}
};

const pad=n=>String(n).padStart(2,'0');
const MS_DAY=86400000;
const dayOf=(y,m,d)=>Date.UTC(y,m-1,d);
const parts=(y,m,d)=>({year:y,month:m,day:d});
const tableHit=(table,y,p,offsetDays=0,totalDays=0)=>{
  const c=table[y]; if(!c)return false;
  const now=dayOf(p.year,p.month,p.day), first=dayOf(y,c[0],c[1])+offsetDays*MS_DAY;
  return now>=first&&now<=first+totalDays*MS_DAY;
};
const dateKey=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;

export function holidayPreview(id){
  const def=DEFS[id]; if(!def)return null;
  return {...def,id,key:`preview-${id}`,preview:true};
}
export function getHoliday(now=new Date()){
  const p=realParts(now instanceof Date?now.getTime():now);
  const m=p.month,d=p.day,y=p.year;
  const base={key:`holiday-${y}-${pad(m)}-${pad(d)}`,date:dateKey(y,m,d)};
  const ret=(id,extra={})=>({...DEFS[id],id,...base,...extra});
  // 跨年/元旦（12/28–1/5）
  if((m===12&&d>=28)||(m===1&&d<=5)){
    const targetYear=m===12?y+1:y;
    return ret('newyear',{name:m===1?'元旦':'跨年',key:`newyear-${targetYear}`,targetYear});
  }
  // 圣诞、冬至
  if(m===12&&d>=24&&d<=26)return ret('christmas',{key:`christmas-${y}`});
  if(m===12&&d>=21&&d<=22)return ret('winter',{key:`winter-${y}`});
  // 春节（除夕到正月初六）
  const cny=CNY[y];
  if(cny){
    const c=dayOf(y,cny[0],cny[1]);
    const diff=Math.round((dayOf(y,m,d)-c)/MS_DAY);
    if(diff>=-1&&diff<=6)return ret('spring',{name:diff===-1?'除夕':'春节',key:`spring-${y}`,phase:diff});
    if(diff===14)return ret('lantern',{key:`lantern-${y}`});
  }
  // 固定日期/公历浮动节日
  if(m===2&&d===14)return ret('valentine',{key:`valentine-${y}`});
  if(m===3&&d===8)return ret('women',{key:`women-${y}`});
  if(m===3&&d===12)return ret('arbor',{key:`arbor-${y}`});
  if(m===4&&d===1)return ret('fool',{key:`fool-${y}`});
  if((m===4&&d>=4&&d<=6))return ret('qingming',{key:`qingming-${y}`});
  if((m===5&&d>=1&&d<=5))return ret('labour',{key:`labour-${y}`});
  if(m===5&&p.weekday===0&&d>=8&&d<=14)return ret('mother',{key:`mother-${y}`});
  if(m===6&&d===1)return ret('children',{key:`children-${y}`});
  if(tableHit(DRAGON,y,p))return ret('dragon',{key:`dragon-${y}`});
  if(m===6&&p.weekday===0&&d>=15&&d<=21)return ret('father',{key:`father-${y}`});
  if(tableHit(QIXI,y,p))return ret('qixi',{key:`qixi-${y}`});
  if(m===9&&d===10)return ret('teacher',{key:`teacher-${y}`});
  if(tableHit(MID,y,p))return ret('midautumn',{key:`midautumn-${y}`});
  if(m===10&&d>=1&&d<=7)return ret('national',{key:`national-${y}`});
  if(m===10&&d===31)return ret('halloween',{key:`halloween-${y}`});
  if(m===11&&p.weekday===4&&d>=22&&d<=28)return ret('thanksgiving',{key:`thanksgiving-${y}`});
  return null;
}
export function holidayList(){
  return Object.entries(DEFS).map(([id,def])=>({id,emoji:def.emoji,name:def.name,sub:def.sub}));
}
