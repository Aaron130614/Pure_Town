// 纯纯镇 · 纯纯币经济基础数据。
// 居民和玩家共用一套币；所有余额、工资、消费、赠予都写进 world.transactions。

export const CURRENCY = Object.freeze({
  name: '纯纯币',
  short: '币',
  symbol: 'P',
  startingResident: 160,
  startingChild: 20,
  dailyRent: 6,
  bankName: '纯纯银行',
  // 存款年化约 3.65%（按天复利 0.01%/天），欠款年化约 36.5%（0.1%/天）。
  savingsRatePerDay: 0.0001,
  debtRatePerDay: 0.001,
  loanLimit: 200
});

// 时薪（纯纯币 / 小时）。工作动作结束时按「时薪 × 工作分钟 / 60」结算。
// 工资只由职业名称估算，不设职业白名单：居民可以自由换工作、写新职业。
export function hourlyWage(job) {
  const s = String(job || '').trim();
  if (!s) return 8;
  if (/无业|待业|失业|找工作|求职|未就业|学生|孩子|退休|家庭主妇|全职妈妈|全职爸爸/.test(s)) return 0;
  if (/老板|创始|创业|企业家|CEO|总裁|董事长|合伙人|经理/.test(s)) return 32;
  if (/工程师|程序|代码|开发|技术|架构|算法|数据|人工智能|\bAI\b/i.test(s)) return 28;
  if (/医生|护士|律师|会计|金融|投资|银行|证券|审计|药师/.test(s)) return 24;
  if (/摄影|设计|插画|建筑|导演|美术|画家|艺术|策展/.test(s)) return 20;
  if (/老师|教师|教练|公职|公务员|镇长|管理|行政|社工/.test(s)) return 16;
  if (/音乐|写作|撰稿|记者|编辑|作家|翻译|作曲|歌手/.test(s)) return 14;
  if (/咖啡|店员|收银|服务|厨师|烘焙|侍应|快递|配送/.test(s)) return 12;
  return 10;
}

export function isEmployed(job) {
  return hourlyWage(job) > 0;
}

// 给玩家商店、AI 价格参考和账本展示用的固定参考商品。
// 居民仍可以在 AI 决策里自由购买/出售任何自己描述的东西（purchase.item / amount），
// 这里的目录主要用于玩家购买和价格参考。
export const PRICE_LIST = Object.freeze([
  Object.freeze({ id: 'coffee', name: '咖啡', price: 8, place: 'cafe' }),
  Object.freeze({ id: 'latte', name: '拿铁', price: 12, place: 'cafe' }),
  Object.freeze({ id: 'cake', name: '蛋糕', price: 14, place: 'cafe' }),
  Object.freeze({ id: 'cafe-meal', name: '简餐', price: 22, place: 'cafe' }),
  Object.freeze({ id: 'book', name: '书', price: 28, place: 'bookstore' }),
  Object.freeze({ id: 'notebook', name: '笔记本', price: 12, place: 'bookstore' }),
  Object.freeze({ id: 'postcard', name: '明信片', price: 6, place: 'bookstore' }),
  Object.freeze({ id: 'snack', name: '零食', price: 6, place: 'store' }),
  Object.freeze({ id: 'drink', name: '饮料', price: 5, place: 'store' }),
  Object.freeze({ id: 'groceries', name: '食材', price: 10, place: 'store' }),
  Object.freeze({ id: 'daily', name: '日用品', price: 12, place: 'store' }),
  Object.freeze({ id: 'gym-pass', name: '单次健身', price: 15, place: 'gym' }),
  Object.freeze({ id: 'clinic-visit', name: '问诊', price: 30, place: 'clinic' }),
  Object.freeze({ id: 'medicine', name: '药', price: 18, place: 'clinic' }),
  Object.freeze({ id: 'class', name: '一节课', price: 15, place: 'school' }),
  Object.freeze({ id: 'boat', name: '划船', price: 12, place: 'dock' }),
  Object.freeze({ id: 'fishing', name: '钓鱼', price: 8, place: 'dock' }),
  Object.freeze({ id: 'flowers', name: '花束', price: 10, place: 'plaza' }),
  Object.freeze({ id: 'craft', name: '手作小物', price: 12, place: 'plaza' })
]);

export const PRICE_GUIDE = [
  '咖啡 8-12 币，蛋糕 14 币，简餐 12-22 币',
  '书 20-30 币，笔记本 12 币，明信片 6 币',
  '零食/饮料 5-6 币，食材 10 币，日用品 12 币',
  '单次健身 15 币，问诊 30 币，药 18 币，一节课 15 币',
  '划船 12 币，钓鱼 8 币，花束/手作 10-12 币'
].join('；');

export function shopForLocation(placeId) {
  return PRICE_LIST.filter((item) => item.place === placeId);
}

export function shopItem(placeId, itemId) {
  return PRICE_LIST.find((item) => item.place === placeId && item.id === itemId) || null;
}

// 居民吃饭/做饭的自动食材/餐费。允许暂时欠钱（余额可为负），由 AI 自己决定要不要去工作。
export function mealCost(activity, placeId) {
  if (activity === 'cook') return placeId === 'home' ? 4 : 6;
  if (activity !== 'eat') return 0;
  if (placeId === 'home') return 4;
  if (placeId === 'cafe') return 12;
  return 8;
}

export const TRANSACTION_LABELS = Object.freeze({
  wage: '工资',
  purchase: '消费',
  meal: '餐费',
  rent: '房租',
  gift: '赠予',
  grant: '初始资金',
  deposit: '存款',
  withdraw: '取款',
  loan: '借款',
  repay: '还款',
  interest: '利息',
  debt: '赊账'
});

// 全镇经济快照。账本在 world.transactions，余额在居民/玩家身上。
export function economyStats(world) {
  const residents = world?.residents || [];
  const transactions = Array.isArray(world?.transactions) ? world.transactions : [];
  const residentMoney = residents.reduce((sum, r) => sum + (Number(r.money) || 0), 0);
  const residentSavings = residents.reduce((sum, r) => sum + (Number(r.savings) || 0), 0);
  const residentDebt = residents.reduce((sum, r) => sum + (Number(r.debt) || 0), 0);
  const totalEarned = transactions.filter((t) => t.type === 'wage').reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const totalSpent = transactions.filter((t) => ['purchase', 'meal', 'rent', 'player-buy'].includes(t.type)).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const totalGifts = transactions.filter((t) => ['gift', 'player-gift'].includes(t.type)).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const avgMoney = residents.length ? Math.round((residentMoney / residents.length) * 10) / 10 : 0;
  return {
    currency: CURRENCY,
    residentMoney,
    residentSavings,
    residentDebt,
    totalMoney: residentMoney,
    avgMoney,
    totalEarned,
    totalSpent,
    totalGifts,
    transactionCount: transactions.length
  };
}
