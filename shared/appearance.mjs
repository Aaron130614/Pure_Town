export const APPEARANCE_OPTIONS={
  skin:[
    {id:'porcelain',name:'瓷白',color:'#f7d8b8'},
    {id:'peach',name:'蜜桃',color:'#efbf98'},
    {id:'honey',name:'蜂蜜',color:'#d9a171'},
    {id:'umber',name:'深棕',color:'#a56d4e'},
    {id:'cocoa',name:'可可',color:'#744a3b'}
  ],
  hair:[
    {id:'short',name:'短发'},
    {id:'bob',name:'波波头'},
    {id:'long',name:'长发'},
    {id:'bun',name:'丸子头'},
    {id:'curly',name:'卷发'},
    {id:'buzz',name:'寸头'}
  ],
  hairColor:[
    {id:'ink',name:'墨黑',color:'#2d2731'},
    {id:'chestnut',name:'栗棕',color:'#6f4631'},
    {id:'honey',name:'浅金',color:'#d9a65c'},
    {id:'rose',name:'玫瑰粉',color:'#c96b7c'},
    {id:'mint',name:'薄荷绿',color:'#6dab96'},
    {id:'blue',name:'雾蓝',color:'#5f7ea8'},
    {id:'silver',name:'银灰',color:'#b7b9c2'},
    {id:'violet',name:'紫藤',color:'#8b6aa8'}
  ],
  top:[
    {id:'hoodie',name:'卫衣'},
    {id:'shirt',name:'衬衫'},
    {id:'sweater',name:'毛衣'},
    {id:'overalls',name:'背带裤'},
    {id:'coat',name:'外套'}
  ],
  topColor:[
    {id:'moss',name:'苔绿',color:'#4e7f58'},
    {id:'coral',name:'珊瑚',color:'#db7259'},
    {id:'butter',name:'奶油黄',color:'#e8c167'},
    {id:'sky',name:'天空蓝',color:'#6b9fbe'},
    {id:'lilac',name:'丁香紫',color:'#9a80b5'},
    {id:'cream',name:'燕麦',color:'#e9dcc0'},
    {id:'ink',name:'墨蓝',color:'#34465f'},
    {id:'rose',name:'豆沙',color:'#b65c75'}
  ],
  bottom:[
    {id:'jeans',name:'长裤'},
    {id:'shorts',name:'短裤'},
    {id:'skirt',name:'半身裙'},
    {id:'wide',name:'阔腿裤'}
  ],
  bottomColor:[
    {id:'denim',name:'牛仔蓝',color:'#4d6582'},
    {id:'charcoal',name:'炭灰',color:'#454a55'},
    {id:'sand',name:'卡其',color:'#b69b74'},
    {id:'forest',name:'松绿',color:'#3d5f4d'},
    {id:'plum',name:'梅子',color:'#6b4d62'},
    {id:'cream',name:'米白',color:'#e2d6bd'}
  ],
  accessory:[
    {id:'none',name:'不戴'},
    {id:'glasses',name:'眼镜'},
    {id:'beanie',name:'毛线帽'},
    {id:'headphones',name:'耳机'},
    {id:'scarf',name:'围巾'},
    {id:'catEars',name:'猫耳'}
  ]
};

export const DEFAULT_APPEARANCE={
  skin:'peach',hair:'bob',hairColor:'chestnut',top:'hoodie',topColor:'moss',
  bottom:'jeans',bottomColor:'denim',accessory:'none'
};

const pick=(group,value,fallback)=>
  (APPEARANCE_OPTIONS[group]||[]).some(o=>o.id===value)?value:fallback;

export function normalizeAppearance(input){
  const raw=input&&typeof input==='object'?input:{};
  return {
    skin:pick('skin',raw.skin,DEFAULT_APPEARANCE.skin),
    hair:pick('hair',raw.hair,DEFAULT_APPEARANCE.hair),
    hairColor:pick('hairColor',raw.hairColor,DEFAULT_APPEARANCE.hairColor),
    top:pick('top',raw.top,DEFAULT_APPEARANCE.top),
    topColor:pick('topColor',raw.topColor,DEFAULT_APPEARANCE.topColor),
    bottom:pick('bottom',raw.bottom,DEFAULT_APPEARANCE.bottom),
    bottomColor:pick('bottomColor',raw.bottomColor,DEFAULT_APPEARANCE.bottomColor),
    accessory:pick('accessory',raw.accessory,DEFAULT_APPEARANCE.accessory)
  };
}

// 稳定、可复现的外观指纹；用于识别“所有角色都是默认外观”并存档去重。
export function appearanceSignature(input){
  const a=normalizeAppearance(input);
  return [a.skin,a.hair,a.hairColor,a.top,a.topColor,a.bottom,a.bottomColor,a.accessory].join('|');
}

// AI 自动创建的居民不能全都长成默认样：用名字/ID 做稳定种子，生成各不相同的外观。
export function uniqueAppearance(seed=''){
  const hash=(text)=>{
    let h=2166136261>>>0;
    for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619)>>>0}
    return h;
  };
  const base=String(seed||'resident');
  const choose=(group,index,salt)=>{
    const options=APPEARANCE_OPTIONS[group]||[];
    const h=hash(`${base}:${salt}:${index}`);
    return options[h%options.length]?.id;
  };
  const a={
    skin:choose('skin',0,'skin'),
    hair:choose('hair',1,'hair'),
    hairColor:choose('hairColor',2,'hairColor'),
    top:choose('top',3,'top'),
    topColor:choose('topColor',4,'topColor'),
    bottom:choose('bottom',5,'bottom'),
    bottomColor:choose('bottomColor',6,'bottomColor'),
    accessory:choose('accessory',7,'accessory')
  };
  // 避免恰好抽成默认整套；重复就再摇一次后半段。
  if(appearanceSignature(a)===appearanceSignature(DEFAULT_APPEARANCE)){
    a.hair=choose('hair',8,'hair2');
    a.topColor=choose('topColor',9,'topColor2');
  }
  return a;
}
