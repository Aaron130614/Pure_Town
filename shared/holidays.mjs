// 纯纯镇 · 节日日历与彩蛋文案（北京时间）。服务端和前端共用同一份日期规则。
import {realParts} from './clock.mjs';

const CNY={2025:[1,29],2026:[2,17],2027:[2,6],2028:[1,26],2029:[2,13],2030:[2,3],2031:[1,23],2032:[2,11],2033:[1,31],2034:[2,19],2035:[2,8]};
const DRAGON={2025:[5,31],2026:[6,19],2027:[6,9],2028:[5,28],2029:[6,16],2030:[6,5],2031:[6,24],2032:[6,12],2033:[6,1],2034:[6,20],2035:[6,10]};
const QIXI={2025:[8,29],2026:[8,19],2027:[8,8],2028:[8,26],2029:[8,16],2030:[8,5],2031:[8,24],2032:[8,12],2033:[8,2],2034:[8,20],2035:[8,10]};
const MID={2025:[10,6],2026:[9,25],2027:[9,15],2028:[10,3],2029:[9,22],2030:[9,12],2031:[10,1],2032:[9,19],2033:[9,8],2034:[9,27],2035:[9,16]};
const LABA={2025:[1,7],2026:[1,26],2027:[1,15],2028:[1,4],2029:[1,22],2030:[1,11],2031:[1,1],2032:[1,20],2033:[1,8],2034:[1,27],2035:[1,17]};
const XIAONIAN={2025:[1,22],2026:[2,10],2027:[1,30],2028:[1,19],2029:[2,6],2030:[1,26],2031:[1,16],2032:[2,3],2033:[1,23],2034:[2,11],2035:[1,31]};
const LONGTAITOU={2025:[3,1],2026:[3,20],2027:[3,9],2028:[2,26],2029:[3,16],2030:[3,5],2031:[2,23],2032:[3,12],2033:[3,3],2034:[3,22],2035:[3,11]};
const CHONGYANG={2025:[10,29],2026:[10,18],2027:[10,8],2028:[10,26],2029:[10,16],2030:[10,5],2031:[10,24],2032:[10,12],2033:[10,1],2034:[10,20],2035:[10,9]};
const LICHUN={2025:[2,3],2026:[2,4],2027:[2,4],2028:[2,4],2029:[2,3],2030:[2,4],2031:[2,4],2032:[2,4],2033:[2,3],2034:[2,4],2035:[2,4]};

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
    memory:'今天是冬至，我想煮一碗热腾腾的饺子，给朋友们发一句“别忘了吃饺子”。'},
  lichun:{emoji:'🌱',theme:'lichun',particle:'petals',decor:'kite',colors:['#6a9a5b','#3f6b3a','#f7fff0','#c9e6a8'],name:'立春',sub:'东风解冻 · 万物复苏',
    note:'今天是立春：冬天的寒气开始松动，春天的第一缕风到了。适合去户外走走、看看新芽、定下今年的计划，也可以给自己泡一杯热茶，迎接新的开始。',
    beforeNote:'快到立春了：春天要来了，可以先把房间收拾一下、想想今年想种下什么、想成为什么样的人。',
    afterNote:'立春刚过，风里已经有一点暖意了。可以回味一下立春那天的心情，把今年的计划接着做下去。',
    greeting:'立春到了！纯纯镇的风里有了第一丝暖意，枝头悄悄冒出新芽。',
    memory:'今天是立春。我想去外面走走，看看春天是不是真的来了。'},
  longtaitou:{emoji:'🐲',theme:'longtaitou',particle:'leaves',decor:'kite',colors:['#4a8a6a','#2c5a44','#f4fff8','#b7e2c4'],name:'龙抬头',sub:'二月二 · 剃龙头 · 春耕起',
    note:'今天是龙抬头：民间有剃龙头、吃龙须面、踏青春耕的习俗。适合去理个发、换身清爽的衣服、和朋友吃碗面，也适合把新一年的计划正式开个头。',
    beforeNote:'快到龙抬头了：二月二，龙抬头，可以提前约朋友一起去理发、吃碗龙须面，或者把春天想做的事列个清单。',
    afterNote:'龙抬头刚过，春天的忙碌劲儿起来了。可以回味一下那天的新气象，把新一年的计划继续往前推。',
    greeting:'龙抬头到了！纯纯镇今天适合剃龙头、吃龙须面，抬头看看春天。',
    memory:'今天是龙抬头，我想去理个发，再和朋友吃一碗热腾腾的龙须面。'},
  reading:{emoji:'📚',theme:'reading',particle:'stars',decor:'books',colors:['#5a6f8f','#33445e','#f6f9ff','#c8d8ef'],name:'世界读书日',sub:'翻开一本书，去一个更远的地方',
    note:'今天是世界读书日：适合读几页书、逛书店、和朋友交换书单，或者把一直想读的那本书翻开。也可以给自己留一段安静的时间。',
    beforeNote:'快到世界读书日了：可以提前想想最近想读的一本书，或者约朋友一起去书店、聊聊最近读到的好句子。',
    afterNote:'世界读书日刚过，书页的余温还在。可以接着把那天翻开的书读下去，或者把想读的书单再添上一两本。',
    greeting:'世界读书日到了！纯纯镇的书页被风翻动，今天适合读一本书。',
    memory:'今天是世界读书日，我想找一本一直想读的书，安静地读上几页。'},
  chongyang:{emoji:'🌼',theme:'chongyang',particle:'leaves',decor:'chrysanthemum',colors:['#c08a3e','#7a4f22','#fff9e8','#f0cf8a'],name:'重阳节',sub:'九九重阳 · 登高敬老 · 赏菊',
    note:'今天是重阳节：适合登高望远、赏菊、吃重阳糕，也别忘了给家里的长辈打个电话、说声保重。秋高气爽，可以约朋友一起出去走走。',
    beforeNote:'快到重阳节了：可以提前想想带谁去登高、给哪位长辈打个电话，或者准备一点菊花茶、重阳糕。',
    afterNote:'重阳节刚过，秋天的颜色更深了。可以回味一下那天登高望远的风景，也记得常给长辈报个平安。',
    greeting:'重阳节到了！纯纯镇秋高气爽，山上的菊花开了，适合登高望远。',
    memory:'今天是重阳节，我想去登高看看秋色，再给家里的长辈打个电话。'},
  laba:{emoji:'🥣',theme:'laba',particle:'snow',decor:'lanterns',colors:['#9a5a3a','#5e3320','#fff6e8','#f0c08a'],name:'腊八节',sub:'一碗腊八粥 · 年味渐浓',
    note:'今天是腊八节：适合熬一锅腊八粥、泡一坛腊八蒜，和邻居朋友分一碗热粥。过了腊八就是年，可以开始慢慢准备过年了。',
    beforeNote:'快到腊八节了：可以提前泡上豆子、备好红枣莲子，想想那天要熬一锅什么样的腊八粥，和谁一起分着喝。',
    afterNote:'腊八刚过，年味一天比一天浓了。可以回味那碗热粥的香气，也可以开始盘算过年要准备些什么。',
    greeting:'腊八节到了！纯纯镇飘起腊八粥的香气，年味越来越浓了。',
    memory:'今天是腊八节，我想熬一锅热乎乎的腊八粥，和朋友们分着喝。'},
  xiaonian:{emoji:'🧧',theme:'xiaonian',particle:'embers',decor:'lanterns',colors:['#b44a32','#7a2a1e','#fff4e2','#f5cc8a'],name:'小年',sub:'祭灶扫尘 · 年味正式开始',
    note:'今天是小年：民间有祭灶、扫尘、贴窗花、吃灶糖的习俗，意味着从今天开始正式忙年。适合把房间打扫干净、给朋友送点灶糖，嘴甜一点，说点吉祥话。',
    beforeNote:'快到小年了：可以提前把房间角落收拾一下，想想过年要买什么、要请谁来家里坐坐，年味要慢慢起来了。',
    afterNote:'小年刚过，屋子扫干净了，年货也该慢慢备起来了。可以回味一下祭灶扫尘的热闹，把过年的准备接着做下去。',
    greeting:'小年到了！纯纯镇开始扫尘、祭灶，年味正式拉开了序幕。',
    memory:'今天是小年，我想把房间打扫干净，再买点灶糖，甜一甜这一年的辛苦。'}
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
const LOOKAHEAD_DAYS=3;
const AFTERGLOW_DAYS=3;

