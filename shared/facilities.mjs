import {interiorFor} from './interiors.mjs';

// Facility use: when a resident does an activity inside a building, a matching
// room object is "used" and gives a small, visible bonus to needs.
export const FACILITY_RULES={
  sleep:{match:/床|沙发|躺椅|摇篮|吊床/,effects:{energy:15,fun:1},label:'休息'},
  eat:{match:/灶台|烤箱|冰箱|餐桌|餐椅|吧台|咖啡机|蛋糕柜|收银台|小圆桌|高脚凳|餐边柜|果盘|厨房|料理/,effects:{hunger:14,fun:2},label:'用餐'},
  cook:{match:/灶台|烤箱|冰箱|操作台|洗手池|储物柜|厨房|料理|烘焙/,effects:{hunger:12,fun:3},label:'做饭'},
  read:{match:/书架|书|阅读|手稿|杂志|报纸/,effects:{fun:9,energy:-1},label:'阅读'},
  exercise:{match:/跑步机|哑铃|杠铃|瑜伽|健身|器械|泳池|球场|篮球|单车/,effects:{fun:9,energy:-3},label:'运动'},
  shower:{match:/淋浴|浴缸|洗手池|洗衣机|马桶|洗漱/,effects:{energy:5,fun:2},label:'洗漱'},
  relax:{match:/电视|沙发|躺椅|落地灯|茶几|鱼缸|窗|地毯|吊椅/,effects:{fun:7,energy:4},label:'放松'},
  music:{match:/钢琴|吉他|唱片|音响|点唱|乐器|谱架/,effects:{fun:8,social:2},label:'音乐'},
  create:{match:/画架|画板|手工台|摄影|暗房|相机|画桌|工作台|电脑/,effects:{fun:9,energy:-1},label:'创作'},
  work:{match:/电脑|书桌|办公桌|工作台|收银台|咖啡机|文件|白板|柜台/,effects:{fun:1},label:'工作'},
  romance:{match:/沙发|窗|灯|床|餐桌/,effects:{social:5,fun:5},label:'相处'},
  family:{match:/沙发|餐桌|玩具|摇篮|床|书架/,effects:{social:6,fun:4},label:'陪伴'},
  shop:{match:/货架|收银|冷柜|柜台|货柜|展示/,effects:{fun:3},label:'购物'}
};
const RULE_ORDER=['sleep','cook','eat','read','exercise','shower','relax','music','create','work','romance','family','shop'];

const facilityNames=interior=>{
  const out=[];
  for(const floor of interior?.floors||[]){
    for(const room of floor.rooms||[]){
      for(const facility of room.facilities||[]){
        if(facility&&facility.name)out.push({name:String(facility.name),room:room.name||'',icon:facility.icon||''});
      }
    }
  }
  return out;
};

export function facilityForActivity(world,locationId,activity){
  const interior=interiorFor(world,locationId);
  if(!interior)return null;
  const list=facilityNames(interior);
  if(!list.length)return null;
  const candidates=[activity,...RULE_ORDER].filter((v,i,a)=>v&&a.indexOf(v)===i);
  for(const key of candidates){
    const rule=FACILITY_RULES[key];
    if(!rule)continue;
    const hit=list.find(f=>rule.match.test(f.name));
    if(hit)return {name:hit.name,room:hit.room,icon:hit.icon,activity:key,label:rule.label,effects:{...rule.effects}};
  }
  return null;
}
