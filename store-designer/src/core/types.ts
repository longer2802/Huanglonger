/**
 * 共用場景資料模型：2D 平面圖和 3D 立體圖讀取同一份資料。
 * 單位一律是公尺。平面圖 x 往右、z 往下（往店門口／街道方向），y 是高度。
 * x、z 是物件中心點；rot 是平面圖上順時針的角度（度）。
 * rot = 0 時，物件的正面朝向 +z（朝店門口）。
 */

/** interior：室內店面＋外觀；arcade：騎樓攤車（攤車擺在店門口騎樓）；cart：行動攤車；booth：市集攤位 */
export type Mode = "interior" | "arcade" | "cart" | "booth";
export type Face = "front" | "back" | "left" | "right" | "top";
/** floor：放地上；top：可以放在工作檯上；wall：掛室內牆；facade：掛外牆；ceiling：吊天花板；opening：門窗開口 */
export type Mount = "floor" | "top" | "wall" | "facade" | "ceiling" | "opening";

export interface SObj {
  id: string;
  name: string;
  cat: string;
  type: string;
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  color?: string;
  color2?: string;
  material?: string;
  /** 貼在物件正面的圖片（圖片庫 id） */
  texture?: string;
  parentId?: string | null;
  stationId?: string | null;
  locked?: boolean;
  hidden?: boolean;
  /** 招牌文字、門開向等各種設定 */
  props?: Record<string, any>;
  /** 使用者自行輸入的價格（元） */
  price?: number;
  /** 從舊版平面圖轉入、高度是預設值，需要使用者確認 */
  needsCheck?: boolean;
}

/** 貼在物件或牆面上的圖片（Logo、菜單、海報） */
export interface Decal {
  id: string;
  /** 物件 id，或牆面 "wall:<編號>" */
  targetId: string;
  /** 物件的哪一面；牆面用 "front"=室內側、"back"=室外側 */
  face: Face;
  /** 中心點在該面上的位置，0~1（左→右、下→上） */
  u: number;
  v: number;
  /** 寬度（公尺），高度依圖片比例 */
  w: number;
  aspect: number;
  rot: number;
  opacity: number;
  imageId: string;
  name: string;
  /** 一鍵換風格時保留（不覆蓋） */
  keep?: boolean;
}

export interface Space {
  /** 室內多邊形頂點（順時針），長方形時為四個角 */
  poly: [number, number][];
  w: number;
  d: number;
  h: number;
  wall: number;
  shape: "rect" | "L" | "custom";
  /** L 型：右前方切掉的寬、深 */
  cut?: { w: number; d: number };
  /** 地板厚度（微縮模型底座） */
  slab: number;
  /** 是否畫出牆面（攤車、市集為 false） */
  walls: boolean;
  /** 室外地面（騎樓、人行道）深度 */
  outside: number;
}

export interface Brand {
  nameZh: string;
  nameEn: string;
  slogan: string;
  logoId?: string;
  mascotId?: string;
  menuId?: string;
  posterId?: string;
  primary: string;
  secondary: string;
  accent: string;
  font: "sans" | "serif" | "round";
  mascotName?: string;
}

export interface StyleSettings {
  key: string;
  floorMat: string;
  floorColor: string;
  wallMat: string;
  wallColor: string;
  woodColor: string;
  furnColor: string;
  counterMat: string;
  metal: string;
  glassOpacity: number;
  brightness: number;
  temp: number;
  ceiling: boolean;
}

export interface Station {
  id: string;
  name: string;
  /** 每筆訂單在這一站的作業秒數；沒填時為 null（待設定） */
  sec: number | null;
}

export interface OpsSettings {
  staff: number;
  speed: number;
  ordersPerDay: number | null;
  openHours: number;
  /** 工作站順序（id） */
  sequence: string[];
  includeMove: boolean;
  /** 每筆訂單的往返次數（每一段路要走幾次） */
  tripsPerLeg: number;
}

export interface CheckSettings {
  aisle: number;
  doorClear: number;
  fridgeClear: number;
  seatGap: number;
  detour: number;
}

/** 店面外觀與騎樓（外牆、店面門面、柱子、騎樓地面與天花、樓上樓層、人行道） */
export interface FacadeSettings {
  wallMat: string;
  wallColor: string;
  /** 門框、窗框、鐵捲門顏色 */
  frameColor: string;
  /** 騎樓攤車模式：攤車後方店家的門面 */
  storefront: "glass" | "shutter" | "wood" | "open";
  /** 室內店面：店門口是騎樓（有柱子、天花） */
  arcade: boolean;
  pillars: boolean;
  /** 柱子間距（公尺） */
  pillarSpacing: number;
  pillarW: number;
  pillarMat: string;
  pillarColor: string;
  floorMat: string;
  floorColor: string;
  ceiling: boolean;
  ceilColor: string;
  /** 樓上樓層數（0～3） */
  upper: number;
  upperColor: string;
  /** 顯示人行道路緣與馬路 */
  street: boolean;
  /** 騎樓行人通道淨寬門檻（公尺） */
  walkway: number;
  /** 顯示臺北市攤架尺寸參考提醒 */
  stallRef: boolean;
}

export interface SavedView {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
  zoom: number;
  ortho: boolean;
}

export interface Scheme {
  id: string;
  name: string;
  space: Space;
  objects: SObj[];
  decals: Decal[];
  style: StyleSettings;
  stations: Station[];
  ops: OpsSettings;
  checks: CheckSettings;
  facade?: FacadeSettings;
  renoBudget: number | null;
  note: string;
  thumbId?: string;
}

export interface Project {
  app: "store-designer";
  version: 2;
  id: string;
  name: string;
  mode: Mode;
  /** 子類型，例如 早餐店、雞蛋糕攤車、3×3 公尺 */
  kind: string;
  brand: Brand;
  schemes: Scheme[];
  active: string;
  views: SavedView[];
  createdAt: string;
  updatedAt: string;
  /** 示範專案 */
  demo?: boolean;
  /** 從舊版平面圖轉入 */
  importedFrom?: string;
  /** 已完成「平面圖交接到 3D」的時間 */
  handoff?: string;
}

export interface ImageRec {
  id: string;
  name: string;
  kind: "logo" | "mascot" | "menu" | "poster" | "photo" | "texture" | "thumb" | "glb";
  w: number;
  h: number;
  type: string;
  blob: Blob;
  createdAt: string;
}

/** 我的設備：使用者自訂並儲存的設備 */
export interface MyEquip {
  id: string;
  name: string;
  w: number;
  d: number;
  h: number;
  color: string;
  material: string;
  mount: Mount;
  texture?: string;
  glbId?: string;
  price?: number;
}