// 某一天正在生效的所有节日（同一天可能同时有两个节日，例如国庆遇上重阳）。
function activeHolidaysOn(p){
  const m=p.month,d=p.day,y=p.year;
  const out=[];
  const base={date:dateKey(y,m,d)};
  const add=(id,extra={})=>out.push({...DEFS[id],id,...base,key:extra.key||`${id}-${y}`,...extra});
  // 跨年/元旦（12/28–1/5）
  if((m===12&&d>=28)||(m===1&&d<=5)){
    const targetYear=m===12?y+1:y;
    add('newyear',{name:m===1?'元旦':'跨年',key:`newyear-${targetYear}`,targetYear});
  }
  // 圣诞、冬至
  if(m===12&&d>=24&&d<=26)add('christmas');
  if(m===12&&d>=21&&d<=22)add('winter');
  // 腊八、小年
  if(tableHit(LABA,y,p))add('laba');
  if(tableHit(XIAONIAN,y,p))add('xiaonian');
  // 春节（除夕到正月初六）
  const cny=CNY[y];
  if(cny){
    const c=dayOf(y,cny[0],cny[1]);
    const diff=Math.round((dayOf(y,m,d)-c)/MS_DAY);
    if(diff>=-1&&diff<=6)add('spring',{name:diff===-1?'除夕':'春节',key:`spring-${y}`,phase:diff});
    if(diff===14)add('lantern');
  }
  // 立春
  if(tableHit(LICHUN,y,p))add('lichun');
  // 固定日期/公历浮动节日
  if(m===2&&d===14)add('valentine');
  if(m===3&&d===8)add('women');
  if(m===3&&d===12)add('arbor');
  if(tableHit(LONGTAITOU,y,p))add('longtaitou');
  if(m===4&&d===1)add('fool');
  if(m===4&&d>=4&&d<=6)add('qingming');
  if(m===4&&d===23)add('reading');
  if(m===5&&d>=1&&d<=5)add('labour');
  if(m===5&&p.weekday===0&&d>=8&&d<=14)add('mother');
  if(m===6&&d===1)add('children');
  if(tableHit(DRAGON,y,p))add('dragon');
  if(m===6&&p.weekday===0&&d>=15&&d<=21)add('father');
  if(tableHit(QIXI,y,p))add('qixi');
  if(m===9&&d===10)add('teacher');
  if(tableHit(MID,y,p))add('midautumn');
  if(tableHit(CHONGYANG,y,p))add('chongyang');
  if(m===10&&d>=1&&d<=7)add('national');
  if(m===10&&d===31)add('halloween');
  if(m===11&&p.weekday===4&&d>=22&&d<=28)add('thanksgiving');
  return out;
}

