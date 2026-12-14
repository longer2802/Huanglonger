// 智能客戶管理系統CRM 資料模型。所有主要資料都有 Meta 欄位（工作空間、擁有者、建立／修改紀錄、軟刪除、版本）。
// 欄位定義與關聯說明見 docs/DATA_MODEL.md。

export type ID = string;
/** 日期字串 YYYY-MM-DD（台北時區） */
export type DateStr = string;
/** 時間戳 ISO 8601 */
export type Iso = string;

export interface Meta {
  id: ID;
  workspaceId: ID;
  ownerId: ID;
  createdAt: Iso;
  updatedAt: Iso;
  createdBy: ID;
  updatedBy: ID;
  deletedAt?: Iso | null;
  version: number;
  syncStatus?: "local" | "pending" | "synced" | "error";
}

export type Grade = "A" | "B" | "C" | "D";
export type Currency = "TWD" | "USD" | "JPY" | "CNY" | "EUR";
/** 計價週期：一次性、月繳、年繳 */
export type PricePeriod = "once" | "month" | "year";

export type TagGroup = "segment" | "need" | "interest" | "scenario" | "custom";

export interface Tag extends Meta {
  name: string;
  group: TagGroup;
  color?: string;
  active: boolean;
  /** 合併後指向的新標籤 */
  mergedInto?: ID | null;
}

export const LIFE_STAGES = ["求學期", "社會新鮮人", "單身工作期", "新婚期", "育兒期", "子女成長期", "空巢期", "準退休", "退休期"] as const;

export interface Customer extends Meta {
  code: string;
  name: string;
  nickname?: string;
  gender?: "" | "男" | "女" | "其他";
  birthday?: DateStr | "";
  phone?: string;
  line?: string;
  email?: string;
  city?: string;
  occupation?: string;
  company?: string;
  family?: string;
  children?: string;
  source?: string;
  referrerId?: ID | "";
  grade: Grade;
  segmentTagIds: ID[];
  needTagIds: ID[];
  /** 主要需求（權重較高），必須是 needTagIds 的子集合 */
  primaryNeedTagIds: ID[];
  interestTagIds: ID[];
  scenarioTagIds: ID[];
  lifeStage?: string;
  interests?: string;
  budgetMin?: number | null;
  budgetMax?: number | null;
  budgetPeriod?: PricePeriod;
  budgetCurrency?: Currency;
  /** 客戶明確拒絕的商品類別 */
  rejectedCategories: string[];
  preferredChannel?: string;
  preferredTime?: string;
  marketingConsent: boolean;
  doNotContact: boolean;
  contactPaused: boolean;
  note?: string;
  /** 首次聯繫起算日（沒有有效聯繫時使用；空白則用建立日期） */
  firstContactBase?: DateStr | "";
  lastEffectiveContactAt?: DateStr | "";
  /** 依等級週期計算後存下，方便排序；以 lib/contact.ts 為準 */
  nextContactDate: DateStr;
  photoId?: ID | "";
  assignedUserId: ID;
  // ---- 2.0 語音秘書新增（皆為選填，舊資料不受影響）----
  /** 分級狀態：待分級（資料不足）／系統建議／使用者確認。舊資料視為 confirmed */
  gradeStatus?: "pending" | "suggested" | "confirmed";
  gradeReason?: string;
  /** 口述得知的年齡（不知道生日時），與記錄日期 */
  ageKnown?: number | null;
  ageKnownOn?: DateStr | "";
  /** 主要需求、痛點、疑慮的文字摘要 */
  needSummary?: string;
  painPoints?: string;
  concerns?: string;
  /** 資料異動紀錄（漸進式補充；衝突需確認） */
  profileHistory?: ProfileChange[];
}

export interface ProfileChange {
  field: string;
  from: unknown;
  to: unknown;
  source: "voice" | "manual" | "import";
  at: Iso;
  confirmed: boolean;
  note?: string;
}

