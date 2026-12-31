// 纯纯镇 · 现实时间轴（北京时间 UTC+8，无夏令时）。
// 游戏内「第 N 天」的纪元定在 2024-12-11 00:00（北京时间），
// 这样 2027-01-01 是第 752 天，与之前实验世界的天数无缝衔接。
export const TZ_OFFSET_MINUTES=480;
export const REAL_EPOCH_UTC_MS=Date.UTC(2024,11,11,0,0,0)-TZ_OFFSET_MINUTES*60000;

export function realClockMinutes(now=Date.now()){
  return (Number(now)-REAL_EPOCH_UTC_MS)/60000;
}
export function realParts(now=Date.now()){
  const d=new Date(Number(now)+TZ_OFFSET_MINUTES*60000);
  return {
    year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate(),
    hour:d.getUTCHours(),minute:d.getUTCMinutes(),second:d.getUTCSeconds(),weekday:d.getUTCDay()
  };
}
export function realDateKey(now=Date.now()){
  const p=realParts(now);
  const pad=n=>String(n).padStart(2,'0');
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}
export function realDateLabel(now=Date.now()){
  const p=realParts(now);
  return `${p.year} 年 ${p.month} 月 ${p.day} 日`;
}
