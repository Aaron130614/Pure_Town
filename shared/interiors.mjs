// 纯纯镇 · 室内平面图数据
// 服务端与浏览器共用：只依赖 shared/layout.mjs，不引入任何 DOM 或前端状态。
//
// 约定：
// - 基础地点 home/cafe/bookstore/gym/store 永远可以进入（地图上已存在）。
// - 动态建筑只有在 world.buildings 里 built:true 且 kind 有对应模板时才能进入。
// - 房间顺序即渲染时的排布顺序：第一行放前 ceil(n/2) 间，第二行放其余房间。
import { LOCATION_BY_ID, PLOTS, buildingTypeById } from './layout.mjs';

/** 大地图上永远可以进入的五处基础室内。 */
export const BASE_INDOOR_IDS = new Set(['home', 'cafe', 'bookstore', 'gym', 'store']);

const BASE_KIND = {
  home: 'apartment',
  cafe: 'cafe',
  bookstore: 'bookstore',
  gym: 'gym',
  store: 'store',
};

// 基础建筑没有 world.buildings 记录时也能给出名字。
const BASE_NAMES = {
  home: '纯纯公寓',
  cafe: '街角咖啡',
  bookstore: '纸页书店',
  gym: '铁树健身房',
  store: '叮当便利店',
};

// ---------- 小工具：让模板数据写起来紧凑一些 ----------
const room = (id, name, icon, ...facilities) => ({
  id,
  name,
  icon,
  facilities: facilities.map(([fname, ficon]) => ({ name: fname, icon: ficon })),
});
const floor = (id, label, ...rooms) => ({ id, name: id.toUpperCase(), label, rooms });

