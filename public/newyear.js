// 纯纯镇 · 跨年/新年喜庆主题（纯前端：红灯笼 + 跨年倒计时 + 像素焰火 + 飘雪）。
// 只在每年 12/28–1/5 自动生效；点击标题旁的“新年快乐”可以开关；点横幅的 × 收起。
const COLORS = ['#ff5a4e', '#ffd166', '#fff3d6', '#ff8fab', '#ff9f43', '#a8e6cf', '#ffb3c6'];

export function newYearInfo(now = new Date()) {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const active = (m === 12 && d >= 28) || (m === 1 && d <= 5);
  if (!active) return null;
  const year = m === 12 ? now.getFullYear() + 1 : now.getFullYear();
  const target = new Date(year, 0, 1, 0, 0, 0, 0);
  const done = now.getTime() >= target.getTime();
  return { active, year, target, done };
}

let started = false;

export function initNewYear() {
  if (started) return;
  const preview = new URLSearchParams(location.search).get('holiday');
  if (preview && preview !== 'newyear') return;
  const info = newYearInfo();
  if (!info) return;
  started = true;
  if (new URLSearchParams(location.search).has('nyoff')) return;
  document.body.classList.add('newyear');

  const $ = (id) => document.getElementById(id);

  // 标题旁的开关小徽章
  const title = document.querySelector('.brandTitle');
  if (title && !$('nyChip')) {
    const chip = document.createElement('button');
    chip.id = 'nyChip';
    chip.type = 'button';
    chip.className = 'nyChip';
    chip.title = '跨年喜庆主题：点击显示/收起';
    chip.innerHTML = `<span class="nySpark">✦</span> ${info.year} 新年快乐`;
    chip.addEventListener('click', () => {
      const off = document.body.classList.toggle('nyHidden');
      chip.setAttribute('aria-pressed', off ? 'false' : 'true');
    });
    title.appendChild(chip);
  }

  // 横幅
  let banner = $('nyBanner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'nyBanner';
    banner.className = 'nyBanner';
    banner.setAttribute('role', 'status');
    banner.innerHTML = `
      <span class="nySpark">✦</span>
      <b>${info.year} 新年快乐</b>
      <span class="nySub">跨年焰火 · 新岁皆得所愿</span>
      <span id="nyCountdown" class="nyCountdown"></span>
      <button type="button" class="nyClose" id="nyClose" aria-label="收起新年装饰">×</button>`;
    document.body.appendChild(banner);
    banner.querySelector('#nyClose')?.addEventListener('click', () => {
      document.body.classList.add('nyHidden');
      $('nyChip')?.setAttribute('aria-pressed', 'false');
    });
  }

  // 地图上的红灯笼/彩灯
  const vp = $('mapViewport');
  if (vp && !$('nyDecor')) {
    const decor = document.createElement('div');
    decor.id = 'nyDecor';
    decor.className = 'nyDecor';
    decor.setAttribute('aria-hidden', 'true');
    decor.innerHTML = `
      <div class="nyLights"></div>
      <div class="nyLantern l1"><i class="nyLamp"></i><i class="nyTassel"></i></div>
      <div class="nyLantern l2"><i class="nyLamp"></i><i class="nyTassel"></i></div>
      <div class="nyLantern l3"><i class="nyLamp"></i><i class="nyTassel"></i></div>
      <div class="nyLantern l4"><i class="nyLamp"></i><i class="nyTassel"></i></div>`;
    vp.appendChild(decor);
  }

  // 倒计时
  const cd = $('nyCountdown');
  let zeroBurst = false;
  let nyReady = false;
  const tickCountdown = () => {
    if (!cd) return;
    const now = new Date();
    const diff = info.target.getTime() - now.getTime();
    if (diff <= 0) {
      cd.textContent = `${info.year} 新年快乐！`;
      if (!zeroBurst) { zeroBurst = true; bigBurst(); }
    } else {
      const total = Math.floor(diff / 1000);
      const days = Math.floor(total / 86400);
      const h = Math.floor((total % 86400) / 3600);
      const m = Math.floor((total % 3600) / 60);
      const s = total % 60;
      const pad = (n) => String(n).padStart(2, '0');
      cd.textContent = days > 0 ? `距 ${info.year} 还有 ${days} 天 ${pad(h)}:${pad(m)}:${pad(s)}` : `距 ${info.year} 还有 ${pad(h)}:${pad(m)}:${pad(s)}`;
    }
  };
  tickCountdown();
  setInterval(tickCountdown, 1000);

  // 焰火 + 飘雪
  let canvas = $('nyCanvas');
  let ctx = null;
  if (vp && !canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'nyCanvas';
    canvas.className = 'nyCanvas';
    canvas.setAttribute('aria-hidden', 'true');
    vp.appendChild(canvas);
    ctx = canvas.getContext('2d');
  } else if (canvas) {
    ctx = canvas.getContext('2d');
  }
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!vp || !canvas || !ctx || reduceMotion) return;

  let W = 0, H = 0, DPR = 1;
  const bursts = [];
  const snow = [];
  const resize = () => {
    const r = vp.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (!snow.length) initSnow();
  };
  const initSnow = () => {
    snow.length = 0;
    for (let i = 0; i < 46; i++) {
      snow.push({ x: Math.random() * W, y: Math.random() * H, vy: 8 + Math.random() * 22, vx: -6 + Math.random() * 12, s: 1.5 + Math.random() * 2.2, a: 0.25 + Math.random() * 0.45, ph: Math.random() * 6.28 });
    }
  };
  const burst = (x, y, power = 1) => {
    const n = Math.round((18 + Math.random() * 14) * power);
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const color2 = COLORS[Math.floor(Math.random() * COLORS.length)];
    const parts = [];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.25;
      const sp = (1.1 + Math.random() * 2.6) * power;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.65 + Math.random() * 0.55, age: 0, s: 1.6 + Math.random() * 1.6, c: Math.random() < 0.5 ? color : color2 });
    }
    bursts.push({ x, y, parts, age: 0, life: 1.5, flash: 0.35 });
  };
  function bigBurst() {
    if (!nyReady) return;
    for (let i = 0; i < 5; i++) {
      setTimeout(() => burst(W * (0.2 + Math.random() * 0.6), H * (0.12 + Math.random() * 0.35), 1.35), i * 180);
    }
  }
  let autoAt = 0;
  let last = performance.now();
  const loop = (now) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden || document.body.classList.contains('nyHidden')) return;
    if (now > autoAt) {
      autoAt = now + 1300 + Math.random() * 1400;
      burst(W * (0.08 + Math.random() * 0.84), H * (0.08 + Math.random() * 0.45), 1);
    }
    ctx.clearRect(0, 0, W, H);
    // 雪
    for (const f of snow) {
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.ph + now / 1300) * 6) * dt;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      if (f.x < -4) f.x = W + 4; else if (f.x > W + 4) f.x = -4;
      ctx.globalAlpha = f.a;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
    }
    // 焰火
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += dt;
      if (b.flash > 0) {
        b.flash -= dt;
        ctx.globalAlpha = Math.max(0, b.flash);
        ctx.fillStyle = '#fff6d6';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const p of b.parts) {
        p.age += dt;
        p.vy += 2.6 * dt;
        p.vx *= 0.992;
        p.x += p.vx * 60 * dt;
        p.y += p.vy * 60 * dt;
        const t = 1 - p.age / p.life;
        if (t <= 0) continue;
        ctx.globalAlpha = Math.max(0, Math.min(1, t * 1.15));
        ctx.fillStyle = p.c;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
        ctx.globalAlpha = Math.max(0, t * 0.5);
        ctx.fillRect(Math.round(p.x - p.vx * 2), Math.round(p.y - p.vy * 2), p.s * 0.7, p.s * 0.7);
      }
      if (b.age > b.life) bursts.splice(i, 1);
    }
    ctx.globalAlpha = 1;
  };
  resize();
  nyReady = true;
  if (zeroBurst) bigBurst();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(vp);
  burst(W * 0.5, H * 0.28, 1.2);
  requestAnimationFrame(loop);
}
