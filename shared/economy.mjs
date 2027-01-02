// 纯纯镇 · 纯纯币经济基础数据。
// v8：不再有固定工资和固定商店；居民靠开公司/经营项目/彼此购买来赚钱。
// 居民共用一套币；所有余额、营收、消费、投资、赠予都写进 world.transactions。

export const CURRENCY = Object.freeze({
  name: '纯纯币',
  short: '币',
  symbol: 'P',
  startingResident: 160,
  startingChild: 20,
  dailyRent: 6,
  companyRentPerDay: 4,
  branchRentPerDay: 2,
  companySetup: 20,
  branchCost: 40,
  bankName: '纯纯银行',
  // 存款年化约 3.65%（按天复利 0.01%/天），欠款年化约 36.5%（0.1%/天）。
  savingsRatePerDay: 0.0005,
  debtRatePerDay: 0.001,
  loanLimit: 200
});

// 公司类型参考：开公司时 AI 可以自由起名和写产品，这里只给方向和参考价。
export const COMPANY_TYPES = Object.freeze([
  Object.freeze({ type: '编程工作室', product: '定制网站/小程序/软件', price: 30, keywords: '编程,代码,软件,开发,程序,技术,算法,AI' }),
  Object.freeze({ type: '摄影工作室', product: '写真/活动跟拍/修图', price: 25, keywords: '摄影,拍照,摄像,相机,星空' }),
  Object.freeze({ type: '设计工作室', product: '海报/品牌/插画/外观设计', price: 24, keywords: '设计,插画,绘画,画画,美术,艺术' }),
  Object.freeze({ type: '音乐工作室', product: '写歌/录音/现场演出', price: 22, keywords: '音乐,吉他,钢琴,作曲,歌手,乐队' }),
  Object.freeze({ type: '写作工作室', product: '文案/专栏/故事/剧本', price: 20, keywords: '写作,撰稿,作家,文案,记者,编辑,小说' }),
  Object.freeze({ type: '咖啡馆', product: '咖啡/甜点/简餐', price: 18, keywords: '咖啡,烘焙,甜品,厨师,餐饮' }),
  Object.freeze({ type: '书店', product: '选书/旧书/阅读活动', price: 20, keywords: '书店,图书,阅读,旧书,杂志' }),
  Object.freeze({ type: '游戏工作室', product: '独立游戏/陪玩/游戏内容', price: 26, keywords: '游戏,电竞,玩家,打游戏' }),
  Object.freeze({ type: '运动工作室', product: '训练课/陪练/羽毛球/健身', price: 24, keywords: '运动,健身,羽毛球,教练,篮球,瑜伽' }),
  Object.freeze({ type: '教育工作室', product: '课程/辅导/讲座', price: 28, keywords: '老师,教师,教育,课程,培训,校长' }),
  Object.freeze({ type: '咨询公司', product: '策划/咨询/管理服务', price: 35, keywords: '创业,商业,公司,管理,老板,咨询' }),
  Object.freeze({ type: '生活工作室', product: '家政/陪伴/生活服务', price: 14, keywords: '退休,家庭,生活,做饭,养花' })
]);

export const COMPANY_REFERENCE_GUIDE = COMPANY_TYPES.map(c=>`${c.type} ${c.price} 币/单（${c.product}）`).join('；') +
  '。定价越高需求越低；居民可以自由定价，但价格太高会没人买。';

// 分店：公司可以在另外的创业空间开分店（不含总部），每家分店提高每日营收与项目收入。
export const MAX_COMPANY_BRANCHES = 3;
export const COMPANY_BRANCH_LOCATIONS = Object.freeze(['cafe','bookstore','gym','store']);

// 入股：1 纯纯币 = 0.5% 股份；外部股东合计最多持有 50%。
export const COMPANY_SHARE = Object.freeze({
  stakePerCoin: 0.005,
  maxOutsideStake: 0.5,
  minAmount: 5,
  maxAmount: 200
});

// 广告/推广：老板花钱给自己的公司打广告，一段时间内提高每日市场营收。
export const COMPANY_PROMOTION = Object.freeze({
  minAmount: 5,
  maxAmount: 100,
  durationMinutes: 720,
  boostPerCoin: 0.005,
  maxBoost: 0.5
});

export function companyTypeFor(text=''){
  const s=String(text||'');
  return COMPANY_TYPES.find(c=>c.keywords.split(',').some(k=>k&&s.includes(k)))||null;
}

const clampNum=(value,min,max,fallback)=>Math.max(min,Math.min(max,Number.isFinite(Number(value))?Number(value):fallback));

// 定价需求：价格越高，买的人越少；参考价附近需求约 0.9-1.0。
export function companyDemand(price){
  const p=clampNum(price,1,300,20);
  return Math.max(0.25,Math.min(1.3,1.3-p/60));
}

const companyLevel=c=>clampNum(c?.level,1,5,1);
const companyReputation=c=>clampNum(c?.reputation,0,100,0);
const companyBranches=c=>Array.isArray(c?.branches)?c.branches.length:0;