// ---------- 建筑模板 ----------
// 每个模板至少 2 层、每层至少 2 个房间、每个房间 3~5 个设施。
// 设施名尽量控制在 5 个汉字内，方便平面图里的小标签显示。
const TEMPLATES = {
  // 纯纯公寓：六位居民合租的老公寓，三层。
  apartment: {
    floors: [
      floor('1f', '公共空间',
        room('living', '共享客厅', '🛋️',
          ['沙发', '🛋️'], ['电视', '📺'], ['茶几', '🪵'], ['落地灯', '💡'], ['书架', '📚']),
        room('kitchen', '开放厨房', '🍳',
          ['冰箱', '🧊'], ['灶台', '🍳'], ['烤箱', '🔥'], ['洗手池', '🚰'], ['储物柜', '🗄️']),
        room('dining', '餐厅', '🍽️',
          ['餐桌', '🍽️'], ['餐椅', '🪑'], ['餐边柜', '🗄️'], ['花瓶', '🌷'], ['果盘', '🍎']),
        room('entry', '门厅', '🚪',
          ['鞋柜', '👟'], ['换鞋凳', '🪑'], ['雨伞架', '☂️'], ['留言板', '📌'], ['穿衣镜', '🪞'])
      ),
      floor('2f', '卧室与浴室',
        room('bedroom-sun', '暖阳卧室', '🛏️',
          ['单人床', '🛏️'], ['衣柜', '👔'], ['床头柜', '🗄️'], ['台灯', '💡'], ['小书桌', '✍️']),
        room('bedroom-moon', '月光卧室', '🌙',
          ['双人床', '🛏️'], ['衣柜', '👔'], ['梳妆台', '🪞'], ['落地灯', '💡'], ['香薰蜡烛', '🕯️']),
        room('bedroom-star', '星尘卧室', '⭐',
          ['单人床', '🛏️'], ['书架', '📚'], ['吉他', '🎸'], ['懒人沙发', '🛋️'], ['挂灯', '🏮']),
        room('bath', '公共浴室', '🛁',
          ['洗手池', '🚰'], ['淋浴间', '🚿'], ['浴缸', '🛁'], ['马桶', '🚽'], ['洗衣机', '🧺'])
      ),
      floor('3f', '阁楼与阳台',
        room('study', '阁楼书房', '📖',
          ['书架', '📚'], ['大书桌', '✍️'], ['扶手椅', '🪑'], ['落地灯', '💡'], ['旧地球仪', '🌍']),
        room('balcony', '阳光阳台', '🌿',
          ['藤椅', '🪑'], ['小圆桌', '🪵'], ['花架', '🌷'], ['绿植角', '🪴'], ['遮阳伞', '⛱️']),
        room('laundry', '洗衣房', '🧺',
          ['洗衣机', '🧺'], ['烘干机', '💨'], ['洗衣池', '🚰'], ['晾衣架', '👕'], ['洗衣液架', '🧴']),
        room('storage', '储藏室', '📦',
          ['储物架', '🗄️'], ['行李箱', '🧳'], ['工具箱', '🧰'], ['旧唱机', '🎵'], ['备用被褥', '🧶'])
      ),
    ],
  },

  // 住宅：带小院子的一栋小屋。
  house: {
    floors: [
      floor('1f', '起居与厨房',
        room('entry', '玄关', '🚪',
          ['鞋柜', '👟'], ['换鞋凳', '🪑'], ['衣帽架', '🧥'], ['雨伞架', '☂️']),
        room('living', '客厅', '🛋️',
          ['沙发', '🛋️'], ['电视', '📺'], ['茶几', '🪵'], ['落地灯', '💡'], ['绿植', '🪴']),
        room('kitchen', '厨房', '🍳',
          ['冰箱', '🧊'], ['灶台', '🍳'], ['烤箱', '🔥'], ['洗手池', '🚰'], ['调料架', '🧂']),
        room('dining', '餐厅', '🍽️',
          ['餐桌', '🍽️'], ['餐椅', '🪑'], ['餐边柜', '🗄️'], ['花瓶', '🌷'])
      ),
      floor('2f', '卧室与书房',
        room('bedroom-main', '主卧', '🛏️',
          ['双人床', '🛏️'], ['衣柜', '👔'], ['梳妆台', '🪞'], ['床头灯', '💡'], ['飘窗垫', '🪟']),
        room('bedroom-guest', '次卧', '🧸',
          ['单人床', '🛏️'], ['书桌', '✍️'], ['衣柜', '👔'], ['玩具箱', '🧸'], ['小书架', '📚']),
        room('study', '书房', '📖',
          ['书桌', '🖥️'], ['书架', '📚'], ['扶手椅', '🪑'], ['台灯', '💡'], ['地球仪', '🌍']),
        room('bath', '浴室', '🛁',
          ['浴缸', '🛁'], ['洗手池', '🚰'], ['淋浴间', '🚿'], ['马桶', '🚽'], ['洗衣机', '🧺'])
      ),
    ],
  },

  // 诊所：一层接诊，二层留观康复。
  clinic: {
    floors: [
      floor('1f', '接诊与药房',
        room('waiting', '挂号候诊', '🪑',
          ['挂号台', '🛎️'], ['候诊椅', '🪑'], ['饮水机', '🥤'], ['健康宣传栏', '📌']),
        room('consult', '诊室', '🩺',
          ['诊床', '🛏️'], ['诊桌', '🖥️'], ['血压计', '🩺'], ['听诊器', '🩺'], ['检查灯', '💡']),
        room('pharmacy', '药房', '💊',
          ['药柜', '💊'], ['配药台', '🧪'], ['处方架', '📋'], ['冷藏药柜', '❄️']),
        room('treatment', '治疗室', '🩹',
          ['治疗床', '🛏️'], ['器械柜', '🗄️'], ['消毒柜', '🧴'], ['输液架', '💉'])
      ),
      floor('2f', '留观与康复',
        room('observation', '留观室', '🛏️',
          ['留观床', '🛏️'], ['输液架', '💉'], ['床头柜', '🗄️'], ['呼叫铃', '🔔']),
        room('nurse-station', '护士站', '🩺',
          ['护士台', '🛎️'], ['病历柜', '🗄️'], ['药品推车', '🛒'], ['电脑', '🖥️']),
        room('rehab', '康复区', '🦯',
          ['康复训练梯', '🪜'], ['平衡垫', '🧘'], ['助行器', '🦯'], ['按摩床', '🛏️']),
        room('office', '医生办公室', '🖥️',
          ['办公桌', '🖥️'], ['医学书架', '📚'], ['档案柜', '🗄️'], ['绿植', '🪴'])
      ),
    ],
  },

  // 学校：一层教室，二层专用教室与活动厅。
  school: {
    floors: [
      floor('1f', '教室与办公室',
        room('class-1', '一年级教室', '✏️',
          ['课桌', '🪑'], ['黑板', '🖍️'], ['讲台', '📚'], ['作业架', '📂'], ['黑板报', '🎨']),
        room('class-2', '二年级教室', '📖',
          ['课桌', '🪑'], ['黑板', '🖍️'], ['图书角', '📚'], ['地球仪', '🌍'], ['值日表', '📋']),
        room('teachers', '教师办公室', '🖥️',
          ['办公桌', '🖥️'], ['作业本柜', '🗄️'], ['打印机', '🖨️'], ['绿植', '🪴'], ['茶杯', '☕']),
        room('reading-corner', '图书角', '📚',
          ['书架', '📚'], ['阅读垫', '🧘'], ['小板凳', '🪑'], ['绘本架', '🖼️'])
      ),
      floor('2f', '专用教室与活动',
        room('art-room', '美术教室', '🎨',
          ['画架', '🎨'], ['颜料台', '🖌️'], ['洗笔池', '🚰'], ['作品墙', '🖼️']),
        room('music-room', '音乐教室', '🎹',
          ['钢琴', '🎹'], ['合唱台阶', '🎶'], ['节拍器', '⏱️'], ['乐器架', '🎸']),
        room('lab', '科学实验室', '🔬',
          ['实验台', '🧪'], ['显微镜', '🔬'], ['标本柜', '🦋'], ['护目镜', '🥽']),
        room('hall', '多功能厅', '🎭',
          ['小舞台', '🎭'], ['投影幕', '📽️'], ['折叠椅', '🪑'], ['音箱', '🔊'])
      ),
    ],
  },

  // 镇公所：一层办事议事，二层办公会议。
  townhall: {
    floors: [
      floor('1f', '办事与议事',
        room('lobby', '办事大厅', '🛎️',
          ['服务台', '🛎️'], ['等候椅', '🪑'], ['公告栏', '📌'], ['取号机', '🎫'], ['绿植', '🪴']),
        room('council', '议事厅', '🪑',
          ['议事长桌', '🪵'], ['议员椅', '🪑'], ['发言台', '🎤'], ['镇徽', '🏛️'], ['记录台', '📝']),
        room('archive', '档案室', '🗄️',
          ['档案柜', '🗄️'], ['旧卷宗柜', '📜'], ['复印机', '🖨️'], ['装订台', '✂️']),
        room('reception', '接待室', '☕',
          ['沙发', '🛋️'], ['茶几', '🪵'], ['茶水台', '☕'], ['报刊架', '🗞️'])
      ),
      floor('2f', '办公与会议',
        room('mayor-office', '镇长办公室', '🖥️',
          ['镇长办公桌', '🖥️'], ['书架', '📚'], ['会客椅', '🪑'], ['镇务文件柜', '🗄️'], ['绿植', '🪴']),
        room('meeting-room', '会议室', '📋',
          ['会议长桌', '🪵'], ['会议椅', '🪑'], ['投影幕', '📽️'], ['白板', '🖍️']),
        room('finance', '财务室', '🧾',
          ['财务办公桌', '🖥️'], ['保险柜', '🔐'], ['账本柜', '🗄️'], ['票据盒', '🗃️']),
        room('pantry', '茶水间', '☕',
          ['茶水台', '☕'], ['冰箱', '🧊'], ['微波炉', '🍱'], ['小圆桌', '🪵'])
      ),
    ],
  },

  // 图书馆：一层借阅报刊，二层自习与典藏。
  library: {
    floors: [
      floor('1f', '借阅与报刊',
        room('lobby', '借阅大厅', '🛎️',
          ['借阅台', '🛎️'], ['还书箱', '📦'], ['目录卡柜', '🗄️'], ['查询电脑', '🖥️'], ['绿植', '🪴']),
        room('stacks', '书架区', '📚',
          ['文学书架', '📚'], ['历史书架', '📜'], ['科学书架', '🔬'], ['旅行书架', '🗺️'], ['取书梯', '🪜']),
        room('periodicals', '报刊阅览区', '🗞️',
          ['报刊架', '🗞️'], ['阅览桌', '📖'], ['阅览椅', '🪑'], ['台灯', '💡']),
        room('children', '儿童绘本角', '🧸',
          ['绘本架', '🖼️'], ['阅读地毯', '🧶'], ['小沙发', '🛋️'], ['毛绒玩具', '🧸'])
      ),
      floor('2f', '自习与典藏',
        room('study', '自习区', '🖊️',
          ['自习桌', '🖊️'], ['自习椅', '🪑'], ['插座台', '🔌'], ['护眼灯', '💡']),
        room('rare-books', '旧书典藏室', '📜',
          ['典藏柜', '🗄️'], ['古籍架', '📜'], ['修复台', '🛠️'], ['恒湿机', '💨']),
        room('gallery', '展览廊', '🖼️',
          ['手稿展柜', '🖼️'], ['镇史展板', '📌'], ['留言簿', '📓'], ['长凳', '🪑']),
        room('cafe-corner', '咖啡阅览角', '☕',
          ['咖啡机', '☕'], ['沙发', '🛋️'], ['小圆桌', '🪵'], ['新书架', '📚'])
      ),
    ],
  },

  // 咖啡馆：一层吧台/烘焙/客座/储藏，二层阁楼座位与露台。
  cafe: {
    floors: [
      floor('1f', '吧台与客座',
        room('bar', '吧台区', '☕',
          ['吧台', '🪵'], ['咖啡机', '☕'], ['收银台', '🧾'], ['蛋糕柜', '🍰'], ['磨豆机', '⚙️']),
        room('bakery', '烘焙间', '🥐',
          ['烘焙箱', '🔥'], ['操作台', '🪵'], ['面粉架', '🌾'], ['冷却架', '🧁'], ['搅拌机', '🥣']),
        room('seating', '客座区', '🪑',
          ['靠窗卡座', '🛋️'], ['小圆桌', '🪵'], ['高脚凳', '🪑'], ['书架', '📚'], ['绿植', '🪴']),
        room('storage', '储藏间', '📦',
          ['咖啡豆箱', '📦'], ['糖浆架', '🧴'], ['纸杯架', '🥤'], ['清洁柜', '🧹'])
      ),
      floor('2f', '阁楼座位',
        room('window-seats', '临窗座位', '🪟',
          ['沙发', '🛋️'], ['茶几', '🪵'], ['落地灯', '💡'], ['书架', '📚']),
        room('private-room', '小包间', '🎁',
          ['矮桌', '🪵'], ['卡座', '🛋️'], ['留言本', '📓'], ['暖灯', '🏮']),
        room('terrace', '露台', '🌿',
          ['遮阳伞', '⛱️'], ['藤椅', '🪑'], ['花架', '🌷'], ['小圆桌', '🪵'])
      ),
    ],
  },

  // 商店 / 便利店：一层卖场，二层仓库与员工空间。
  store: {
    floors: [
      floor('1f', '卖场与收银',
        room('checkout', '收银区', '🧾',
          ['收银台', '🧾'], ['关东煮台', '🍢'], ['热饮柜', '☕'], ['购物篮', '🧺'], ['糖果架', '🍬']),
        room('snacks', '零食区', '🍿',
          ['薯片架', '🍿'], ['糖果柜', '🍬'], ['巧克力架', '🍫'], ['泡面架', '🍜'], ['饮料柜', '🥤']),
        room('cold', '冷藏区', '❄️',
          ['冷藏柜', '❄️'], ['冰柜', '🧊'], ['牛奶架', '🥛'], ['冰淇淋柜', '🍦'], ['鲜食柜', '🍙']),
        room('daily', '日用区', '🧴',
          ['日用货架', '🧴'], ['文具架', '✏️'], ['电池架', '🔋'], ['雨伞架', '☂️'], ['小五金架', '🔧'])
      ),
      floor('2f', '仓库与休息',
        room('stockroom', '仓库', '📦',
          ['仓库货架', '📦'], ['饮料箱', '🥤'], ['纸箱堆', '🗃️'], ['梯子', '🪜']),
        room('staff-room', '员工休息室', '☕',
          ['小沙发', '🛋️'], ['微波炉', '🍱'], ['茶水台', '☕'], ['员工储物柜', '🗄️']),
        room('office', '店长办公室', '🖥️',
          ['办公桌', '🖥️'], ['监控屏', '📺'], ['账本柜', '🗄️'], ['打印机', '🖨️'])
      ),
    ],
  },

  // 纸页书店：一层新书与咖啡，二层旧书与朗读角。
  bookstore: {
    floors: [
      floor('1f', '新书与咖啡',
        room('front-desk', '借阅前台', '🛎️',
          ['服务台', '🛎️'], ['推荐书堆', '📚'], ['借书登记本', '📓'], ['印章盒', '🖋️'], ['帆布袋架', '👜']),
        room('shelves', '书架长廊', '📚',
          ['文学书架', '📚'], ['历史书架', '📜'], ['旅行书架', '🗺️'], ['绘本架', '🖼️'], ['取书梯', '🪜']),
        room('coffee-corner', '咖啡角', '☕',
          ['咖啡机', '☕'], ['小圆桌', '🪵'], ['靠窗座椅', '🪑'], ['蛋糕柜', '🍰']),
        room('new-arrivals', '新书展台', '🆕',
          ['新书展台', '📖'], ['主题书堆', '📚'], ['海报架', '🖼️'], ['试读椅', '🪑'])
      ),
      floor('2f', '旧书与朗读',
        room('used-books', '旧书区', '📜',
          ['旧书木架', '📚'], ['旧书箱', '🗃️'], ['修复台', '🛠️'], ['价签盒', '🏷️']),
        room('reading', '靠窗阅读区', '🪟',
          ['靠窗沙发', '🛋️'], ['阅读灯', '💡'], ['小茶几', '🪵'], ['毛毯', '🧣']),
        room('reading-corner', '朗读角', '🎤',
          ['小舞台', '🎭'], ['麦克风', '🎤'], ['折叠椅', '🪑'], ['小书架', '📚'])
      ),
    ],
  },

  // 铁树健身房：一层器械/有氧/淋浴，二层操课与休息。
  gym: {
    floors: [
      floor('1f', '器械与有氧',
        room('front-desk', '前台', '🛎️',
          ['前台', '🛎️'], ['会员登记本', '📓'], ['毛巾架', '🧺'], ['饮水机', '🥤']),
        room('strength', '力量区', '🏋️',
          ['哑铃架', '🏋️'], ['杠铃架', '💪'], ['卧推凳', '🪑'], ['深蹲架', '🦵'], ['壶铃架', '🔔']),
        room('cardio', '有氧区', '🏃',
          ['跑步机', '🏃'], ['动感单车', '🚴'], ['划船机', '🚣'], ['椭圆机', '🌀']),
        room('shower', '淋浴间', '🚿',
          ['淋浴隔间', '🚿'], ['洗手池', '🚰'], ['吹风机', '💨'], ['储物柜', '🗄️'], ['体重秤', '⚖️'])
      ),
      floor('2f', '操课与休整',
        room('studio', '操课室', '🧘',
          ['瑜伽垫', '🧘'], ['踏板', '🪜'], ['音响', '🔊'], ['落地镜', '🪞'], ['健身球', '🏐']),
        room('stretch', '拉伸区', '🤸',
          ['拉伸垫', '🧘'], ['泡沫轴', '🌀'], ['弹力带', '🎗️'], ['按摩椅', '💆']),
        room('locker-room', '更衣室', '🚪',
          ['更衣柜', '🗄️'], ['长凳', '🪑'], ['穿衣镜', '🪞'], ['衣架', '🧥']),
        room('lounge', '休息区', '🛋️',
          ['沙发', '🛋️'], ['饮水机', '🥤'], ['杂志架', '🗞️'], ['绿植', '🪴'])
      ),
    ],
  },

  // 工坊：一层木工与材料，二层修理与成品。
  workshop: {
    floors: [
      floor('1f', '木工与材料',
        room('carpentry', '木工间', '🪚',
          ['工作台', '🪚'], ['工具墙', '🧰'], ['台钳', '🔧'], ['木料架', '🪵'], ['图纸桌', '📐']),
        room('materials', '材料间', '🪵',
          ['木板架', '🪵'], ['螺丝柜', '🗄️'], ['油漆柜', '🎨'], ['梯子', '🪜']),
        room('sanding', '打磨角', '🛠️',
          ['打磨机', '🛠️'], ['防护面罩', '🥽'], ['集尘器', '💨'], ['工作凳', '🪑']),
        room('rest', '休息角', '☕',
          ['小沙发', '🛋️'], ['茶水台', '☕'], ['急救箱', '🩹'], ['收音机', '📻'])
      ),
      floor('2f', '修理与成品',
        room('repair', '修理间', '🔧',
          ['修理台', '🔧'], ['零件柜', '🗄️'], ['电烙铁', '🔌'], ['放大镜', '🔍']),
        room('paint', '上漆间', '🎨',
          ['喷漆台', '🎨'], ['晾干架', '🪜'], ['口罩盒', '😷'], ['通风扇', '💨']),
        room('showroom', '成品间', '📦',
          ['成品架', '📦'], ['包装台', '🎁'], ['价签牌', '🏷️'], ['展示桌', '🪵']),
        room('tool-room', '工具库', '🧰',
          ['工具柜', '🧰'], ['电钻架', '🔌'], ['锯片架', '🪚'], ['备用零件箱', '🗃️'])
      ),
    ],
  },

  // 工作室：一层画室与展厅，二层创作与休息。
  studio: {
    floors: [
      floor('1f', '画室与展厅',
        room('painting', '画室', '🎨',
          ['画架', '🎨'], ['颜料台', '🖌️'], ['画布架', '🖼️'], ['洗笔池', '🚰'], ['静物台', '🍎']),
        room('gallery', '展厅', '🖼️',
          ['展示墙', '🖼️'], ['展台', '🪵'], ['射灯', '💡'], ['留言簿', '📓']),
        room('storage', '材料间', '📦',
          ['颜料柜', '🗄️'], ['纸张架', '📜'], ['画框堆', '🖼️'], ['工具箱', '🧰']),
        room('front-desk', '前台', '🛎️',
          ['前台', '🛎️'], ['作品册', '📓'], ['帆布袋架', '👜'], ['绿植', '🪴'])
      ),
      floor('2f', '创作与休息',
        room('writing', '写作间', '✍️',
          ['写作桌', '✍️'], ['书架', '📚'], ['打字机', '⌨️'], ['台灯', '💡']),
        room('music', '音乐角', '🎸',
          ['钢琴', '🎹'], ['吉他', '🎸'], ['录音麦', '🎙️'], ['音箱', '🔊']),
        room('lounge', '休息角', '☕',
          ['沙发', '🛋️'], ['茶几', '🪵'], ['茶水台', '☕'], ['唱片机', '🎵']),
        room('archive', '作品储藏', '🗄️',
          ['作品架', '🗄️'], ['画框箱', '📦'], ['画卷筒', '🎞️'], ['防潮箱', '💨'])
      ),
    ],
  },

  // 花园 / 温室：一层花圃菜畦，二层种子屋与茶座。
  garden: {
    floors: [
      floor('1f', '花圃与温室',
        room('flower-bed', '花圃', '🌷',
          ['郁金香花圃', '🌷'], ['玫瑰丛', '🌹'], ['向日葵花架', '🌻'], ['浇水壶', '🚿']),
        room('veg-patch', '菜畦', '🥬',
          ['番茄架', '🍅'], ['生菜畦', '🥬'], ['胡萝卜畦', '🥕'], ['香草角', '🌿'], ['堆肥箱', '♻️']),
        room('greenhouse', '温室', '🪴',
          ['育苗架', '🌱'], ['多肉架', '🪴'], ['喷雾器', '💨'], ['温度计', '🌡️'], ['小推车', '🛒']),
        room('shed', '工具棚', '🧰',
          ['工具架', '🧰'], ['园艺铲', '⛏️'], ['水管架', '🚿'], ['花盆堆', '🪴'], ['种子袋', '🌱'])
      ),
      floor('2f', '种子屋与茶座',
        room('seed-room', '种子屋', '🌱',
          ['种子柜', '🗄️'], ['育苗灯', '💡'], ['标签盒', '🏷️'], ['播种台', '🪴']),
        room('terrace', '观景台', '🌿',
          ['长椅', '🪑'], ['藤桌', '🪵'], ['遮阳伞', '⛱️'], ['望远镜', '🔭'], ['花架', '🌸']),
        room('tea-corner', '茶座', '🍵',
          ['茶桌', '🍵'], ['藤椅', '🪑'], ['点心篮', '🧺'], ['小书架', '📚'])
      ),
    ],
  },
};

