// 智慧分類架構：大類、細類、付款方式與關鍵字字典

export type Cat = 'income' | 'purchase' | 'expense' | 'loss' | 'nonop'
export type Method = 'cash' | 'linepay' | 'card' | 'transfer' | 'delivery' | 'other'

export const CAT_ORDER: Cat[] = ['income', 'purchase', 'expense', 'loss', 'nonop']

export const CATS: Record<Cat, { label: string; total: string; hint: string }> = {
  income: { label: '營業收入', total: '營收合計', hint: '賣東西收到的錢' },
  purchase: { label: '進貨貨款', total: '進貨合計', hint: '向廠商買食材、包材' },
  expense: { label: '額外支出', total: '額外支出合計', hint: '水電、租金、雜支' },
  loss: { label: '商品損耗', total: '損耗合計', hint: '報廢、過期、做壞，不另扣成本' },
  nonop: { label: '非營業金流', total: '非營業金流', hint: '老闆投入、私人提款、借還款' },
}

export interface SubDef {
  key: string
  label: string
  cat: Cat
}

export const SUBS: SubDef[] = [
  { key: 'cash', label: '現金營收', cat: 'income' },
  { key: 'linepay', label: 'LINE Pay', cat: 'income' },
  { key: 'card', label: '信用卡', cat: 'income' },
  { key: 'transfer', label: '銀行轉帳', cat: 'income' },
  { key: 'delivery', label: '外送平台', cat: 'income' },
  { key: 'sales', label: '營業收入（未分付款方式）', cat: 'income' },
  { key: 'otherIncome', label: '其他營業收入', cat: 'income' },

  { key: 'food', label: '食材進貨', cat: 'purchase' },
  { key: 'meat', label: '肉品廠商', cat: 'purchase' },
  { key: 'veg', label: '蔬菜廠商', cat: 'purchase' },
  { key: 'egg', label: '雞蛋廠商', cat: 'purchase' },
  { key: 'drink', label: '飲料廠商', cat: 'purchase' },
  { key: 'packaging', label: '包裝耗材', cat: 'purchase' },
  { key: 'otherSupplier', label: '其他供應商', cat: 'purchase' },

  { key: 'utilities', label: '水電費', cat: 'expense' },
  { key: 'gas', label: '瓦斯費', cat: 'expense' },
  { key: 'payroll', label: '人事費', cat: 'expense' },
  { key: 'rent', label: '租金', cat: 'expense' },
  { key: 'cleaning', label: '清潔用品', cat: 'expense' },
  { key: 'repair', label: '設備維修', cat: 'expense' },
  { key: 'transport', label: '交通費', cat: 'expense' },
  { key: 'marketing', label: '行銷費', cat: 'expense' },
  { key: 'otherExpense', label: '其他雜支', cat: 'expense' },

  { key: 'scrap', label: '食材報廢', cat: 'loss' },
  { key: 'expired', label: '商品過期', cat: 'loss' },
  { key: 'failed', label: '製作失敗', cat: 'loss' },
  { key: 'inventory', label: '庫存損耗', cat: 'loss' },
  { key: 'otherLoss', label: '其他營運損耗', cat: 'loss' },

  { key: 'ownerIn', label: '老闆投入資金', cat: 'nonop' },
  { key: 'withdraw', label: '私人提款', cat: 'nonop' },
  { key: 'loan', label: '借款', cat: 'nonop' },
  { key: 'repay', label: '還款', cat: 'nonop' },
]

export const SUB_MAP: Record<string, SubDef> = Object.fromEntries(SUBS.map((s) => [s.key, s]))
export const subsOf = (cat: Cat) => SUBS.filter((s) => s.cat === cat)
export const catOf = (sub: string): Cat | null => SUB_MAP[sub]?.cat ?? null
export const subLabel = (sub: string | null | undefined) => (sub && SUB_MAP[sub]?.label) || '未分類'

/** 非營業金流的方向：+ 流入、− 流出 */
export const NONOP_SIGN: Record<string, 1 | -1> = { ownerIn: 1, loan: 1, withdraw: -1, repay: -1 }

/** 屬於固定開銷的額外支出細類（與「固定開銷預算」比對，避免重複扣除） */
export const FIXED_SUBS = ['rent', 'payroll', 'utilities', 'gas'] as const

export const METHODS: Record<Method, string> = {
  cash: '現金',
  linepay: 'LINE Pay',
  card: '信用卡',
  transfer: '銀行轉帳',
  delivery: '外送平台',
  other: '其他',
}

/** 收入的付款方式 ⇄ 細類 */
export const INCOME_SUB_BY_METHOD: Record<Method, string> = {
  cash: 'cash',
  linepay: 'linepay',
  card: 'card',
  transfer: 'transfer',
  delivery: 'delivery',
  other: 'otherIncome',
}

// ---------------- 關鍵字字典（依優先順序比對） ----------------
type Rule = [RegExp, string]

