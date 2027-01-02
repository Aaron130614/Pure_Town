// 纯纯镇 · 小镇日报本地草稿：9:00 早报 / 21:00 晚报。AI 之后会在这份草稿上润色。
import {getHoliday,holidayContexts} from './holidays.mjs';

const pad=n=>String(n).padStart(2,'0');
const truncate=(s,n)=>{const t=String(s||'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t};
const dateLabel=date=>{const m=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${Number(m[2])} 月 ${Number(m[3])} 日`:String(date||'')};

export function townReportKey(date,slot){return `paper-${date}-${slot}`;}

export function buildLocalTownReport(world,{date='',slot='09:00',slotLabel='',now=Date.now()}={}){
  const residents=(world?.residents||[]).filter(r=>!r.isChild);
  const allResidents=world?.residents||[];
  const companies=(world?.companies||[]).filter(c=>c&&c.status==='active');
  const events=world?.events||[];
  const prev=(world?.reports||[])[0];
  const clock=Number(world?.clock)||0;
  const periodStart=Number(prev?.clock)||Math.max(0,clock-720);
  const recent=events.filter(e=>Number(e.clock)>periodStart&&e.type!=='system').slice(0,10);
  const recentTexts=recent.map(e=>truncate(e.text,52)).slice(0,2);
  const nowMs=now instanceof Date?now.getTime():Number(now)||Date.now();
  const holiday=getHoliday(new Date(nowMs));
  const contexts=holidayContexts(new Date(nowMs));
  const upcoming=contexts.find(h=>h.phase==='before');
  const after=contexts.find(h=>h.phase==='after');
  const saverList=residents.filter(r=>Number(r.savings)>0);
  const savings=residents.reduce((n,r)=>n+(Number(r.savings)||0),0);
  const debtors=residents.filter(r=>Number(r.debt)>0);
  const debt=residents.reduce((n,r)=>n+(Number(r.debt)||0),0);
  const top=[...companies].sort((a,b)=>(Number(b.totalRevenue)||0)-(Number(a.totalRevenue)||0))[0]||null;
  const owner=top?allResidents.find(r=>r.id===top.ownerId):null;
  const greeting=slot==='09:00'?'早上好':'晚上好';
  const kind=slotLabel||(slot==='09:00'?'早报':'晚报');
  const lead=holiday
    ?`${greeting}，今天是${holiday.name}，${holiday.sub}。`
    :`${greeting}，今天是 ${dateLabel(date)}，纯纯镇又开始了新的一天。`;
  const highlights=[];
  if(holiday)highlights.push(`今日节日：${holiday.name} · ${holiday.sub}`);
  else if(upcoming)highlights.push(`再过 ${upcoming.daysUntil} 天就是${upcoming.name}，镇上已经慢慢有节日气氛了。`);
  for(const t of recentTexts)highlights.push(t);
  if(top)highlights.push(`公司：${companies.length} 家在营业，累计营收最高的是「${top.name}」${owner?`（${owner.name}）`:''}。`);
  highlights.push(savings>0
    ?`钱包：${saverList.length} 位居民已开始存钱，存款合计 ${Math.round(savings)} 币；${debtors.length?`${debtors.length} 位居民还有 ${Math.round(debt)} 币欠款`:'镇上没有欠款'}。`
    :`钱包：${debtors.length?`${debtors.length} 位居民还有 ${Math.round(debt)} 币欠款，大家正在努力还债`:'大家手头都还宽裕，还没有人开始存钱'}。`);
  if(after)highlights.push(`${after.name}刚过去不久，余温还在。`);
  const text=`${lead}${recentTexts.length?`今天镇上最热闹的是：${recentTexts.join('；')}。`:`今天镇上很安静，居民们各自忙着自己的小日子。`}${top?`「${top.name}」等 ${companies.length} 家公司照常营业。`:''}${debtors.length?`还有 ${debtors.length} 位居民在慢慢还清欠款。`:(savings>0?`大家已经存下了 ${Math.round(savings)} 币。`:'')}`;
  return {
    key:townReportKey(date,slot),slot,slotLabel:kind,date,
    title:`纯纯镇日报 · ${dateLabel(date)}${kind}`,
    lead,highlights:highlights.slice(0,5),text,generatedBy:'local',at:nowMs,clock:Math.round(clock)
  };
}