// ---------- 世界数据读取 ----------
function buildingFor(world, locationId) {
  const buildings = Array.isArray(world?.buildings) ? world.buildings : [];
  return buildings.find((b) => b && (b.plotId === locationId || b.id === locationId)) || null;
}

// 'home' 只是基础地图上的门牌号，室内模板按公寓算；动态建筑用 kind 直接查模板。
function templateKindFor(kind) {
  if (kind == null || kind === '') return null;
  const key = kind === 'home' ? 'apartment' : String(kind);
  return Object.prototype.hasOwnProperty.call(TEMPLATES, key) ? key : null;
}

function plotFor(building, locationId) {
  const plotId = building?.plotId || locationId;
  return PLOTS.find((p) => p.id === plotId) || null;
}

function shorten(text, max = 22) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const sentence = (clean.split(/[。！？!?]/)[0] || clean).trim();
  if (sentence.length <= max) return sentence + '。';
  const clauses = sentence.split(/[，,；;]/).map((s) => s.trim()).filter(Boolean);
  let out = '';
  for (const part of clauses) {
    const next = out ? `${out}，${part}` : part;
    if (next.length > max) break;
    out = next;
  }
  if (!out) out = sentence.slice(0, max);
  return out.replace(/[，,；;、]$/, '') + '…';
}