export function getHoliday(now=new Date()){
  const p=realParts(now instanceof Date?now.getTime():now);
  return activeHolidaysOn(p)[0]||null;
}

function dateAtOffset(ms,offset){
  const p=realParts(ms);
  return new Date(Date.UTC(p.year,p.month-1,p.day)+offset*MS_DAY+12*3600000);
}

// 节日上下文：正在过的、3 天内要到的、3 天内刚过的，一起给 AI 做氛围提示。
export function holidayContexts(now=new Date()){
  const ms=now instanceof Date?now.getTime():now;
  const map=new Map();
  for(let off=-AFTERGLOW_DAYS;off<=LOOKAHEAD_DAYS;off++){
    const p=realParts(dateAtOffset(ms,off).getTime());
    for(const h of activeHolidaysOn(p)){
      const key=h.key||h.id;
      let item=map.get(key);
      if(!item){item={hits:{},firstOffset:off,lastOffset:off};map.set(key,item);}
      item.hits[off]=h;
      item.firstOffset=Math.min(item.firstOffset,off);
      item.lastOffset=Math.max(item.lastOffset,off);
    }
  }
  const out=[];
  for(const item of map.values()){
    const today=item.hits[0];
    if(today){
      out.push({...today,phase:'today',daysUntil:0,daysAgo:0});
      continue;
    }
    if(item.lastOffset<0){
      const after=item.hits[item.lastOffset];
      if(after)out.push({...after,phase:'after',daysUntil:0,daysAgo:-item.lastOffset});
      continue;
    }
    const before=item.hits[item.firstOffset];
    if(before)out.push({...before,phase:'before',daysUntil:item.firstOffset,daysAgo:0});
  }
  const rank={today:0,before:1,after:2};
  const order=h=>h.phase==='before'?h.daysUntil:h.phase==='after'?h.daysAgo:0;
  return out.sort((a,b)=>rank[a.phase]-rank[b.phase]||order(a)-order(b));
}

// 给 AI 的节日氛围提示：正在过节的当天，加上节日前的期待和节日后的余温。
export function holidayPrompt(now=new Date()){
  const contexts=holidayContexts(now);
  const lines=[];
  for(const h of contexts){
    if(h.phase==='today'){
      lines.push(`【${h.name}】${h.note}`);
    }else if(h.phase==='before'){
      const when=h.daysUntil===1?'明天':`再过${h.daysUntil}天`;
      const body=h.beforeNote||`${when}就是${h.name}了（${h.sub}）。镇上已经慢慢有了节日气氛，你可以提前想想那天想和谁一起过、准备点什么、想对谁说什么，说话做事也可以带一点期待。`;
      lines.push(`【${h.name}·${h.daysUntil===1?'明天':'还有'+h.daysUntil+'天'}】${body}`);
    }else{
      const when=h.daysAgo===1?'昨天':h.daysAgo===2?'前天':`${h.daysAgo}天前`;
      const body=h.afterNote||`${when}刚过${h.name}（${h.sub}），节日的余温还在。可以回味一下那天的开心事，把当时许下的心愿接着做下去，也可以和朋友们再聊聊那天的趣事。`;
      lines.push(`【${h.name}·余温】${body}`);
    }
  }
  return lines.join('\n');
}

export function holidayList(){
  return Object.entries(DEFS).map(([id,def])=>({id,emoji:def.emoji,name:def.name,sub:def.sub}));
}