export const LOSS_RULES: Rule[] = [
  [/過期/, 'expired'],
  [/做壞|做失敗|製作失敗|失敗|燒焦|煎壞|烤焦|做錯|打翻|翻倒/, 'failed'],
  [/盤損|盤虧|庫存損|短少|遺失/, 'inventory'],
  [/報廢|壞掉|丟掉|丟棄|爛掉|發霉|酸掉|臭掉|浪費/, 'scrap'],
  [/損耗|耗損/, 'otherLoss'],
]

export const NONOP_RULES: Rule[] = [
  [/老闆投入|自己投入|投入資金|增資|自己拿錢|自掏腰包|注資/, 'ownerIn'],
  [/私人提款|私人花費|私用|領出來|拿回家|提領|家用/, 'withdraw'],
  [/還款|還錢|還貸款|還借款|繳貸款/, 'repay'],
  [/借款|借錢|借了|跟.{0,6}借|貸款/, 'loan'],
]

export const EXPENSE_RULES: Rule[] = [
  [/瓦斯/, 'gas'],
  [/水電|電費|水費|電力|台電/, 'utilities'],
  [/薪水|薪資|工讀|人事|員工|打工|時薪|勞健保|兼職/, 'payroll'],
  [/房租|租金|店租|攤位費|場地費/, 'rent'],
  [/清潔|洗碗精|洗潔精|垃圾袋|抹布|菜瓜布|漂白水|酒精|衛生紙|拖把/, 'cleaning'],
  [/維修|修理|修繕|保養|換零件|修冰箱|修機器/, 'repair'],
  [/停車|加油|油錢|交通|計程車|高鐵|捷運|公車|運費|車資|過路費|機車/, 'transport'],
  [/廣告|行銷|傳單|宣傳|網紅|名片|招牌|海報|印刷|團購主|導購/, 'marketing'],
  [/雜支|雜費|文具|零錢包|電話費|網路費|手續費|規費|稅/, 'otherExpense'],
]

export const PURCHASE_RULES: Rule[] = [
  [/雞蛋|蛋行|鴨蛋|蛋商|^蛋$|蛋廠商/, 'egg'],
  [/肉品|肉商|豬肉|雞肉|牛肉|羊肉|絞肉|里肌|培根|火腿|肉鬆|雞腿|雞排|肉$|^肉|五花|梅花肉|熱狗|香腸/, 'meat'],
  [/蔬菜|青菜|菜行|菜商|高麗菜|九層塔|香菜|蒜|薑|辣椒|洋蔥|蔥|番茄|生菜|小黃瓜|紅蘿蔔|蘿蔔|水果|菜$|^菜/, 'veg'],
  [/飲料|紅茶|綠茶|奶茶|豆漿|咖啡豆|咖啡|牛奶|鮮奶|奶精|茶葉|糖漿|果汁|汽水|冰塊/, 'drink'],
  [/包材|包裝|紙袋|塑膠袋|提袋|杯子|紙杯|杯蓋|餐盒|紙盒|便當盒|吸管|筷子|免洗|封膜|貼紙|餐具/, 'packaging'],
  [/食材|麵粉|麵皮|蛋餅皮|吐司|麵包|麵條|米|沙拉油|食用油|醬油|醬料|調味|起司|乳酪|奶油|糖|鹽|冷凍|豆腐|海鮮|魚|蝦|果醬|美乃滋|餅皮|麵團|鍋燒|饅頭/, 'food'],
  [/進貨|叫貨|補貨|貨款|批貨|廠商|供應商|批發|商行|公司|行$/, 'otherSupplier'],
]

export const INCOME_WORDS = /營收|營業額|收入|業績|賣了|賣|進帳|入帳|收現|現金收|收款|生意/
export const TOTAL_WORDS = /總共|合計|總計|一共|全部加起來|加起來|總額|共計|小計/

/** 付款方式關鍵字（字串已轉大寫並移除空白） */
export const METHOD_RULES: [RegExp, Method][] = [
  [/LINEPAY|賴PAY|LINE支付|LINE付|賴配|LINE$/, 'linepay'],
  [/信用卡|刷卡|刷/, 'card'],
  [/轉帳|匯款|ATM|轉給/, 'transfer'],
  [/外送|UBER|UBEREATS|FOODPANDA|熊貓|PANDA|LALAMOVE/, 'delivery'],
  [/街口|悠遊付|全支付|一卡通|APPLEPAY|行動支付|電子支付/, 'other'],
  [/現金|付現|收現/, 'cash'],
]

export const UNPAID_WORDS = /還沒付|未付|沒付|先欠|欠著|欠款|賒帳|賒|月結|下次付|還沒給|未結|尚未付款|未付款|還沒入帳|未入帳|還沒收|未收|還沒撥款|未撥款/
export const PAID_WORDS = /已付|付清|付了|已結清|已結|現結|已入帳|入帳了|已收/
export const MONTHLY_WORDS = /月結/