function cloneFloors(floors) {
  return floors.map((f) => ({
    id: f.id,
    name: f.name,
    label: f.label,
    rooms: f.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      icon: r.icon,
      facilities: r.facilities.map((x) => ({ name: x.name, icon: x.icon })),
    })),
  }));
}

function makeInterior({ id, name, desc, kind, template }) {
  return {
    id,
    name,
    subtitle: shorten(desc) || '推门进来，慢慢逛一逛。',
    kind,
    floors: cloneFloors(template.floors),
  };
}

/**
 * 这个地点现在能不能进室内。
 * - 五处基础室内永远为 true；基础户外与不存在的地点永远为 false。
 * - 动态建筑看 world.buildings 的最新状态：built:true 且 kind 有模板才为 true；
 *   空地、施工中、未知 kind 一律 false。
 * @param {{buildings?: Array<object>}} world
 * @param {string} locationId 地图地点 / 地块 id
 * @returns {boolean}
 */
export function isIndoorLocation(world, locationId) {
  if (typeof locationId !== 'string' || !locationId) return false;
  if (BASE_INDOOR_IDS.has(locationId)) return true;
  // 其余基础地点（plaza/park/dock）是户外；已知的基础地点不会再落到动态建筑查找。
  if (Object.prototype.hasOwnProperty.call(LOCATION_BY_ID, locationId)) return false;
  const building = buildingFor(world, locationId);
  if (!building || building.built !== true) return false;
  return templateKindFor(building.kind) !== null;
}

