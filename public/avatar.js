import {APPEARANCE_OPTIONS,normalizeAppearance} from '../shared/appearance.mjs';

const option=(group,id)=>APPEARANCE_OPTIONS[group].find(o=>o.id===id)||APPEARANCE_OPTIONS[group][0];
const hexToRgb=hex=>{
  const value=hex.replace('#','');
  return [parseInt(value.slice(0,2),16),parseInt(value.slice(2,4),16),parseInt(value.slice(4,6),16)];
};
const shade=(hex,amount)=>{
  const [r,g,b]=hexToRgb(hex);
  const f=v=>Math.max(0,Math.min(255,Math.round(v+amount))).toString(16).padStart(2,'0');
  return '#'+f(r)+f(g)+f(b);
};
const mix=(a,b,t)=>{
  const A=hexToRgb(a),B=hexToRgb(b);
  return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('');
};
const lum=hex=>{const [r,g,b]=hexToRgb(hex);return .299*r+.587*g+.114*b;};

const DARK='#2a2530';
const WHITE='#fffdf4';
const SOLE='#f3ead6';
const GOLD='#f2dfaa';
const GOLD_DARK='#b2914f';
const FRAME='#5e4234';

// Renders a 48×64 layered chibi pixel character. Everything is a plain <rect> so the
// sprite stays crisp at any scale and can be embedded or rasterised by headless tools.
// Layer order (bottom → top):
//   ground shadow → back hair → legs/shoes → lower garment → torso → clothing details
//   → arms/hands → neck → head/ears → face → front hair → accessories.
// Proportions: skull block 16px, with hair 19px = ~30% of the 64px canvas; torso 17px,
// legs 14px, shoes 6px. Hair sits behind the arms except for the short front locks,
// which stop at row 29 — well above the cuffs (row 38) and hands (rows 41–44).
export function avatarSvg(input,{label='',className=''}={}){
  const a=normalizeAppearance(input);
  const skin=option('skin',a.skin).color;
  const skinLight=shade(skin,22);
  const skinShade=shade(skin,-24);
  const skinDeep=shade(skin,-52);
  const hair=option('hairColor',a.hairColor).color;
  const hairLight=shade(hair,32);
  const hairDark=shade(hair,-36);
  const hairDeep=shade(hair,-60);
  const top=option('topColor',a.topColor).color;
  const topLight=shade(top,28);
  const topDark=shade(top,-36);
  const topDeep=shade(top,-60);
  const bottom=option('bottomColor',a.bottomColor).color;
  const bottomLight=shade(bottom,26);
  const bottomDark=shade(bottom,-36);
  const shoe=shade(bottom,-50);
  const shoeLight=shade(shoe,34);
  const blush='#e36d6140';
  const mouth=mix(shade(skin,-62),'#b64a45',.5);
  const brow=hairDeep;
  const innerEar='#e59a8e';
  const lightTop=lum(top)>168;
  // The scarf is a tonal variant of the top colour so it stays distinct against coats.
  const scarfBase=lum(top)>160?shade(top,-38):shade(top,20);
  const scarfLight=shade(scarfBase,26);
  const scarfDark=shade(scarfBase,-34);
  const cord=lightTop?topDeep:WHITE;
  const shirtCuff=a.top==='shirt'||a.top==='overalls';
  const cuffFill=shirtCuff?WHITE:topDark;
  const cuffSeam=shirtCuff?topDark:topDeep;
  const button=lightTop?topDeep:WHITE;
  const eyeGlow='#8a5748';

  const groups=[];
  let cur=[];
  const begin=name=>{cur=[];groups.push({name,rects:cur});};
  const r=(x,y,w,h,fill)=>{cur.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`);};
  // Mirrors a rectangle across the sprite's centre line (x = 24).
  const pair=(x,y,w,h,fill)=>{r(x,y,w,h,fill);r(48-x-w,y,w,h,fill);};

  // ───────────────────────── ground shadow ─────────────────────────
  begin('ground-shadow');
  r(15,61,18,1,'#0000001c');
  r(12,62,24,1,'#0000002a');
  r(17,63,14,1,'#00000014');

  // ───────────────────────── back hair (behind torso) ─────────────────────────
  begin('back-hair');
  if(a.hair==='long'){
    r(9,5,30,7,DARK);
    r(6,10,36,34,DARK);
    r(7,42,34,8,DARK);
    r(8,48,12,7,DARK);
    r(28,48,12,7,DARK);
    r(10,6,28,6,hair);
    r(7,11,34,32,hair);
    r(8,43,32,6,hair);
    r(9,49,10,5,hair);
    r(29,49,10,5,hair);
    r(7,13,1,28,hairLight);
    r(8,16,1,20,hairLight);
    r(10,20,1,16,shade(hair,18));
    r(39,14,1,28,hairDark);
    r(40,16,1,24,hairDark);
    r(9,45,1,7,hairLight);
    r(38,46,1,6,hairDark);
    r(9,53,7,1,hairDark);
    r(32,53,7,1,hairDark);
  }else if(a.hair==='curly'){
    r(10,5,28,6,DARK);
    r(7,9,34,18,DARK);
    r(7,25,34,8,DARK);
    r(8,32,8,4,DARK);
    r(20,33,8,3,DARK);
    r(32,32,8,4,DARK);
    r(11,6,26,5,hair);
    r(8,9,32,17,hair);
    r(8,26,32,6,hair);
    r(9,32,6,2,hair);
    r(21,33,6,1,hair);
    r(33,32,6,2,hair);
    r(8,14,2,2,hairDark);
    r(38,18,2,2,hairDark);
    r(9,22,2,2,hairDark);
    r(37,12,2,3,hairDark);
    r(10,33,2,1,hairDark);
    r(34,33,2,1,hairDark);
    r(9,12,3,1,hairLight);
    r(33,13,2,1,hairLight);
    r(9,20,2,1,hairLight);
    r(37,25,2,1,hairLight);
    r(12,29,2,2,hairDark);
  }else if(a.hair==='bob'){
    r(9,5,30,5,DARK);
    r(8,9,32,15,DARK);
    r(7,22,34,5,DARK);
    r(9,26,7,3,DARK);
    r(32,26,7,3,DARK);
    r(10,6,28,4,hair);
    r(9,10,30,13,hair);
    r(8,23,32,3,hair);
    r(10,26,5,2,hair);
    r(33,26,5,2,hair);
    r(9,13,1,10,hairLight);
    r(38,14,1,10,hairDark);
    r(18,6,3,1,hairLight);
  }else if(a.hair==='short'){
    r(12,5,24,14,DARK);
    r(14,18,20,6,DARK);
    r(13,6,22,12,hair);
    r(15,19,18,5,hair);
    r(29,8,4,6,hairDark);
    r(13,12,1,5,hairLight);
  }else if(a.hair==='bun'){
    r(12,5,24,14,DARK);
    r(14,18,20,6,DARK);
    r(13,6,22,12,hair);
    r(15,19,18,4,hair);
    r(29,8,4,6,hairDark);
  }else{ // buzz
    r(12,5,24,13,DARK);
    r(14,17,20,7,DARK);
    r(13,6,22,11,hair);
    r(15,18,18,5,hair);
    r(28,8,5,6,hairDark);
  }

  // ───────────────────────── legs / socks / shoes ─────────────────────────
  begin('legs-shoes');
  // bare legs
  pair(17,42,7,15,DARK);
  pair(18,43,5,13,skin);
  pair(18,43,1,10,skinLight);
  pair(22,43,1,10,skinShade);
  // socks (visible for shorts / skirts; hidden under trousers)
  pair(18,53,5,3,WHITE);
  pair(18,53,5,1,top);
  // chunky sneakers — outlines
  r(15,56,9,5,DARK);
  r(14,58,10,4,DARK);
  r(24,56,9,5,DARK);
  r(24,58,10,4,DARK);
  // sneakers — body
  r(16,57,7,1,shoe);
  r(15,58,8,2,shoe);
  r(25,57,7,1,shoe);
  r(25,58,8,2,shoe);
  // tongues, laces, toe caps
  r(19,57,3,1,topLight);
  r(26,57,3,1,topLight);
  r(17,58,2,1,shoeLight);
  r(29,58,2,1,shoeLight);
  r(18,58,1,1,WHITE);
  r(20,58,1,1,WHITE);
  r(27,58,1,1,WHITE);
  r(29,58,1,1,WHITE);
  r(16,59,2,1,shade(shoe,18));
  r(30,59,2,1,shade(shoe,18));
  // soles
  r(15,60,8,1,SOLE);
  r(25,60,8,1,SOLE);
  r(16,60,3,1,'#ffffffcc');
  r(29,60,3,1,'#ffffffcc');
  r(18,60,2,1,'#d9cdb4');
  r(28,60,2,1,'#d9cdb4');

  // ───────────────────────── lower garment (over legs) ─────────────────────────
  begin('lower-garment');
  if(a.bottom==='jeans'){
    r(16,42,16,15,DARK);
    r(17,43,6,11,bottom);
    r(25,43,6,11,bottom);
    // rolled cuffs
    r(17,54,6,1,bottomDark);
    r(25,54,6,1,bottomDark);
    r(17,55,6,1,bottomLight);
    r(25,55,6,1,bottomLight);
    pair(17,43,1,10,bottomLight);
    pair(22,43,1,10,bottomDark);
    // front pockets
    pair(17,43,4,1,bottomDark);
    pair(21,44,1,2,bottomDark);
    // knees and stitching
    pair(19,48,2,1,bottomLight);
    pair(18,52,4,1,bottomLight);
  }else if(a.bottom==='wide'){
    r(15,42,18,15,DARK);
    r(14,52,20,5,DARK);
    r(16,43,7,10,bottom);
    r(25,43,7,10,bottom);
    r(15,53,8,3,bottom);
    r(25,53,8,3,bottom);
    pair(16,43,1,10,bottomLight);
    pair(22,43,1,10,bottomDark);
    pair(15,53,1,3,bottomLight);
    pair(22,53,1,3,bottomDark);
    // creases
    r(19,45,1,9,bottomDark);
    r(28,45,1,9,bottomDark);
    // rolled hems
    pair(15,54,8,1,bottomDark);
    pair(15,55,8,1,bottomLight);
    // front pockets
    pair(17,43,4,1,bottomDark);
    pair(21,44,1,2,bottomDark);
  }else if(a.bottom==='shorts'){
    r(15,42,18,8,DARK);
    r(16,43,7,5,bottom);
    r(25,43,7,5,bottom);
    r(16,48,7,1,bottomLight);
    r(25,48,7,1,bottomLight);
    pair(16,43,1,5,bottomLight);
    pair(22,43,1,5,bottomDark);
    // pockets + drawcord
    pair(17,43,4,1,bottomDark);
    pair(21,44,1,2,bottomDark);
    pair(22,47,2,1,bottomDark);
    // cast shadow on thighs
    r(18,50,5,1,skinShade);
    r(25,50,5,1,skinShade);
  }else{ // skirt
    r(16,42,16,4,DARK);
    r(14,46,20,3,DARK);
    r(12,49,24,3,DARK);
    r(17,43,14,3,bottom);
    r(15,46,18,3,bottom);
    r(13,49,22,2,bottom);
    // side shading
    r(17,43,1,3,bottomLight);
    r(30,43,1,3,bottomDark);
    r(15,46,1,3,bottomLight);
    r(32,46,1,3,bottomDark);
    r(13,49,1,2,bottomLight);
    r(34,49,1,2,bottomDark);
    // pleats
    r(19,44,1,7,bottomDark);
    r(24,44,1,7,bottomDark);
    r(29,44,1,7,bottomDark);
    r(21,46,1,4,shade(bottom,-20));
    r(27,46,1,4,shade(bottom,-20));
    // hem trim
    r(13,50,22,1,bottomLight);
    // cast shadow on legs
    r(18,52,5,1,skinShade);
    r(25,52,5,1,skinShade);
  }

  // ───────────────────────── torso ─────────────────────────
  begin('torso');
  r(15,26,18,17,DARK);
  r(16,27,16,15,top);
  r(16,28,1,12,topLight);
  r(30,27,2,15,topDark);
  r(16,27,2,1,topLight);
  r(16,40,16,2,topDark);
  r(16,41,16,1,topDeep);

  // ───────────────────────── clothing details ─────────────────────────
  begin('clothing-details');
  if(a.top==='hoodie'){
    // hood bunched around the neck
    r(15,25,18,4,DARK);
    r(16,26,16,2,top);
    r(16,26,16,1,topLight);
    r(19,27,10,1,topDark);
    // drawstrings
    r(20,29,1,6,cord);
    r(27,29,1,6,cord);
    r(20,35,1,1,topDeep);
    r(27,35,1,1,topDeep);
    // kangaroo pocket
    r(19,34,10,1,topDark);
    r(18,35,12,4,shade(top,-15));
    r(18,35,1,4,topDark);
    r(29,35,1,4,topDark);
    r(19,39,10,1,topDark);
    r(20,36,2,1,shade(top,18));
    r(26,37,2,1,shade(top,-6));
    // ribbed hem
    r(16,40,16,2,topDark);
    r(16,40,16,1,shade(top,-18));
    for(const gx of [18,21,24,27,30]) r(gx,40,1,2,topDeep);
  }else if(a.top==='shirt'){
    // open collar with a little V of skin
    r(21,26,6,1,skin);
    r(21,27,6,1,skin);
    r(22,28,4,1,skin);
    r(23,29,2,1,skinShade);
    pair(17,26,4,3,WHITE);
    pair(18,29,3,2,WHITE);
    r(17,29,1,1,topDark);
    r(30,29,1,1,topDark);
    pair(21,27,1,3,topDark);
    // button placket
    r(22,30,4,12,topLight);
    r(22,30,1,11,topDark);
    r(25,30,1,11,topDark);
    for(const by of [32,36,39]){
      r(23,by,2,2,button);
      r(24,by+1,1,1,lightTop?shade(button,36):topDark);
    }
    // chest pocket
    r(26,31,5,1,topDark);
    r(26,32,1,4,topDark);
    r(30,32,1,4,topDark);
    r(26,36,5,1,topDark);
    r(27,32,3,4,topLight);
    r(27,32,3,1,shade(top,48));
    // hem + side seams
    r(16,40,16,1,topLight);
    pair(17,40,1,2,topDark);
  }else if(a.top==='sweater'){
    // ribbed crew neck
    r(17,25,14,4,DARK);
    r(18,26,12,2,topDark);
    for(const rx of [19,22,25,28]) r(rx,26,1,2,topLight);
    // knit dashes
    for(const kx of [18,22,26]) r(kx,31,2,1,shade(top,-22));
    for(const kx of [20,24,28]) r(kx,34,2,1,shade(top,-22));
    for(const kx of [18,22,26]) r(kx,37,2,1,shade(top,-22));
    // tidy centre rib
    r(24,29,1,10,shade(top,-18));
    r(24,31,1,1,topLight);
    r(24,36,1,1,topLight);
    // ribbed hem
    r(16,39,16,3,topDark);
    r(16,39,16,1,shade(top,-18));
    for(const gx of [18,21,24,27,30]) r(gx,39,1,3,topDeep);
  }else if(a.top==='overalls'){
    // shirt peeking through the neckline
    r(21,26,6,1,topLight);
    r(21,27,6,2,topLight);
    r(22,28,4,1,topDark);
    // straps
    pair(18,25,4,5,DARK);
    pair(19,26,2,3,bottom);
    pair(19,26,1,3,bottomLight);
    // bib
    r(18,29,12,12,DARK);
    r(19,30,10,10,bottom);
    r(19,30,1,10,bottomLight);
    r(28,30,1,10,bottomDark);
    // bib pocket
    r(21,32,6,1,bottomDark);
    r(21,33,1,5,bottomDark);
    r(26,33,1,5,bottomDark);
    r(21,38,6,1,bottomDark);
    r(22,33,4,5,shade(bottom,-16));
    r(22,34,4,1,bottomLight);
    // brass buttons where straps meet the bib
    pair(19,29,2,2,GOLD);
    pair(20,30,1,1,GOLD_DARK);
    // waistband
    r(16,40,16,2,bottomDark);
    r(16,40,16,1,bottom);
    r(17,40,1,2,shade(bottom,-18));
    r(30,40,1,2,shade(bottom,-18));
    pair(18,40,1,1,GOLD);
  }else{ // coat
    // shirt V under the lapels
    r(22,26,4,3,WHITE);
    r(23,29,2,2,WHITE);
    r(24,29,1,1,shade(WHITE,-22));
    r(23,31,2,1,topDeep);
    // lapels
    pair(18,26,4,2,topLight);
    pair(19,28,3,2,topLight);
    pair(20,30,2,2,topLight);
    pair(21,32,1,1,topLight);
    // lapel seams
    r(21,27,1,2,topDark);
    r(26,27,1,2,topDark);
    r(21,29,1,2,topDark);
    r(26,29,1,2,topDark);
    r(22,31,1,2,topDark);
    r(25,31,1,2,topDark);
    // double-breasted buttons
    for(const by of [33,35]){
      pair(20,by,2,2,GOLD);
      pair(21,by+1,1,1,GOLD_DARK);
    }
    r(24,32,1,5,topDark);
    // belt + buckle
    r(16,37,16,2,shade(top,-52));
    r(16,37,16,1,shade(top,-40));
    r(21,37,6,2,GOLD);
    r(22,37,1,1,'#fff3c4');
    r(23,38,2,1,GOLD_DARK);
    // flap pockets
    pair(17,39,5,2,topDark);
    pair(17,39,5,1,shade(top,-18));
    pair(19,40,1,1,GOLD);
    r(24,39,1,2,topDark);
    // long coat tail over the legs
    r(15,42,18,7,DARK);
    r(16,43,16,5,top);
    r(16,43,2,5,topLight);
    r(29,43,3,5,topDark);
    r(17,46,7,1,shade(top,-16));
    r(25,46,6,1,topDark);
    r(23,46,2,3,DARK);
    r(16,47,16,1,topDark);
  }

  // ───────────────────────── arms / hands ─────────────────────────
  begin('arms-hands');
  pair(9,28,7,18,DARK);
  // sleeves
  pair(10,29,5,9,top);
  pair(10,29,1,8,topLight);
  pair(14,29,1,9,topDark);
  pair(11,29,3,1,shade(top,14));
  // cuffs
  pair(10,38,5,1,cuffSeam);
  pair(10,39,5,2,cuffFill);
  if(shirtCuff){
    pair(10,39,1,2,WHITE);
    pair(13,39,1,2,shade(top,26));
    pair(14,39,1,1,topDark);
    pair(13,40,1,1,topDark);
  }else if(a.top==='coat'){
    pair(10,39,5,1,shade(top,-14));
    pair(11,39,1,2,topDark);
    pair(13,39,1,2,topDark);
    pair(12,40,1,1,GOLD);
  }else{
    pair(11,39,1,2,topDeep);
    pair(13,39,1,2,topDeep);
  }
  // hands
  pair(10,41,5,4,skin);
  pair(10,44,5,1,skinShade);
  pair(11,41,3,1,skinLight);
  pair(12,42,1,2,skinShade);
  pair(14,41,1,1,skinShade);
  pair(14,44,1,1,skinDeep);

  // ───────────────────────── neck ─────────────────────────
  begin('neck');
  r(21,22,6,4,skinShade);
  r(22,23,4,3,skin);
  r(22,25,4,1,skinShade);
  r(21,24,1,1,skinDeep);
  r(26,24,1,1,skinDeep);

  // ───────────────────────── head / ears ─────────────────────────
  begin('head-ears');
  // ears
  pair(10,15,4,5,DARK);
  pair(11,16,2,3,skin);
  pair(11,17,1,1,skinShade);
  pair(12,16,1,1,skinLight);
  // skull: 16px block (rows 7–22); hair adds 3px above → head ≈ 19/64 ≈ 30%
  r(14,7,20,16,DARK);
  r(13,9,22,12,DARK);
  r(15,8,18,14,skin);
  r(14,10,20,10,skin);
  // soft face shading
  r(31,12,2,8,skinShade);
  r(14,13,1,6,skinShade);
  r(18,21,12,1,shade(skin,-14));
  r(16,10,16,1,shade(skin,-8));

  // ───────────────────────── face ─────────────────────────
  begin('face');
  // brows — soft and flat so the resting face reads friendly
  pair(16,12,4,1,brow);
  // eyes: dark, rounded, with a small highlight and a warm lower glint
  pair(17,14,3,4,DARK);
  pair(17,15,1,1,WHITE);
  pair(19,16,1,1,'#f3d9b8');
  pair(18,17,1,1,eyeGlow);
  // nose
  r(23,18,2,1,skinShade);
  r(24,19,1,1,skinDeep);
  // cheeks
  r(15,18,3,2,blush);
  r(30,18,3,2,blush);
  r(15,18,1,1,'#ffd9c4aa');
  r(32,18,1,1,'#ffd9c4aa');
  // smile
  r(21,19,1,1,mouth);
  r(26,19,1,1,mouth);
  r(22,20,4,1,mouth);
  r(23,20,2,1,shade(mouth,26));

  // ───────────────────────── front hair ─────────────────────────
  begin('front-hair');
  if(a.hair==='short'){
    // rounded cap (top row 4)
    r(13,4,22,4,DARK);
    r(12,6,24,3,DARK);
    r(14,5,20,2,hair);
    // side tufts
    pair(11,6,3,7,DARK);
    pair(12,7,2,5,hair);
    // parted fringe
    r(13,7,22,2,hair);
    r(14,9,4,2,hair);
    r(29,9,4,2,hair);
    r(15,11,2,1,hair);
    r(30,11,2,1,hair);
    r(21,9,6,2,hair);
    r(22,11,4,1,hair);
    // shine + strands
    r(16,5,7,1,hairLight);
    r(14,6,2,1,hairLight);
    r(24,5,2,1,hairLight);
    r(21,5,1,2,hairDark);
    r(27,5,1,2,hairDark);
    r(15,11,2,1,hairDark);
    r(30,11,2,1,hairDark);
    r(22,11,4,1,shade(hair,-20));
    r(18,9,2,1,hairDark);
    r(27,9,2,1,hairDark);
  }else if(a.hair==='bob'){
    r(13,4,22,4,DARK);
    r(12,6,24,3,DARK);
    r(14,5,20,2,hair);
    // blunt fringe
    r(13,7,22,1,hair);
    r(14,8,20,2,hair);
    r(15,10,3,1,hair);
    r(20,10,4,1,hair);
    r(26,10,3,1,hair);
    r(31,10,2,1,hair);
    // rounded side panels hanging to the jaw
    pair(9,7,5,16,DARK);
    pair(10,22,4,2,DARK);
    pair(10,8,3,14,hair);
    pair(11,22,2,1,hair);
    pair(10,10,1,8,hairLight);
    pair(12,14,1,7,hairDark);
    pair(11,20,1,2,hairDark);
    r(36,14,1,7,hairDark);
    // shine + strands
    r(16,5,7,1,hairLight);
    r(14,6,2,1,hairLight);
    r(19,6,1,2,hairDark);
    r(24,6,1,2,hairDark);
    r(28,6,1,2,hairDark);
    r(22,8,1,2,hairLight);
    r(27,8,1,2,hairLight);
    r(15,10,3,1,hairDark);
    r(20,10,4,1,shade(hair,-18));
    r(26,10,3,1,hairDark);
    r(31,10,2,1,hairDark);
  }else if(a.hair==='long'){
    r(13,4,22,4,DARK);
    r(12,6,24,3,DARK);
    r(14,5,20,2,hair);
    // long face-framing locks — they stop at row 29, well above cuffs and hands
    pair(9,6,5,23,DARK);
    pair(10,28,4,2,DARK);
    pair(10,7,3,21,hair);
    pair(11,28,2,1,hair);
    r(10,10,1,14,hairLight);
    r(36,11,1,12,hairDark);
    r(12,18,1,8,hairDark);
    r(35,20,1,6,hairDark);
    // parted fringe
    r(13,7,22,2,hair);
    r(14,9,8,2,hair);
    r(28,9,6,2,hair);
    r(15,11,5,1,hair);
    r(30,11,3,1,hair);
    // shine + strands
    r(16,5,7,1,hairLight);
    r(14,6,2,1,hairLight);
    r(20,6,3,1,hairLight);
    r(29,7,1,2,hairLight);
    r(24,5,1,3,hairDark);
    r(29,10,1,1,hairDark);
    r(16,11,3,1,hairDark);
    r(30,11,3,1,hairDark);
  }else if(a.hair==='bun'){
    r(13,4,22,4,DARK);
    r(12,6,24,3,DARK);
    r(14,5,20,2,hair);
    // sideburns
    pair(11,6,3,7,DARK);
    pair(12,7,2,5,hair);
    // centre-parted fringe
    r(13,7,22,2,hair);
    r(14,9,7,2,hair);
    r(28,9,6,2,hair);
    r(15,11,4,1,hair);
    r(30,11,3,1,hair);
    // top bun
    r(19,2,10,2,DARK);
    r(16,4,16,3,DARK);
    r(17,7,14,2,DARK);
    r(20,3,8,1,hair);
    r(17,4,14,2,hair);
    r(18,6,12,2,hair);
    r(21,3,5,1,hairLight);
    r(18,4,2,1,hairLight);
    r(18,5,1,1,hairLight);
    r(27,4,2,2,hairDark);
    r(22,6,4,1,hairDark);
    r(26,7,2,1,hairDark);
    // shine + strands
    r(14,6,2,1,hairLight);
    r(15,11,4,1,hairDark);
    r(30,11,3,1,hairDark);
    r(34,12,1,5,hairDark);
  }else if(a.hair==='curly'){
    // top curls
    r(16,3,5,3,DARK);
    r(21,2,6,3,DARK);
    r(27,3,5,3,DARK);
    // cap + side curls
    r(13,4,22,4,DARK);
    r(12,7,24,4,DARK);
    pair(9,8,5,10,DARK);
    pair(10,17,4,6,DARK);
    // fills
    r(17,3,3,2,hair);
    r(22,2,4,2,hair);
    r(28,3,3,2,hair);
    r(14,5,20,2,hair);
    r(13,7,22,2,hair);
    r(14,9,20,2,hair);
    r(15,11,4,1,hair);
    r(20,11,3,1,hair);
    r(24,11,4,1,hair);
    r(29,11,4,1,hair);
    pair(10,9,3,8,hair);
    pair(11,17,2,5,hair);
    // curl shadows
    r(15,8,2,2,hairDark);
    r(21,7,2,2,hairDark);
    r(27,8,2,2,hairDark);
    pair(10,13,3,1,hairDark);
    pair(11,19,2,1,hairDark);
    pair(14,10,1,1,hairDark);
    // highlights
    r(17,4,4,1,hairLight);
    r(23,3,3,1,hairLight);
    r(29,4,4,1,hairLight);
    r(14,6,2,1,hairLight);
    r(32,6,2,1,hairLight);
    r(10,10,2,2,hairLight);
    r(37,12,1,2,hairLight);
    r(17,3,2,1,hairLight);
    r(29,3,2,1,hairLight);
  }else{ // buzz
    r(14,4,20,3,DARK);
    r(13,6,22,2,DARK);
    pair(11,6,3,5,DARK);
    r(15,5,18,2,hair);
    r(14,7,20,1,hair);
    pair(12,7,2,3,hair);
    // dotted stubble hairline
    r(15,8,2,1,hair);
    r(18,8,1,1,hairDark);
    r(20,8,2,1,hair);
    r(23,8,1,1,hairDark);
    r(25,8,2,1,hair);
    r(28,8,1,1,hairDark);
    r(30,8,2,1,hair);
    // sheen + strands
    r(16,5,6,1,hairLight);
    r(23,5,3,1,hairLight);
    r(14,7,3,1,hairLight);
    r(20,5,1,2,hairDark);
    r(27,5,1,2,hairDark);
  }

  // ───────────────────────── accessories ─────────────────────────
  begin('accessories');
  if(a.accessory==='glasses'){
    // temples
    r(9,14,6,1,FRAME);
    r(33,14,6,1,FRAME);
    // frames — semi-rimless so the eyes stay readable
    r(14,13,8,1,FRAME);
    r(14,14,1,4,FRAME);
    r(21,14,1,4,FRAME);
    r(26,13,8,1,FRAME);
    r(26,14,1,4,FRAME);
    r(33,14,1,4,FRAME);
    // bridge
    r(22,14,4,1,FRAME);
    // lens glints
    r(15,14,1,1,'#ffffffcc');
    r(27,14,1,1,'#ffffffcc');
    r(19,17,1,1,'#ffffff70');
    r(31,17,1,1,'#ffffff70');
  }else if(a.accessory==='beanie'){
    // dome (top row 3)
    r(17,3,14,1,DARK);
    r(16,4,1,1,DARK);
    r(31,4,1,1,DARK);
    r(14,5,2,1,DARK);
    r(32,5,2,1,DARK);
    r(12,6,2,2,DARK);
    r(34,6,2,2,DARK);
    r(17,4,14,1,top);
    r(16,5,16,1,top);
    r(14,6,20,2,top);
    // dome shading
    r(16,5,4,1,topLight);
    r(14,6,4,1,topLight);
    r(28,5,4,1,topDark);
    r(30,6,4,2,topDark);
    // folded ribbed cuff
    r(11,8,26,4,DARK);
    r(12,9,24,2,topDark);
    for(const x of [14,17,20,23,26,29,32,35]) r(x,9,1,2,shade(top,-10));
    // pom-pom
    r(21,1,6,2,DARK);
    r(22,1,4,1,WHITE);
    r(22,2,4,1,'#e9e2d0');
  }else if(a.accessory==='headphones'){
    // band
    r(15,2,18,2,DARK);
    r(13,3,4,3,DARK);
    r(31,3,4,3,DARK);
    r(11,5,4,10,DARK);
    r(33,5,4,10,DARK);
    r(16,3,16,1,top);
    r(14,4,2,2,top);
    r(32,4,2,2,top);
    r(12,6,2,9,top);
    r(34,6,2,9,top);
    r(17,3,6,1,topLight);
    r(24,3,4,1,topLight);
    r(14,4,1,2,topLight);
    r(12,6,1,5,topLight);
    r(29,3,3,1,topDark);
    r(32,4,2,2,topDark);
    r(34,10,2,4,topDark);
    // earcups
    r(7,12,6,10,DARK);
    r(35,12,6,10,DARK);
    r(8,13,4,8,top);
    r(36,13,4,8,top);
    r(8,13,4,1,topLight);
    r(36,13,4,1,topLight);
    r(8,14,1,4,topLight);
    pair(11,15,1,4,topDark);
    r(8,19,4,1,topDark);
    r(36,19,4,1,topDark);
    r(9,15,1,3,'#ffffffcc');
    r(37,15,1,3,'#ffffffcc');
  }else if(a.accessory==='scarf'){
    // wrap
    r(16,23,16,6,DARK);
    r(17,24,14,4,scarfBase);
    r(17,24,4,1,scarfLight);
    r(22,24,7,1,scarfLight);
    r(17,25,14,1,scarfDark);
    r(18,27,10,1,scarfDark);
    r(22,26,6,1,scarfLight);
    // hanging tail
    r(17,27,6,12,DARK);
    r(18,28,4,8,scarfBase);
    r(18,28,1,8,scarfLight);
    r(21,28,1,8,scarfDark);
    r(19,33,2,1,scarfDark);
    // fringe
    r(18,36,1,2,scarfBase);
    r(19,36,1,1,DARK);
    r(20,36,1,3,scarfBase);
    r(21,36,1,1,DARK);
  }else if(a.accessory==='catEars'){
    // left ear — a tall, pointed triangle on the upper-left corner
    r(14,0,3,1,DARK);
    r(13,1,5,1,DARK);
    r(12,2,7,1,DARK);
    r(11,3,9,1,DARK);
    r(10,4,11,2,DARK);
    r(14,1,3,1,hair);
    r(13,2,5,1,hair);
    r(12,3,7,1,hair);
    r(11,4,9,2,hair);
    r(14,2,3,2,innerEar);
    r(14,4,3,1,innerEar);
    r(14,2,1,1,'#f6c6bd');
    r(15,1,1,1,hairLight);
    // right ear
    r(31,0,3,1,DARK);
    r(30,1,5,1,DARK);
    r(29,2,7,1,DARK);
    r(28,3,9,1,DARK);
    r(27,4,11,2,DARK);
    r(31,1,3,1,hair);
    r(30,2,5,1,hair);
    r(29,3,7,1,hair);
    r(28,4,9,2,hair);
    r(31,2,3,2,innerEar);
    r(31,4,3,1,innerEar);
    r(33,2,1,1,'#f6c6bd');
    r(32,1,1,1,hairLight);
  }

  const body=groups.map(g=>`<g data-layer="${g.name}">${g.rects.join('')}</g>`).join('');
  return `<svg class="avatar-svg ${className}" viewBox="0 0 48 64" width="48" height="64" shape-rendering="crispEdges" aria-label="${escapeAttr(label)}" role="img">${body}</svg>`;
}
function escapeAttr(value){
  return String(value||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
