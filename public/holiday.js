// 纯纯镇 · 节日彩蛋（春节/情人节/清明/劳动/儿童/端午/七夕/中秋/国庆/万圣/圣诞等）。
// 按北京时间自动生效；新年版由 newyear.js 负责，这里处理其余节日。可用 ?holiday=christmas 预览。
import {getHoliday,holidayPreview} from '/shared/holidays.mjs';

const PARTICLE_COLORS={
  hearts:['#ff6f91','#ff9ab5','#ffc2d1','#e0457b','#ffd166'],
  petals:['#ffb3c6','#ffd6e0','#fff0f5','#f39aa6','#ffe27a','#ffffff'],
  leaves:['#d98a3f','#c96a3a','#e8b55a','#8a9a4a','#6a9d4c','#b06a32'],
  snow:['#ffffff','#eef7ff','#d8ecff','#f8fbff'],
  rain:['#a8d6e8','#c4e6f2','#8ec6dd','#d7f0f8'],
  confetti:['#ff5a4e','#ffd166','#5bb8a6','#7fb8e8','#f39aa6','#a8e6cf','#ffb347'],
  stars:['#fff3c4','#ffe08a','#fffdf2','#ffd166','#fff3d6'],
  bats:['#2b2530','#3a2f3c','#241f28'],
  embers:['#ffd166','#ffb347','#ff8a5a','#fff3d6'],
  fireworks:['#ff5a4e','#ffd166','#fff3d6','#ff8fab','#ff9f43','#a8e6cf','#ffb3c6']
};
const LANTERNS='<div class="nyLights"></div><div class="nyLantern l1"><i class="nyLamp"></i><i class="nyTassel"></i></div><div class="nyLantern l2"><i class="nyLamp"></i><i class="nyTassel"></i></div><div class="nyLantern l3"><i class="nyLamp"></i><i class="nyTassel"></i></div><div class="nyLantern l4"><i class="nyLamp"></i><i class="nyTassel"></i></div>';
const BALLOONS='<div class="hdBalloon b1"></div><div class="hdBalloon b2"></div><div class="hdBalloon b3"></div><div class="hdBalloon b4"></div><div class="hdBalloon b5"></div>';
function decorHtml(holiday){
  switch(holiday.decor){
    case 'lanterns':return LANTERNS;
    case 'moon':return '<div class="hdMoon"></div><div class="hdRabbit">🐇</div>';
    case 'pumpkins':return '<div class="hdPumpkin p1"></div><div class="hdPumpkin p2"></div><div class="hdPumpkin p3"></div>';
    case 'tree':return '<div class="hdTree"><i class="ts"></i><i class="t1"></i><i class="t2"></i><i class="t3"></i><i class="tt"></i></div>';
    case 'flags':return '<div class="hdFlags"></div>';
    case 'balloons':return BALLOONS;
    case 'flowers':return '<div class="hdBloom f1">🌸</div><div class="hdBloom f2">🌷</div><div class="hdBloom f3">🌼</div><div class="hdBloom f4">🌺</div><div class="hdBloom f5">🌼</div>';
    case 'chrysanthemum':return '<div class="hdBloom c1">🌼</div><div class="hdBloom c2">🌼</div><div class="hdBloom c3">🌻</div><div class="hdBloom c4">🍂</div>';
    case 'books':return '<div class="hdBloom b1">📚</div><div class="hdBloom b2">📖</div><div class="hdBloom b3">📚</div><div class="hdBloom b4">📖</div>';
    case 'kite':return '<div class="hdKite">🪁</div><div class="hdBloom f1">🌸</div><div class="hdBloom f3">🌱</div>';
    default:return '';
  }
}