export interface CustomerGradeHistory extends Meta {
  customerId: ID;
  from: Grade | null;
  to: Grade;
  reason?: string;
}

export const RELATION_TYPES = ["配偶", "父母", "子女", "親戚", "朋友", "同事", "同學", "商業夥伴", "推薦人", "其他"] as const;

export interface CustomerRelationship extends Meta {
  fromCustomerId: ID;
  toCustomerId: ID;
  type: (typeof RELATION_TYPES)[number];
  note?: string;
}

export const CONTACT_RESULTS = ["聯繫成功", "未接電話", "訊息未讀", "已讀未回", "客戶拒絕", "需要再次聯繫", "其他結果"] as const;
export type ContactResult = (typeof CONTACT_RESULTS)[number];
export const CONTACT_CHANNELS = ["電話", "LINE", "面談", "視訊", "Email", "社群訊息", "其他"] as const;

export interface ContactLog extends Meta {
  customerId: ID;
  opportunityId?: ID | "";
  at: Iso;
  stage?: number | null;
  channel: string;
  result: ContactResult;
  /** 業務確認為有效聯繫才會重新計算定聯日期 */
  effective: boolean;
  content?: string;
  reaction?: string;
  needs?: string;
  concerns?: string;
  objections?: string;
  nextAction?: string;
  nextDate?: DateStr | "";
  attachmentIds: ID[];
  /** 2.0：同一筆定聯的活動標籤（八階段編號，可多個），主要階段放在 stage */
  activityStages?: number[];
  source?: "voice" | "manual";
}

export type DealStatus = "進行中" | "已成交" | "未成交" | "暫緩" | "已取消";
export const DEAL_STATUSES: DealStatus[] = ["進行中", "已成交", "未成交", "暫緩", "已取消"];

export interface SalesOpportunity extends Meta {
  name: string;
  customerId: ID;
  productId?: ID | "";
  stage: number; // 1..8
  amount?: number | null;
  currency: Currency;
  margin?: number | null;
  probability?: number | null; // 0-100 業務自評
  expectedCloseDate?: DateStr | "";
  lastFollowUpDate?: DateStr | "";
  nextFollowUpDate?: DateStr | "";
  status: DealStatus;
  closedAt?: DateStr | "";
  lostReason?: string;
  competitor?: string;
  note?: string;
  /** 手動指定商品時忽略了硬性排除條件 */
  overrideExclusion?: string;
}

export interface SalesStageHistory extends Meta {
  opportunityId: ID;
  from: number | null;
  to: number;
  statusFrom?: DealStatus | null;
  statusTo?: DealStatus;
  at: Iso;
}

