export interface Stamp {
  uid: string
  name: string
}

/** 每筆資料都帶「誰、何時」更新 */
export interface Meta {
  id: string
  updatedBy?: Stamp
  updatedAt?: number // 毫秒
}

export interface Profile {
  name: string
  title: string // 稱謂：阿嬤、爸爸…
  birthYear?: number
  bloodType: string
  chronic: string // 重大慢性病
  allergies: string // 藥物／食物過敏
  hospital: string
  doctor: string
  notes: string // 近期病況重點
}

export interface Member {
  name: string
  photo?: string
}

/** 沒有登入 App 的家人（例如長輩的其他子女），只用來分攤開銷 */
export interface Guest {
  id: string // g_ 開頭
  name: string
}

export interface Family extends Meta {
  name: string
  inviteCode: string
  memberUids: string[]
  members: Record<string, Member>
  guests: Guest[]
  profile: Profile
}

export interface Visit extends Meta {
  date: string // YYYY-MM-DD
  hospital: string
  dept: string
  doctor: string
  diagnosis: string
  orders: string // 醫囑重點
  nextDate: string // 下次回診，可空
  companion: string // 陪同家人
}

export type MedTime = 'morning' | 'noon' | 'evening' | 'bedtime' | 'prn'
export const MED_TIMES: { key: MedTime; label: string }[] = [
  { key: 'morning', label: '早' },
  { key: 'noon', label: '中' },
  { key: 'evening', label: '晚' },
  { key: 'bedtime', label: '睡前' },
  { key: 'prn', label: '需要時' },
]

export interface Med extends Meta {
  name: string
  purpose: string
  dose: string
  times: MedTime[]
  notes: string
  stopped: boolean
}

export const EXPENSE_CATEGORIES = ['醫療', '看護', '營養品', '長照交通', '日常用品', '其他'] as const

export interface Expense extends Meta {
  date: string
  item: string
  category: string
  amount: number
  payer: string // 成員 uid 或 guest id
  split: string[] // 分攤者
  settled: Record<string, boolean> // 分攤者是否已把錢還給墊付者
}

export const CONTACT_ROLES = ['醫院急診', '主治科別', '主要照顧者', '鄰居', '里長', '照服員', '其他'] as const

export interface Contact extends Meta {
  name: string
  role: string
  phone: string
  note: string
}

export interface Backup extends Meta {
  kind: 'support' | 'place' // 誰能支援／物品放哪裡
  title: string // 人名或物品
  detail: string // 能支援什麼／放置位置
  phone: string
}

/** 行事曆：看診、回診、手術、探望、請家人協助（交接班／接送） */
export type EventKind = 'visit' | 'followup' | 'surgery' | 'family' | 'help' | 'other'
export const EVENT_KINDS: { key: EventKind; label: string }[] = [
  { key: 'visit', label: '看診' },
  { key: 'followup', label: '回診' },
  { key: 'surgery', label: '手術' },
  { key: 'family', label: '探望' },
  { key: 'help', label: '請家人協助' },
  { key: 'other', label: '其他' },
]
export const HELP_TYPES = ['交接班', '接送', '陪同就醫', '其他協助'] as const

export interface CareEvent extends Meta {
  date: string // YYYY-MM-DD
  time: string // HH:MM，可空
  kind: EventKind
  title: string
  place: string
  note: string
  /** 由誰負責／陪同：成員 uid 或 guest id；空字串＝尚未有人負責 */
  assignee: string
  /** 只有 kind = help 時使用 */
  helpType: string
}

export type ColName = 'visits' | 'meds' | 'expenses' | 'contacts' | 'backups' | 'events'
export interface ColTypes {
  visits: Visit
  meds: Med
  expenses: Expense
  contacts: Contact
  backups: Backup
  events: CareEvent
}

export const emptyProfile = (): Profile => ({
  name: '',
  title: '',
  bloodType: '',
  chronic: '',
  allergies: '',
  hospital: '',
  doctor: '',
  notes: '',
})
