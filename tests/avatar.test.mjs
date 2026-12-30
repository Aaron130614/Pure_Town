import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {avatarSvg} from '../public/avatar.js';
import {APPEARANCE_OPTIONS,DEFAULT_APPEARANCE} from '../shared/appearance.mjs';

// Bottom → top. The renderer must emit exactly these data-layer groups in this order.
const LAYER_ORDER=[
  'ground-shadow','back-hair','legs-shoes','lower-garment','torso','clothing-details',
  'arms-hands','neck','head-ears','face','front-hair','accessories'
];
const RECT=/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?)"\/>/g;

function parseLayers(svg){
  return [...svg.matchAll(/<g data-layer="([^"]+)">([\s\S]*?)<\/g>/g)].map(match=>({
    name:match[1],
    rects:[...match[2].matchAll(RECT)].map(r=>({
      x:Number(r[1]),y:Number(r[2]),w:Number(r[3]),h:Number(r[4]),fill:r[5]
    }))
  }));
}

function assertValidSprite(svg,context){
  assert.equal(svg.includes('NaN'),false,context+' 出现 NaN');
  assert.equal(svg.includes('undefined'),false,context+' 出现 undefined');
  assert.match(svg,/^<svg class="avatar-svg /,context);
  assert.match(svg,/viewBox="0 0 48 64"/,context);
  assert.match(svg,/width="48" height="64"/,context);
  assert.match(svg,/role="img"/,context);
  const layers=parseLayers(svg);
  assert.deepEqual(layers.map(l=>l.name),LAYER_ORDER,context+' 图层顺序不正确');
  for(const layer of layers){
    for(const rect of layer.rects){
      assert.ok(rect.x>=0&&rect.y>=0&&rect.w>0&&rect.h>0&&rect.x+rect.w<=48&&rect.y+rect.h<=64,
        `${context} ${layer.name} 图层有像素越出 48×64 画布`);
    }
  }
  return layers;
}

test('新人物立绘：48×64 像素、导出 API、12 层顺序与完整像素输出',()=>{
  const svg=avatarSvg(
    {...DEFAULT_APPEARANCE,skin:'honey',hair:'long',hairColor:'blue',top:'coat',topColor:'lilac',bottom:'wide',bottomColor:'charcoal',accessory:'scarf'},
    {label:'测试',className:'demo'}
  );
  assert.match(svg,/^<svg class="avatar-svg demo" viewBox="0 0 48 64" width="48" height="64"/);
  assert.match(svg,/aria-label="测试"/);
  assert.match(svg,/role="img"/);
  assert.ok((svg.match(/<rect /g)||[]).length>150,'像素数量不足，细节可能丢失');
  const layers=assertValidSprite(svg,'示例居民');
  for(const layer of layers) assert.ok(layer.rects.length>0,layer.name+' 层不应为空');
  // The module must keep its relative shared-appearance import so it runs in browser and Node.
  const source=readFileSync(fileURLToPath(new URL('../public/avatar.js',import.meta.url)),'utf8');
  assert.match(source,/from '\.\.\/shared\/appearance\.mjs'/);
});

test('全部 8 组外观选项都能渲染，且没有 NaN/undefined',()=>{
  const groups=Object.keys(APPEARANCE_OPTIONS);
  assert.equal(groups.length,8);
  let count=0;
  for(const [group,options] of Object.entries(APPEARANCE_OPTIONS)){
    assert.ok(options.length>0,group+' 组没有可选项');
    for(const option of options){
      // Keep a scarf on for the other groups so every layer gets exercised; for the
      // accessory group itself, "不戴" is the one case that should leave the layer empty.
      const base={...DEFAULT_APPEARANCE,accessory:group==='accessory'?option.id:'scarf'};
      const svg=avatarSvg({...base,[group]:option.id},{label:option.name});
      assert.match(svg,new RegExp(`aria-label="${option.name}"`),`${group}=${option.id} 的 label 丢失`);
      assert.ok((svg.match(/<rect /g)||[]).length>150,`${group}=${option.id} 像素数量不足`);
      const layers=assertValidSprite(svg,`${group}=${option.id}`);
      for(const layer of layers){
        // "不戴" deliberately leaves the accessories layer empty.
        if(layer.name==='accessories'&&group==='accessory'&&option.id==='none') continue;
        assert.ok(layer.rects.length>0,`${group}=${option.id} 的 ${layer.name} 层为空`);
      }
      count++;
    }
  }
  const total=Object.values(APPEARANCE_OPTIONS).reduce((n,list)=>n+list.length,0);
  assert.equal(count,total);
  assert.equal(total,48,'8 组外观共 48 个选项');
});

test('头身比约 30%：头部 19px，前发永远停在袖口上方，长发不盖手',()=>{
  // Head = top of front hair → bottom of head/ears group, measured on the 64px canvas.
  const layers=parseLayers(avatarSvg(DEFAULT_APPEARANCE));
  const hairTop=Math.min(...layers.find(l=>l.name==='front-hair').rects.map(r=>r.y));
  const chin=Math.max(...layers.find(l=>l.name==='head-ears').rects.map(r=>r.y+r.h));
  const headHeight=chin-hairTop;
  assert.equal(headHeight,19);
  assert.ok(headHeight>=64*0.28&&headHeight<=64*0.32,`头部 ${headHeight}px 不在 48×64 的 28–32% 内`);

  // Fixed hair styles: cap top = row 4, chin = row 22 (exclusive 23) → 19px.
  for(const hair of ['short','bob','long','buzz']){
    const stack=parseLayers(avatarSvg({...DEFAULT_APPEARANCE,hair}));
    const top=Math.min(...stack.find(l=>l.name==='front-hair').rects.map(r=>r.y));
    const bottom=Math.max(...stack.find(l=>l.name==='head-ears').rects.map(r=>r.y+r.h));
    assert.equal(bottom-top,19,`${hair} 头部高度`);
  }

  // Front hair (locks, fringe, curls) must stop above the cuffs (row 38) and hands (rows 41–45).
  for(const hair of APPEARANCE_OPTIONS.hair){
    const stack=parseLayers(avatarSvg({...DEFAULT_APPEARANCE,hair:hair.id}));
    const front=stack.find(l=>l.name==='front-hair').rects;
    const frontBottom=Math.max(...front.map(r=>r.y+r.h));
    assert.ok(frontBottom<=37,`${hair.id} 的前发下沿到第 ${frontBottom} 行，压到袖口或手了`);
  }

  // Long hair hangs behind the torso/arms; hands stay in the top-most body layer.
  for(const top of APPEARANCE_OPTIONS.top){
    const stack=parseLayers(avatarSvg({...DEFAULT_APPEARANCE,hair:'long',top:top.id}));
    const back=stack.find(l=>l.name==='back-hair').rects;
    const arms=stack.find(l=>l.name==='arms-hands').rects;
    const hands=arms.filter(r=>r.y>=41&&r.y+r.h<=46);
    assert.ok(hands.length>=8,`${top.id} 的手部像素缺失`);
    assert.ok(Math.max(...back.map(r=>r.y+r.h))>=50,`${top.id} 的长发后发应垂到身后`);
  }
});

test('配饰叠加：帽子压头发、围巾压脖子、眼镜压五官、猫耳在最顶',()=>{
  const accessoryRects=(accessory,name)=>parseLayers(
    avatarSvg({...DEFAULT_APPEARANCE,hair:'long',accessory})
  ).find(l=>l.name===name).rects;

  assert.equal(accessoryRects('none','accessories').length,0);

  const beanie=accessoryRects('beanie','accessories');
  assert.ok(beanie.some(r=>r.y<=3),'毛线帽应盖住头顶');
  assert.ok(beanie.some(r=>r.y<=9&&r.y+r.h>=11&&r.x<=12&&r.x+r.w>=35),'毛线帽帽檐应盖住额发');

  const scarf=accessoryRects('scarf','accessories');
  assert.ok(scarf.some(r=>r.y<=24&&r.y+r.h>=27&&r.x<=17&&r.x+r.w>=30),'围巾应包住脖子');

  const glasses=accessoryRects('glasses','accessories');
  assert.ok(glasses.some(r=>r.y>=13&&r.y<=18&&r.x<=15&&r.x+r.w>=20),'左镜框应压在眼睛上');
  assert.ok(glasses.some(r=>r.y>=13&&r.y<=18&&r.x<=26&&r.x+r.w>=32),'右镜框应压在眼睛上');

  assert.ok(accessoryRects('catEars','accessories').some(r=>r.y===0),'猫耳应位于最顶部');
  assert.ok(accessoryRects('headphones','accessories').some(r=>r.y===2),'耳机头梁应盖在头发上');
});

test('发型 × 上衣 × 下装 × 配饰 共 720 种组合都能渲染',()=>{
  let count=0;
  for(const hair of APPEARANCE_OPTIONS.hair){
    for(const top of APPEARANCE_OPTIONS.top){
      for(const bottom of APPEARANCE_OPTIONS.bottom){
        for(const accessory of APPEARANCE_OPTIONS.accessory){
          const svg=avatarSvg({...DEFAULT_APPEARANCE,hair:hair.id,top:top.id,bottom:bottom.id,accessory:accessory.id});
          const context=`${hair.id}/${top.id}/${bottom.id}/${accessory.id}`;
          assert.equal(svg.includes('NaN'),false,context+' 出现 NaN');
          assert.equal(svg.includes('undefined'),false,context+' 出现 undefined');
          const layers=parseLayers(svg);
          assert.deepEqual(layers.map(l=>l.name),LAYER_ORDER,context+' 图层顺序');
          count++;
        }
      }
    }
  }
  assert.equal(count,6*5*4*6);
});

test('默认参数与 aria-label 转义',()=>{
  const svg=avatarSvg(undefined,{label:'A&B"<x>'});
  assert.match(svg,/aria-label="A&amp;B&quot;&lt;x&gt;"/);
  assertValidSprite(svg,'默认参数');
  // Unknown appearance values fall back to the default instead of breaking.
  const fallback=avatarSvg({skin:'???',hair:'???',top:'???',accessory:'???'});
  assertValidSprite(fallback,'未知外观');
});