/**
 * 取某个地点的室内平面图数据。不可进入、未建成、没有模板时返回 null。
 * 返回对象的 floors 是模板的副本，调用方可以放心持有/修改，不会污染后续调用。
 * @param {{buildings?: Array<object>}} world
 * @param {string} locationId
 * @returns {null | {id:string,name:string,subtitle:string,kind:string,floors:Array<object>}}
 */
export function interiorFor(world, locationId) {
  if (typeof locationId !== 'string' || !locationId) return null;

  // 基础建筑：始终可以进入，名字/简介取 shared/layout.mjs 的现成地点数据。
  if (BASE_INDOOR_IDS.has(locationId)) {
    const kind = templateKindFor(BASE_KIND[locationId]);
    const template = TEMPLATES[kind];
    const base = LOCATION_BY_ID[locationId];
    return makeInterior({
      id: locationId,
      name: base?.name || BASE_NAMES[locationId] || locationId,
      desc: base?.desc || '',
      kind,
      template,
    });
  }

  // 动态建筑：必须已经建成，且 kind 能对应到一个模板。
  const building = buildingFor(world, locationId);
  if (!building || building.built !== true) return null;
  const kind = templateKindFor(building.kind);
  if (!kind) return null;
  const template = TEMPLATES[kind];
  const type = buildingTypeById(building.kind);
  const plot = plotFor(building, locationId);
  const name = String(building.name || type?.name || plot?.name || '小屋').trim() || '小屋';
  const desc = building.desc || type?.desc || plot?.desc || '';
  return makeInterior({ id: locationId, name, desc, kind, template });
}

/**
 * 给居民分配一个稳定的楼层：同一居民在同一栋楼里永远落在同一层。
 * 只看居民 id（没有 id 时看名字）与建筑 id，不含随机数和时间，孩子/未知居民也会得到合法索引。
 * @param {{id?:string,name?:string}|string|null|undefined} resident
 * @param {{id?:string,floors?:Array<object>}|null|undefined} interior
 * @returns {number} 0..floors.length-1（没有楼层时为 0）
 */
export function residentFloorIndex(resident, interior) {
  const floors = Array.isArray(interior?.floors) ? interior.floors : [];
  const count = floors.length;
  if (count <= 0) return 0;
  const key = resident && typeof resident === 'object'
    ? (resident.id != null ? resident.id : (resident.name != null ? resident.name : ''))
    : (resident != null ? resident : '');
  const salt = interior?.id != null ? interior.id : '';
  // FNV-1a：短字符串也能均匀散开，且完全确定。
  let hash = 2166136261 >>> 0;
  const text = `${String(key)}|${String(salt)}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % count;
}