export const CASE_PRIORITIES = ["P1", "P2", "P3", "P4"] as const;
export type CasePriority = (typeof CASE_PRIORITIES)[number];
export const PRIORITY_LABEL: Record<CasePriority, string> = { P1: "P1 緊急", P2: "P2 重要", P3: "P3 一般", P4: "P4 低優先" };
export const CASE_STATUSES = ["待處理", "處理中", "等待客戶", "等待第三方", "已完成", "已取消"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export interface GiftRecord {
  kind: "感謝訊息" | "生日祝福" | "節慶關懷" | "感謝卡" | "禮品";
  giftName?: string;
  date?: DateStr | "";
  amount?: number | null;
  note?: string;
}

export interface ServiceCase extends Meta {
  code: string;
  customerId: ID;
  title: string;
  description?: string;
  category?: string;
  productId?: ID | "";
  stage: number; // 1..6
  priority: CasePriority;
  status: CaseStatus;
  openedAt: DateStr;
  dueDate?: DateStr | "";
  /** 預計處理時間 HH:MM（選填；有日期和時間時會詢問是否排進行程） */
  dueTime?: string;
  assignee?: string;
  progress?: string;
  resolution?: string;
  completedAt?: DateStr | "";
  feedback?: string;
  satisfaction?: number | null; // 1-5
  followUpDate?: DateStr | "";
  gifts: GiftRecord[];
  attachmentIds: ID[];
}

export interface ServiceLog extends Meta {
  caseId: ID;
  at: Iso;
  note: string;
  stage?: number;
  status?: CaseStatus;
}

export const DEFAULT_PRODUCT_CATEGORIES = ["房屋", "土地", "汽車", "保險", "金融商品", "健康商品", "實體商品", "數位商品", "課程", "顧問服務", "其他"];
/** 受監管商品：推薦結果需人工專業確認 */
export const REGULATED_CATEGORIES = ["保險", "金融商品"];

export interface Product extends Meta {
  code: string;
  name: string;
  category: string;
  brand?: string;
  photoIds: ID[];
  intro?: string;
  features?: string;
  pros?: string;
  cons?: string;
  limits?: string;
  risks?: string;
  price?: number | null;
  priceMin?: number | null;
  priceMax?: number | null;
  pricePeriod: PricePeriod;
  currency: Currency;
  paymentMethods?: string;
  segmentTagIds: ID[];
  notSuitableSegmentTagIds: ID[];
  lifeStages: string[];
  needTagIds: ID[];
  excludeTagIds: ID[];
  /** 必要資格：客戶必須具備這些標籤 */
  requiredTagIds: ID[];
  scenarioTagIds: ID[];
  ageMin?: number | null;
  ageMax?: number | null;
  scenarios?: string;
  faq?: string;
  objections?: string;
  objectionTips?: string;
  solves?: string;
  notSolves?: string;
  salesPoints?: string;
  link?: string;
  dataSource?: string;
  dataUpdatedAt?: DateStr | "";
  status: "active" | "inactive";
}

export interface FileRecord {
  id: ID;
  workspaceId: ID;
  ownerType: "customer" | "product" | "contact" | "case";
  ownerId: ID;
  name: string;
  type: string;
  size: number;
  createdAt: Iso;
  blob: Blob;
}

export type TaskSource = "contact" | "opportunity" | "service" | "birthday" | "holiday" | "custom" | "appointment";

/** 自訂待辦（定聯、銷售追蹤、服務、生日等任務由資料即時推導，不會重複產生） */
export interface CustomTask extends Meta {
  title: string;
  customerId?: ID | "";
  category: "自訂待辦" | "節慶關懷" | "預約面談" | "感謝轉介";
  dueDate: DateStr;
  /** 時間 HH:MM（選填；有日期和時間時會詢問是否排進行程） */
  dueTime?: string;
  note?: string;
  done: boolean;
  doneAt?: Iso | "";
  /** 2.0：待安排（只知道大概期間，例如「下週找時間」）；dueDate 為期間最後一天 */
  unscheduled?: boolean;
  windowStart?: DateStr | "";
  /** 每月固定日（完成後自動產生下個月） */
  repeatMonthlyDay?: number | null;
  /** 2.0：準備建議書等追蹤事項 */
  kind?: "follow" | "prepare" | "contact" | "service" | "other";
}

/** 推導任務的狀態覆寫：完成、延後、手動排序 */
export interface TaskState extends Meta {
  key: string;
  postponedTo?: DateStr | "";
  manualRank?: number | null;
  done?: boolean;
  doneAt?: Iso | "";
  /** 完成時記下標題，讓「已完成」清單在來源資料改變後仍看得到 */
  title?: string;
  source?: TaskSource;
  customerId?: ID | "";
}

export interface Appointment extends Meta {
  title: string;
  customerId?: ID | "";
  date: DateStr;
  time?: string;
  durationMin?: number;
  location?: string;
  note?: string;
  /** 2.0：時間待確認、已取消 */
  timeTbd?: boolean;
  cancelled?: boolean;
}

export const REFERRAL_STATUSES = ["尚未取得聯繫同意", "待聯繫", "已聯繫", "已建立關係", "已成交", "暫不聯繫"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export interface Referral extends Meta {
  referrerId: ID;
  /** 已建檔的被介紹人 */
  referredCustomerId?: ID | "";
  referredName: string;
  referredPhone?: string;
  status: ReferralStatus;
  consent: boolean;
  dealAmount?: number | null;
  note?: string;
}

export interface Transaction extends Meta {
  opportunityId: ID;
  customerId: ID;
  productId?: ID | "";
  amount: number;
  currency: Currency;
  date: DateStr;
}

export interface RecommendationResult extends Meta {
  customerId: ID;
  productId: ID;
  score: number;
  level: string;
  excluded: boolean;
  dismissed: boolean;
  computedAt: Iso;
}

export interface AuditLog {
  id: ID;
  workspaceId: ID;
  at: Iso;
  userId: ID;
  action: string;
  entity: string;
  entityId?: ID;
  detail?: string;
}

export interface GradeCycle {
  unit: "day" | "month";
  n: number;
}

export interface Settings extends Meta {
  gradeCycles: Record<Grade, GradeCycle>;
  remindDays: number;
  salesStages: string[];
  serviceStages: string[];
  productCategories: string[];
  theme: "system" | "light" | "dark";
  userName: string;
  plan: "free" | "pro" | "team";
  maskSensitive: boolean;
  customerSeq: number;
  productSeq: number;
  caseSeq: number;
  // ---- 2.0 語音與排程設定（選填，有預設值）----
  voiceTts?: boolean;
  /** 已閱讀並同意：瀏覽器語音辨識可能把音訊傳到瀏覽器廠商的伺服器 */
  voiceCloudConsent?: boolean;
  workDays?: number[];
  workStart?: string;
  workEnd?: string;
  dailyCapacity?: number;
  daysOff?: DateStr[];
}

/** 2.0：語音操作紀錄（防重複、可撤銷、稽核）。不保存錄音，只保存辨識文字與異動內容 */
export interface VoiceOp extends Meta {
  /** 草稿編號：同一份草稿只會執行一次 */
  draftId: string;
  transcript: string;
  status: "done" | "undone" | "failed";
  summary: string[];
  created: { collection: Collection; id: ID }[];
  updated: { collection: Collection; id: ID; before: unknown }[];
  error?: string;
}

export interface Workspace {
  id: ID;
  name: string;
  kind: "main" | "demo";
  createdAt: Iso;
}

export const DEFAULT_SALES_STAGES = ["問候開門", "資訊收集", "需求分析", "建議事項", "解決方案", "遞解成交", "成交見證", "要求轉介介紹"];
export const DEFAULT_SERVICE_STAGES = ["邀約聯繫", "問題收整", "優先次序", "排定行程", "處理問題或售後服務", "贈與感謝"];

export const GRADE_LABEL: Record<Grade, string> = { A: "A 級", B: "B 級", C: "C 級", D: "D 級" };

/** 所有可同步的資料集合 */
export const COLLECTIONS = [
  "customers",
  "customerGradeHistory",
  "customerRelationships",
  "tags",
  "products",
  "contactLogs",
  "salesOpportunities",
  "salesStageHistory",
  "serviceCases",
  "serviceLogs",
  "tasks",
  "taskStates",
  "appointments",
  "referrals",
  "transactions",
  "recommendationResults",
  "settings",
  "voiceOps",
] as const;
export type Collection = (typeof COLLECTIONS)[number];

export interface CollectionMap {
  customers: Customer;
  customerGradeHistory: CustomerGradeHistory;
  customerRelationships: CustomerRelationship;
  tags: Tag;
  products: Product;
  contactLogs: ContactLog;
  salesOpportunities: SalesOpportunity;
  salesStageHistory: SalesStageHistory;
  serviceCases: ServiceCase;
  serviceLogs: ServiceLog;
  tasks: CustomTask;
  taskStates: TaskState;
  appointments: Appointment;
  referrals: Referral;
  transactions: Transaction;
  recommendationResults: RecommendationResult;
  settings: Settings;
  voiceOps: VoiceOp;
}