// 每天市场自动给公司的“基础订单”营收；不需要上班，但公司需要活着、有口碑。
// 传入当前时钟时，处于推广期的公司会按 promoBoost 提高每日市场营收。
export const COMPANY_REVENUE_SCALE=7;
export function companyIncomeBreakdown(company, clock){
  const level=companyLevel(company),reputation=companyReputation(company),branches=companyBranches(company);
  // 市场规模上调：基础 10、等级×5、口碑×0.15、分店×6，并加入“定价/20”的定价系数，让高定价的单笔收入真正体现在营业额里。
  const base=10,levelBonus=level*5,reputationBonus=reputation*0.15,branchBonus=branches*6;
  const raw=base+levelBonus+reputationBonus+branchBonus;
  const priceFactor=clampNum(company?.price,1,300,20)/20;
  const promoOn=clock!=null&&Number(company?.promoUntil)>Number(clock);
  const promo=promoOn?clampNum(company?.promoBoost,0,COMPANY_PROMOTION.maxBoost,0):0;
  const demand=companyDemand(company?.price);
  const customers=clampNum(company?.customers,0,1000,0);
  const crowd=1+Math.min(0.5,customers/60);
  const revenue=Math.max(1,Math.round(raw*priceFactor*(1+promo)*demand*crowd*COMPANY_REVENUE_SCALE));
  const outsideStake=Math.min(COMPANY_SHARE.maxOutsideStake,(company?.investors||[]).reduce((sum,inv)=>sum+Math.max(0,Number(inv.stake)||0),0));
  const shareholderShare=Math.round(revenue*outsideStake);
  const rent=CURRENCY.companyRentPerDay+branches*CURRENCY.branchRentPerDay;
  return {
    base,levelBonus,reputationBonus,branchBonus,promo,raw,promoOn,demand,customers,crowd,revenue,
    priceFactor,scale:COMPANY_REVENUE_SCALE,
    rent,outsideStake,shareholderShare,ownerNet:revenue-shareholderShare-rent,
    projectFormula:'项目收入 = (10 + 等级×5 + 口碑×0.08 + 分店×4) × (定价/20) × 需求系数 × (投入分钟/60)'
  };
}
// 每天市场自动给公司的“基础订单”营收；不需要上班，但公司需要活着、有口碑。
// 传入当前时钟时，处于推广期的公司会按 promoBoost 提高每日市场营收。
export function companyDailyRevenue(company, clock){
  return companyIncomeBreakdown(company,clock).revenue;
}

// 股票/证券：股价随公司口碑、等级、累计营收和成交而涨跌。
export function stockPrice(company){
  return Math.max(1,Math.round(
    4 + companyLevel(company)*2 + companyReputation(company)*0.3
      + (Number(company?.totalRevenue)||0)*0.02 + (Number(company?.totalSales)||0)*0.2
  ));
}

// 股市行情快照：列出所有正在运营的公司及其当前股价。
export function stockMarketView(world){
  return (world?.companies||[]).filter(c=>c&&c.status==='active').map(c=>{
    const owner=(world.residents||[]).find(r=>r.id===c.ownerId);
    return {companyId:c.id, companyName:c.name, ownerName:owner?.name||'已离开', price:stockPrice(c)};
  }).sort((a,b)=>b.price-a.price);
}

// 居民把时间投入自己的公司/项目时的即时项目收入（按分钟折算）。
export function companyProjectRevenue(company,minutes){
  const m=clampNum(minutes,1,480,60);
  const base=10+companyLevel(company)*5+companyReputation(company)*0.08+companyBranches(company)*4;
  const priceFactor=clampNum(company?.price,1,300,20)/20;
  return Math.max(1,Math.round(base*priceFactor*companyDemand(company?.price)*(m/60)));
}

// ---- 以下为旧版兼容函数（不再用于发工资；保留给历史数据/旧测试参考） ----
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
export function isEmployed(job) { return hourlyWage(job) > 0; }
export const PRICE_LIST = Object.freeze([]);
export const PRICE_GUIDE = '具体价格由你自己的公司定价决定；居民之间也可以自己谈价格。';
export function shopForLocation() { return []; }
export function shopItem() { return null; }

// 居民吃饭/做饭的自动食材/餐费；没有固定商店，在家便宜、在外面贵一点。
export function mealCost(activity, placeId) {
  if (activity === 'cook') return placeId === 'home' ? 4 : 6;
  if (activity !== 'eat') return 0;
  return placeId === 'home' ? 4 : 8;
}

export const TRANSACTION_LABELS = Object.freeze({
  wage: '旧工资',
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
  debt: '赊账',
  'company-revenue': '公司营收',
  'company-project': '公司项目',
  'company-sale': '居民购买',
  'company-invest': '公司投入',
  'company-setup': '创业投入',
  'company-equity': '股权购买',
  'company-promo': '公司推广',
  'company-rent': '店铺租金',
  'stock-buy': '买入股票',
  'stock-sell': '卖出股票'
});

// 全镇经济快照。账本在 world.transactions，余额在居民/玩家身上。
export function economyStats(world) {
  const residents = world?.residents || [];
  const transactions = Array.isArray(world?.transactions) ? world.transactions : [];
  const companies = (Array.isArray(world?.companies) ? world.companies : []).filter(c=>c&&c.status!=='closed');
  const residentMoney = residents.reduce((sum, r) => sum + (Number(r.money) || 0), 0);
  const residentSavings = residents.reduce((sum, r) => sum + (Number(r.savings) || 0), 0);
  const residentDebt = residents.reduce((sum, r) => sum + (Number(r.debt) || 0), 0);
  const sumType = types => transactions.filter(t => types.includes(t.type)).reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const companyRevenue = sumType(['company-revenue','company-project','company-sale']);
  const totalEarned = companyRevenue + sumType(['wage']);
  const totalSpent = sumType(['purchase', 'meal', 'rent', 'player-buy']);
  const totalGifts = sumType(['gift', 'player-gift']);
  const totalInvested = sumType(['company-invest','company-setup','company-equity']);
  const companyPromoSpend = sumType(['company-promo']);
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
    totalInvested,
    companyPromoSpend,
    companyCount: companies.length,
    companyRevenue,
    companySales: transactions.filter(t=>t.type==='company-sale').length,
    companyAvgPrice: companies.length ? Math.round((companies.reduce((s,c)=>s+(Number(c.price)||0),0)/companies.length)*10)/10 : 0,
    transactionCount: transactions.length
  };
}