let started=false;
export function initHolidays(){
  if(started)return;
  const q=new URLSearchParams(location.search);
  if(q.has('hdoff'))return;
  const preview=q.get('holiday');
  const holiday=preview?holidayPreview(preview):getHoliday(new Date());
  if(!holiday||holiday.id==='newyear')return;
  started=true;

  const c=holiday.colors||['#b8332c','#7e1e1b','#fff3d6','#f3cf7a'];
  document.body.classList.add('holiday','holiday-'+holiday.theme);
  document.body.style.setProperty('--hd-bg1',c[0]);
  document.body.style.setProperty('--hd-bg2',c[1]);
  document.body.style.setProperty('--hd-ink',c[2]||'#fff3d6');
  document.body.style.setProperty('--hd-edge',c[3]||'#f3cf7a');
  const $=id=>document.getElementById(id);

  // 标题旁的节日小徽章
  const title=document.querySelector('.brandTitle');
  if(title&&!$('hdChip')){
    const chip=document.createElement('button');
    chip.id='hdChip';chip.type='button';chip.className='hdChip';
    chip.title=`${holiday.name}彩蛋：点击显示/收起`;
    chip.innerHTML=`<span class="hdEmoji">${holiday.emoji}</span> ${holiday.name}`;
    chip.addEventListener('click',()=>{
      const off=document.body.classList.toggle('hdHidden');
      chip.setAttribute('aria-pressed',off?'false':'true');
    });
    title.appendChild(chip);
  }

  // 横幅
  let banner=$('hdBanner');
  if(!banner){
    banner=document.createElement('div');
    banner.id='hdBanner';banner.className='hdBanner';banner.setAttribute('role','status');
    banner.innerHTML=`<span class="hdEmoji">${holiday.emoji}</span><b>${holiday.name}</b><span class="hdSub">${holiday.sub}${holiday.preview?' · 预览':''}</span><button type="button" class="hdClose" id="hdClose" aria-label="收起节日装饰">×</button>`;
    document.body.appendChild(banner);
    banner.querySelector('#hdClose')?.addEventListener('click',()=>{
      document.body.classList.add('hdHidden');
      $('hdChip')?.setAttribute('aria-pressed','false');
    });
  }

  // 地图装饰
  const vp=$('mapViewport');
  if(vp&&!$('hdDecor')){
    const decor=document.createElement('div');
    decor.id='hdDecor';decor.className='hdDecor';decor.setAttribute('aria-hidden','true');
    decor.innerHTML=decorHtml(holiday);
    vp.appendChild(decor);
  }

  // 粒子 / 特效
  let canvas=$('hdCanvas');
  if(!vp)return;
  if(!canvas){
    canvas=document.createElement('canvas');
    canvas.id='hdCanvas';canvas.className='hdCanvas';canvas.setAttribute('aria-hidden','true');
    vp.appendChild(canvas);
  }
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const reduceMotion=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduceMotion)return;

  let W=0,H=0,DPR=1;
  const kind=holiday.particle||'confetti';
  const colors=PARTICLE_COLORS[kind]||PARTICLE_COLORS.confetti;
  const P=[];
  const bursts=[];
  let nextBurst=0;
  const rnd=(a=1,b=0)=>b+Math.random()*(a-b);
  const pick=()=>colors[Math.floor(Math.random()*colors.length)];
  const resize=()=>{
    const r=vp.getBoundingClientRect();
    W=Math.max(1,Math.round(r.width));H=Math.max(1,Math.round(r.height));
    DPR=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
  };
  resize();
  window.addEventListener('resize',resize);

  const make=(initial=false)=>{
    const p={x:rnd(W),y:initial?rnd(H):rnd(-20),color:pick(),alpha:rnd(.95,.55),phase:rnd(6.28),rot:rnd(6.28),vr:rnd(1.4,-1.4),size:1};
    if(kind==='snow'){p.size=rnd(3.6,1.2);p.vy=rnd(42,14);p.vx=rnd(12,-12);p.y=initial?rnd(H):-10;}
    else if(kind==='rain'){p.size=rnd(16,8);p.vy=rnd(420,260);p.vx=rnd(-30,-70);p.alpha=rnd(.55,.25);p.y=initial?rnd(H):-20;}
    else if(kind==='hearts'){p.size=rnd(16,8);p.vy=rnd(46,20);p.vx=rnd(14,-14);p.y=rnd(-30);}
    else if(kind==='petals'){p.size=rnd(11,6);p.vy=rnd(38,16);p.vx=rnd(24,-18);p.y=rnd(-30);}
    else if(kind==='leaves'){p.size=rnd(14,8);p.vy=rnd(42,18);p.vx=rnd(26,-20);p.y=rnd(-30);}
    else if(kind==='confetti'){p.size=rnd(9,4);p.vy=rnd(78,34);p.vx=rnd(36,-36);p.y=rnd(-30);}
    else if(kind==='stars'){p.size=rnd(3.2,1.2);p.vx=rnd(8,-8);p.vy=rnd(4,-4);p.y=rnd(H);p.x=rnd(W);p.alpha=rnd(.95,.35);}
    else if(kind==='embers'){p.size=rnd(4.2,1.6);p.vy=rnd(-34,-12);p.vx=rnd(10,-10);p.y=initial?rnd(H):H+10;}
    else if(kind==='bats'){p.size=rnd(20,11);p.vx=(Math.random()<.5?1:-1)*rnd(95,45);p.vy=rnd(16,-16);p.y=rnd(H*.65,H*.08);p.x=p.vx>0?-40:W+40;p.phase=rnd(6.28);p.alpha=rnd(.9,.55);}
    return p;
  };
  const count=kind==='rain'?90:kind==='bats'?12:kind==='stars'?48:kind==='snow'?70:kind==='embers'?36:52;
  if(kind!=='fireworks')for(let i=0;i<count;i++)P.push(make(true));
  if(kind==='fireworks')nextBurst=performance.now()+300;

  const drawHeart=(s)=>{ctx.beginPath();ctx.moveTo(0,s*.32);ctx.bezierCurveTo(-s*1.05,-s*.35,-s*.48,-s*1.02,0,-s*.42);ctx.bezierCurveTo(s*.48,-s*1.02,s*1.05,-s*.35,0,s*.32);ctx.closePath();ctx.fill();};
  const drawParticle=(p)=>{
    ctx.save();ctx.globalAlpha=p.alpha;ctx.translate(p.x,p.y);
    if(kind==='hearts'){ctx.rotate(p.rot*.25);ctx.fillStyle=p.color;drawHeart(p.size);ctx.restore();return;}
    if(kind==='petals'){ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(0,0,p.size,p.size*.55,0,0,Math.PI*2);ctx.fill();ctx.restore();return;}
    if(kind==='leaves'){ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(0,0,p.size,p.size*.42,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(0,0,0,.18)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-p.size,0);ctx.lineTo(p.size,0);ctx.stroke();ctx.restore();return;}
    if(kind==='confetti'){ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.size*.5,-p.size*.3,p.size,p.size*.6);ctx.restore();return;}
    if(kind==='snow'){ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(0,0,p.size,0,Math.PI*2);ctx.fill();ctx.restore();return;}
    if(kind==='rain'){ctx.strokeStyle=p.color;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(p.vx*.06,p.size);ctx.stroke();ctx.restore();return;}
    if(kind==='stars'){ctx.fillStyle=p.color;const tw=.55+.45*Math.sin(p.phase+performance.now()/420);ctx.globalAlpha=p.alpha*tw;ctx.beginPath();ctx.arc(0,0,p.size,0,Math.PI*2);ctx.fill();ctx.restore();return;}
    if(kind==='embers'){ctx.fillStyle=p.color;ctx.shadowColor=p.color;ctx.shadowBlur=8;ctx.beginPath();ctx.arc(0,0,p.size,0,Math.PI*2);ctx.fill();ctx.restore();return;}
    if(kind==='bats'){const wing=Math.sin(p.phase+performance.now()/120)*.5+.6;ctx.fillStyle=p.color;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-p.size*.55,-p.size*.35*wing,-p.size,0);ctx.quadraticCurveTo(-p.size*.5,p.size*.18,0,p.size*.12);ctx.quadraticCurveTo(p.size*.5,p.size*.18,p.size,0);ctx.quadraticCurveTo(p.size*.55,-p.size*.35*wing,0,0);ctx.fill();ctx.restore();return;}
    ctx.restore();
  };
  const step=(p,dt)=>{
    if(kind==='rain'){p.y+=p.vy*dt;p.x+=p.vx*dt;if(p.y>H+20){p.y=-20;p.x=rnd(W+80,-40);}return;}
    if(kind==='bats'){p.x+=p.vx*dt;p.y+=Math.sin(p.phase+performance.now()/650)*14*dt+ (p.vx>0?0:0);if(p.vx>0&&p.x>W+50){p.x=-50;p.y=rnd(H*.65,H*.08);}else if(p.vx<0&&p.x<-50){p.x=W+50;p.y=rnd(H*.65,H*.08);}return;}
    if(kind==='stars'){p.x+=p.vx*dt*.25;p.y+=p.vy*dt*.25;if(p.x<-10)p.x=W+10;if(p.x>W+10)p.x=-10;if(p.y<-10)p.y=H+10;if(p.y>H+10)p.y=-10;return;}
    if(kind==='embers'){p.y+=p.vy*dt;p.x+=p.vx*dt+Math.sin(p.phase+performance.now()/600)*6*dt;if(p.y<-15){p.y=H+10;p.x=rnd(W);}return;}
    p.y+=p.vy*dt;p.x+=p.vx*dt+Math.sin(p.phase+performance.now()/900)*12*dt;
    p.rot+=p.vr*dt;
    if(p.y>H+25){p.y=-20;p.x=rnd(W);}
    if(p.x<-30)p.x=W+30;else if(p.x>W+30)p.x=-30;
  };
  let last=performance.now();
  const loop=(now)=>{
    requestAnimationFrame(loop);
    const dt=Math.min(.05,Math.max(0,(now-last)/1000));last=now;
    ctx.clearRect(0,0,W,H);
    if(kind==='fireworks'){
      if(now>=nextBurst){
        nextBurst=now+rnd(2100,900);
        const bx=rnd(W*.85,W*.15),by=rnd(H*.48,H*.1);
        const n=Math.round(rnd(34,20)),c1=pick(),c2=pick();
        for(let i=0;i<n;i++){const a=Math.PI*2*i/n+rnd(.2);const sp=rnd(120,45);bursts.push({x:bx,y:by,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:rnd(1.5,.8),age:0,color:Math.random()<.5?c1:c2,size:rnd(2.6,1.2)});}
      }
      ctx.globalCompositeOperation='lighter';
      for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.age+=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=38*dt;b.vx*=.985;b.vy*=.985;const k=1-b.age/b.life;if(k<=0){bursts.splice(i,1);continue;}ctx.globalAlpha=Math.max(0,k)*.95;ctx.fillStyle=b.color;ctx.beginPath();ctx.arc(b.x,b.y,b.size,0,Math.PI*2);ctx.fill();}
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
      return;
    }
    for(const p of P){step(p,dt);drawParticle(p);}
  };
  requestAnimationFrame(loop);
}
