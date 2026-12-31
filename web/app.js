'use strict';
/* LeaRadio PWA — 重連策略移植自 Android RadioPlayerService：
   指數退避 1s→30s、網路回復立即重連、手動播放強制重連、360 分鐘閒置不自動續播。 */

/* 舊 index.html（沒有 i18n.js）配新 app.js 時的備援。t 用 function 宣告：index.html 內嵌主題腳本有全域 var t，const／let t 會讓整支 app.js 不執行。 */
const I18N = window.LRI18N || { t: key => key, missing: [], onMissing: null };
function t(key, vars) { return I18N.t(key, vars); }

/* 內部「未分類」：沒有分類（或分類已被刪除）的電台歸在這裡。識別字串沿用舊資料的 '自訂'，顯示名稱是「未分類」。 */
const UNCAT = '自訂';
const GROUP_NAME_MAX = 10;                              // 分類名稱最多 10 字
const GROUPS = [];                                      // 分類順序（syncGroups 重建）：使用者分類的 id，最後是 UNCAT

/* 分頁圖示：極簡細線條（24×24、線寬 1.5） */
const tabSvg = inner => `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const GUITAR_ICON = '<g transform="rotate(45 12 12)"><rect x="10.400" y="2" width="3.200" height="3" rx=".7"/><path d="M10.800 5V10.200M13.200 5V10.200"/><path d="M10.800 10.200C9 10.300 8.400 11.800 8.900 12.900 9.300 13.800 9.100 14.300 8.200 15 7.300 15.800 7 16.900 7 18 7 20.400 9.200 22 12 22 14.800 22 17 20.400 17 18 17 16.900 16.700 15.800 15.800 15 14.900 14.300 14.700 13.800 15.100 12.900 15.600 11.800 15 10.300 13.200 10.200z"/><circle cx="12" cy="17" r="1.700"/></g>';   // 吉他（分頁與自訂分類圖示共用）
const PIANO_ICON = '<path d="M4 12V8a4 4 0 0 1 4-4h4.500c2.500 0 3.500 1.800 4.500 3.200C17.800 8.200 18.800 8.800 20 8.800V12"/><rect x="3.500" y="12" width="17" height="5.500" rx=".8"/><path d="M7.800 12v5.500M12 12v5.500M16.200 12v5.500M6.500 17.500V21M17.500 17.500V21"/>';   // 平台鋼琴（分頁與自訂分類圖示共用）
const TAB_ICON = {
  fav:    tabSvg('<path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>'),
  recent: tabSvg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  '自訂': tabSvg('<circle cx="12" cy="9" r="3.2"/><path d="M5.5 19c1-3.3 3.6-5 6.5-5s5.5 1.7 6.5 5"/>'),
};
// 使用者自訂分類可選的圖示（線條風格，與分頁圖示一致）
const CG_ICONS = {
  note: '<path d="M15.600 2.500L18.100 4.200 17.400 9.800 15.400 14.300 12.700 18.200 10.300 21.500 9.400 18.700 5.900 15.300 5.400 11.900 6.700 8.600 9.400 5.800 11.400 3.600z"/>',   // 台灣輪廓（鍵名沿用 note，已儲存的分類不用遷移）
  guitar: GUITAR_ICON,
  mic: '<rect x="9" y="3.500" width="6" height="10" rx="3"/><path d="M6 11.500a6 6 0 0 0 12 0M12 17.500V21M9 21h6"/>',
  headphones: '<path d="M4.500 15v-3a7.500 7.500 0 0 1 15 0v3"/><rect x="3.500" y="14" width="4" height="6" rx="1.500"/><rect x="16.500" y="14" width="4" height="6" rx="1.500"/>',
  keys: PIANO_ICON,
  speaker: '<rect x="6" y="3.500" width="12" height="17" rx="2.500"/><circle cx="12" cy="14.500" r="3.200"/><circle cx="12" cy="7.500" r=".9"/>',
  heart: '<path d="M12 19.500s-7-4.300-7-9.500a3.800 3.800 0 0 1 7-2 3.800 3.800 0 0 1 7 2c0 5.200-7 9.500-7 9.500z"/>',
  star: '<path d="M12 3.600l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>',
  moon: '<path d="M19 14.500A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>',
  sun: '<circle cx="12" cy="12" r="3.800"/><path d="M12 3.500v2M12 18.500v2M3.500 12h2M18.500 12h2M6 6l1.400 1.400M16.600 16.600L18 18M6 18l1.400-1.400M16.600 7.400L18 6"/>',
  book: '<path d="M12 6.500c-1.500-1.200-4-1.700-7-1.500v12.500c3-.2 5.500.3 7 1.500 1.500-1.200 4-1.700 7-1.500V5c-3-.2-5.500.3-7 1.500zM12 6.500V19"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19l8-8"/>',
  /* v171～v172 新增 22 個圖示 */
  music: '<circle cx="8" cy="17" r="2.500"/><path d="M10.500 17V4.500c2 .5 5.500 1.500 5.500 5"/>',   // 音符
  vinyl: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2.800"/><circle cx="12" cy="12" r=".6" fill="currentColor"/><path d="M12 5.500a6.500 6.500 0 0 1 6.500 6.500"/>',   // 黑膠唱片
  sax: '<path d="M7.500 3.500L11 5.500V15a4 4 0 0 0 8 0v-3.500M17 11.500h4"/><path d="M11 8.500h2M11 11.500h2"/>',   // 薩克斯風
  drum: '<ellipse cx="12" cy="10.500" rx="8" ry="3"/><path d="M4 10.500v6c0 1.700 3.600 3 8 3s8-1.300 8-3v-6M9 13.500v5.500M15 13.500v5.500"/><path d="M6.500 3.500l4 5M17.500 3.500l-4 5"/>',   // 鼓
  wave: '<path d="M4 11v2M7 8v8M10 4.500v15M13 7.500v9M16 5v14M19 9.500v5"/>',   // 音波
  mountain: '<path d="M2.500 19.500L9.500 6.500l4.500 8 2.500-4 5 9z"/>',   // 山
  sea: '<path d="M3 9.500c2 0 2-2 4.500-2S10 9.500 12 9.500s2.500-2 4.500-2S19 9.500 21 9.500M3 14.500c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2 2 4.500 2M3 19.500c2 0 2-2 4.500-2s2.500 2 4.500 2 2.500-2 4.500-2 2 2 4.500 2"/>',   // 海浪
  city: '<path d="M3 20.500h18M4.500 20.500V9.500h5.500v11M10 20.500V4h6v16.500M16 20.500v-8h3.500v8"/><path d="M12.500 8h1M12.500 11.500h1M12.500 15h1M7 13h1M7 16.500h1"/>',   // 城市
  cloud: '<path d="M7 18a4 4 0 0 1-.5-7.900A5.500 5.500 0 0 1 17 9a4.500 4.500 0 0 1 0 9z"/>',   // 雲
  car: '<path d="M4 17v-5l2-5h12l2 5v5z"/><path d="M4 12h16M7 17v2.500M17 17v2.500M7.500 14.500h1.500M15 14.500h1.500"/>',   // 汽車
  bus: '<rect x="4.500" y="3.500" width="15" height="14.500" rx="2.500"/><rect x="7" y="6.500" width="10" height="4.500" rx=".8"/><path d="M4.500 13h15M7.500 18v2.500M16.500 18v2.500"/><circle cx="8" cy="15.500" r=".7" fill="currentColor"/><circle cx="16" cy="15.500" r=".7" fill="currentColor"/>',   // 公車
  bike: '<circle cx="6" cy="16.500" r="3.500"/><circle cx="18" cy="16.500" r="3.500"/><path d="M6 16.500l3.500-7H15l3 7M9.500 9.500l2 7M11.500 16.500L15 9.500M6 16.500h5.500M14 7.500h3M15 7.500v2M8 8h3"/>',   // 單車
  rain: '<path d="M7 14a4 4 0 0 1-.5-7.900A5.500 5.500 0 0 1 17 5a4.500 4.500 0 0 1 0 9z"/><path d="M8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>',   // 雨
  flower: '<circle cx="12" cy="9" r="1.500"/><circle cx="12" cy="5" r="2.200"/><circle cx="12" cy="13" r="2.200"/><circle cx="8" cy="9" r="2.200"/><circle cx="16" cy="9" r="2.200"/><path d="M12 15.500V21M12 19c-2 0-3.500-1-4-2.500"/>',   // 花
  tree: '<path d="M12 3.500l5.500 7h-3l4 5.500H5.500l4-5.500h-3z"/><path d="M12 16v4.500"/>',   // 樹
  chat: '<path d="M5 5h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 16h-7l-4.500 4v-4H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 5z"/><path d="M8 9h8M8 12h5"/>',   // 對話框
  dance: '<circle cx="12" cy="4.500" r="1.700"/><path d="M12 7.500V14M12 14l-3 6.500M12 14l3.500 5M12 9.500L7.500 7.500M12 9.500l4.500 2.500 2.500-3"/>',   // 舞蹈
  travel: '<rect x="4" y="8" width="16" height="11.500" rx="2"/><path d="M9 8V6a1.500 1.500 0 0 1 1.500-1.500h3A1.500 1.500 0 0 1 15 6v2M4 13h16M10.500 13v1.500h3V13"/>',   // 旅行
  fuji: '<path d="M2.500 19.500L9 8.500h6l6.500 11z"/><path d="M9 8.500l1.500 2 1.500-1.500 1.500 1.500 1.500-2"/>',   // 富士山
  eiffel: '<path d="M12 2.500V6M10.500 6h3M10.500 6L8.500 14 5 21M13.500 6l2 8L19 21M8.500 14h7M7 17.500h10M7.500 21c1-3.500 8-3.500 9 0"/>',   // 艾菲爾鐵塔
  liberty: '<circle cx="10" cy="8.500" r="1.800"/><path d="M7.500 7l-1.500-1M10 6.200V4.500M12.500 7l1.500-1"/><path d="M12.500 11.500l3-5.500M14 6h3l-.5-2.500h-2z"/><path d="M7.500 11h5L14 19.500H6z"/><path d="M5 19.500h10v2.500H5z"/>',   // 自由女神
  wall: '<path d="M9 20.500V6h1.800v1.800h2.400V6H15v14.500"/><path d="M11 20.500v-3.500a1 1 0 0 1 2 0v3.500"/><path d="M9 14L2.500 16.500v4M15 14l6.500 2.500v4M2.500 20.500h19"/><path d="M4.500 15.700v-1.500h1.800v.8M18.200 15v-.8h1.800v1.500"/>',   // 長城
  /* 以下 13 個是舊內建分類原本的分頁圖示（遷移時一一對應） */
  news: '<path d="M4 5.500h12a1 1 0 0 1 1 1V18.500H6a2 2 0 0 1-2-2z"/><path d="M17 9.500h2.500a.5.5 0 0 1 .5.5v6.500a2 2 0 0 1-3 2"/><rect x="6.500" y="8" width="4.500" height="3.500" rx=".6"/><path d="M12.800 8.500h2M12.800 11h2M6.500 14.200h8M6.500 16.500h5.500"/>',
  police: '<path d="M4.5 17h15v-4.3l-1.7-4.5a1.6 1.6 0 0 0-1.5-1H7.7a1.6 1.6 0 0 0-1.5 1L4.5 12.7z"/><path d="M4.5 12.7h15M6.5 17v2M17.5 17v2"/><circle cx="8" cy="15" r=".55" fill="currentColor"/><circle cx="16" cy="15" r=".55" fill="currentColor"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.500 12h17M12 3.500c2.500 2.500 2.500 14.500 0 17M12 3.500c-2.500 2.500-2.500 14.500 0 17"/>',
  torii: '<path d="M3.500 6.500c3 1.200 14 1.200 17 0"/><path d="M5.500 10h13M8 7v13M16 7v13"/>',
  taiji: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.500a4.250 4.250 0 0 1 0 8.500 4.250 4.250 0 0 0 0 8.500"/>',
  bolt: '<path d="M13.500 3L6 13.500h5.500L10.500 21 18 10.500h-5.500z"/>',
  violin: '<g transform="rotate(45 12 12)"><path d="M10.800 2.800h2.400M12 2.800V10.200"/><path d="M10 10.200C8.200 10.200 7.400 11.600 7.800 12.800 8.100 13.700 10.200 13.900 10.200 14.900 10.200 15.800 7.200 16.100 7.200 18.400 7.200 20.600 9.200 22 12 22 14.800 22 16.800 20.600 16.800 18.400 16.800 16.100 13.800 15.800 13.800 14.900 13.800 13.900 15.900 13.700 16.200 12.800 16.600 11.600 15.800 10.200 14 10.200z"/><path d="M10.300 17v2M13.700 17v2"/></g>',
  conductor: '<circle cx="9" cy="5.500" r="1.600"/><path d="M9 8V14.500M9 14.500L6.500 21M9 14.500L11.500 21M9 9.500l3.500 1 2-3.500M14.500 7L19 3.500M9 9.500L6 12.500"/><circle cx="17.500" cy="17.500" r="1.800"/><path d="M19.300 17.500V10.500c1.200.4 2 1.100 2.200 2.300"/>',
  trumpet: '<path d="M3 12h11"/><path d="M14 12l7-4v8z"/><path d="M7 12v3.500a2 2 0 0 0 4 0V12"/>',
  cup: '<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 10.500h1.500a2 2 0 0 1 0 4H16"/><path d="M8.500 3.500c-.8 1 .8 1.700 0 2.700M12 3.500c-.8 1 .8 1.700 0 2.700"/>',
  zzz: '<path d="M5.500 6.500h5l-5 6h5"/><path d="M13.500 12.500h4l-4 5h4"/>',
  runner: '<path d="M6.500 7.200V3.500l2.200.7"/><circle cx="5.400" cy="7.400" r="1.100"/><circle cx="14" cy="5.300" r="1.700"/><path d="M13.200 8.200L11.500 14"/><path d="M13 9.200l3.500 1.300 1.500-2M12.800 9.200l-3.300 1.300L8 13"/><path d="M11.500 14l4 .8.500 3.200M11.500 14l-2.500 3.500L8 21"/><rect x="12.500" y="18.200" width="8.500" height="2.800" rx=".7"/>',
  tv: '<path d="M8.500 3.500L12 7l3.500-3.500"/><rect x="3" y="7" width="18" height="11.500" rx="2"/><rect x="5.500" y="9.300" width="9.500" height="6.800" rx="1"/><circle cx="18" cy="10.800" r=".6"/><circle cx="18" cy="13.800" r=".6"/><path d="M7 18.500V20M17 18.500V20"/>',
};
const RETRY_MIN = 1000, RETRY_MAX = 30000;
const IDLE_LIMIT_MS = 360 * 60 * 1000;
const STALL_LIMIT_MS = 15000;

/* 版本號：每次改 web/ 要與 sw.js 的 CACHE 一起遞增（版權說明顯示、留言記錄都用這個） */
const APP_VERSION = 'v207';
const $ = id => document.getElementById(id);
const audio = $('audio');
const store = {
  get: (k, d) => { try { const v = localStorage.getItem('lr.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => localStorage.setItem('lr.' + k, JSON.stringify(v)),
};

/* ---------- 階段 B 一次性遷移（舊版內建分類 → 使用者分類） ----------
   v129 以前有 16 個內建分類與 215 台內建電台；v130 起完全不內建。舊瀏覽器裡存的清單原封保留，
   只把「以舊內建分類名稱為鍵」的資料改寫成使用者分類。這裡只保留舊分類的名稱，沒有任何電台資料。 */
const OLD_GROUPS = ['新聞綜合', '警察廣播電臺', '音樂', '西洋流行', '日本流行', '韓國流行', '搖滾', '吉他', '古典', '交響樂', '鋼琴', '爵士', '輕音樂', '睡眠', '健身', '動漫'];
const OLD_GROUP_ICON = { '新聞綜合': 'news', '警察廣播電臺': 'police', '音樂': 'note', '西洋流行': 'globe', '日本流行': 'torii', '韓國流行': 'taiji', '搖滾': 'bolt', '吉他': 'guitar', '古典': 'violin', '交響樂': 'conductor', '鋼琴': 'keys', '爵士': 'trumpet', '輕音樂': 'cup', '睡眠': 'zzz', '健身': 'runner', '動漫': 'tv' };   // 舊分類 → CG_ICONS 的鍵（外觀與舊內建分頁圖示相同）
const MIG_KEYS = ['stations', 'customGroups', 'groupOv', 'order', 'tabOrder', 'hiddenGroups', 'favs', 'hidden', 'recent', 'seeded', 'newIds', 'hideDefaultDone', 'importBackup'];
let migrationMsg = '', migrationNotice = '';   // migrationNotice：失敗時要讓使用者看得到的提示（啟動後以 toast 顯示）
/* id 規則（電台與分類共用）：只允許英數、底線、連字號；排除保留字與 Object.prototype 上的名稱（toString、constructor、__proto__ …），避免被當成物件鍵取值時取到繼承屬性 */
const ID_RE = /^[A-Za-z0-9_-]{1,32}$/;
const RESERVED_IDS = new Set(['prototype', 'fav', 'recent']);
const okId = v => typeof v === 'string' && ID_RE.test(v) && !RESERVED_IDS.has(v) && !(v in Object.prototype);
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function migrateToPlayer() {
  const ls = localStorage;
  try {
    if (ls.getItem('lr.migratedB') !== null) return;           // 已遷移過
    if (ls.getItem('lr.stations') === null && ls.getItem('lr.seeded') === null) { ls.setItem('lr.migratedB', '1'); return; }   // 全新瀏覽器：沒有舊資料，不遷移
  } catch { return; }
  const snap = {};
  let bk = 'lr.migrationBackup';                               // 備份鍵：已有備份就不覆蓋（改存 migrationBackup2），避免蓋掉更早、更完整的原始資料
  try { if (ls.getItem(bk) !== null) bk = 'lr.migrationBackup2'; } catch {}
  let corrupt = false;                                         // true：stations／customGroups 損毀，沒辦法安全遷移
  try {
    MIG_KEYS.forEach(k => { snap[k] = ls.getItem('lr.' + k); });
    const badKeys = [];
    const J = (k, d, must) => {                                // 輔助鍵損毀就用預設值繼續；只有 stations／customGroups（must）損毀才中止
      if (snap[k] == null) return d;
      try { const v = JSON.parse(snap[k]); return v == null ? d : v; }
      catch { if (must) { corrupt = true; throw new Error(k + ' 內容損毀'); } badKeys.push(k); return d; }
    };
    const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
    const sts = J('stations', [], true), cgs0 = J('customGroups', [], true);
    if (!Array.isArray(sts) || !Array.isArray(cgs0)) { corrupt = true; throw new Error('stations／customGroups 格式不符'); }
    const cgs = cgs0.filter(c => isObj(c) && typeof c.id === 'string');
    const gov0 = J('groupOv', {}), gov = isObj(gov0) ? gov0 : {};
    const cgIds = new Set(cgs.map(c => c.id));
    const isOld = n => typeof n === 'string' && OLD_GROUPS.includes(n);
    const validOld = g => isOld(g) || (typeof g === 'string' && (cgIds.has(g) || g === UNCAT));
    const effGroup = s => {                                    // 舊版實際顯示的分類：使用者移動過的（groupOv）優先，其次是存的分類
      const o = hasOwn(gov, s.id) ? gov[s.id] : undefined;
      return validOld(o) ? o : (validOld(s.group) ? s.group : UNCAT);
    };
    const objs = sts.filter(isObj), used = new Set();
    objs.forEach(s => { const g = effGroup(s); if (isOld(g)) used.add(g); });
    const usedIds = new Set(cgIds), idOf = new Map(), migrated = [];
    OLD_GROUPS.filter(n => used.has(n)).forEach(n => {
      if (Array.from(n).length > GROUP_NAME_MAX) throw new Error('分類名稱過長');
      let id; do { id = 'g_' + Math.random().toString(36).slice(2, 8).padEnd(6, '0'); } while (usedIds.has(id));
      usedIds.add(id); idOf.set(n, id); migrated.push({ id, name: n, icon: OLD_GROUP_ICON[n] || 'note' });
    });
    const mapG = g => isOld(g) ? (idOf.get(g) || null) : (validOld(g) ? g : null);
    const dedupe = a => [...new Set(a)];
    const out = {};
    out.stations = objs.map(s => { const g = mapG(effGroup(s)); return { ...s, group: g || UNCAT }; });
    out.customGroups = migrated.concat(cgs);                   // 原內建分類排在前面（與舊版預設順序一致），原有的自訂分類在後
    const savedTab = J('tabOrder', []);
    const oldDefault = OLD_GROUPS.concat(cgs.map(c => c.id));
    out.tabOrder = dedupe((Array.isArray(savedTab) ? savedTab : []).filter(validOld).concat(oldDefault).map(mapG).filter(g => g && g !== UNCAT));
    const hg = J('hiddenGroups', []);
    out.hiddenGroups = dedupe((Array.isArray(hg) ? hg : []).filter(validOld).map(mapG).filter(Boolean));
    if (snap.order != null) {                                  // 損毀或型別不對的 order 視為沒有自訂順序
      const o = J('order', null), og = o && isObj(o.g) ? o.g : {}, ng = Object.create(null);
      Object.keys(og).forEach(k => { if (validOld(k) && Array.isArray(og[k])) { const m = mapG(k); if (m) ng[m] = og[k]; } });
      out.order = { v: 1, g: ng };
    }
    if (snap.favs == null && objs.some(s => s.id === 'bcc')) out.favs = ['bcc'];   // 舊版的預設最愛（只有中廣新聞網）原本沒有寫入，這裡補寫，避免遷移後消失

    ls.setItem(bk, JSON.stringify({ at: Date.now(), from: 'v129', badKeys, keys: snap }));   // 先備份原始字串（含損毀的鍵與舊的匯入復原點；成功後保留，之後的版本再清除）
    Object.keys(out).forEach(k => ls.setItem('lr.' + k, JSON.stringify(out[k])));
    ['seeded', 'newIds', 'hideDefaultDone', 'groupOv', 'importBackup'].forEach(k => ls.removeItem('lr.' + k));   // importBackup 是舊格式的復原點，遷移後不能再套用
    ls.setItem('lr.migratedB', '1');
    migrationMsg = `資料遷移完成：${objs.length} 台電台，新增 ${migrated.length} 個分類` + (badKeys.length ? `；損毀的設定已改用預設值：${badKeys.join('、')}（原始內容在 lr.migrationBackup）` : '');
  } catch (e) {
    const why = e && e.message ? e.message : String(e);
    if (corrupt) {                                             // 資料本身損毀：不動原資料、不寫 migratedB；原始字串另存一份，之後即使被覆蓋也找得回來。每次載入都會再檢查並提示（要人工修復或清除才會恢復）
      try { ls.setItem(bk, JSON.stringify({ at: Date.now(), from: 'v129', corrupt: true, keys: snap })); } catch {}
      migrationMsg = '資料遷移中止：' + why;
      migrationNotice = t('migrate.corrupt');
    } else {
      let ok = true;                                           // 寫入失敗：整體回復原始內容，不寫 migratedB（下次開啟會再試）
      for (let pass = 0; pass < 2; pass++) MIG_KEYS.forEach(k => { try { snap[k] == null ? ls.removeItem('lr.' + k) : ls.setItem('lr.' + k, snap[k]); } catch {} });
      MIG_KEYS.forEach(k => { try { if (ls.getItem('lr.' + k) !== snap[k]) ok = false; } catch { ok = false; } });
      try { if (ok) ls.removeItem(bk); } catch {}
      migrationMsg = '資料遷移失敗，已保留原資料：' + why + (ok ? '' : '（回復未完全成功，備份保留在 ' + bk.slice(3) + '）');
      migrationNotice = t('migrate.failed');
    }
  }
}
migrateToPlayer();
/* 清除遷移備份：遷移已完成（lr.migratedB）且備份超過 24 小時才刪（剛升級的瀏覽器先保留一天；損毀中止的備份不動，因為那時沒有 migratedB） */
function clearMigrationBackups() {
  try {
    if (localStorage.getItem('lr.migratedB') === null) return;
    ['lr.migrationBackup', 'lr.migrationBackup2'].forEach(k => {
      const raw = localStorage.getItem(k);
      if (raw === null) return;
      let at = 0;
      try { const o = JSON.parse(raw); at = o && typeof o.at === 'number' ? o.at : 0; } catch {}
      if (Date.now() - at > 24 * 3600 * 1000) localStorage.removeItem(k);
    });
  } catch {}
}
clearMigrationBackups();

/* 使用者分類（不限數量）：內部用 id 識別（新分類為 g_ 加隨機碼，舊資料的 cg1～cg3 照常有效），名稱與圖示只是顯示用，改名不會弄丟電台歸屬 */
const loadGroups = () => {                              // 只收 id 合規且不重複的分類；名稱最多 10 字；未知圖示改用 note
  const v = store.get('customGroups', []), seen = new Set(), out = [];
  if (!Array.isArray(v)) return out;
  v.forEach(c => { if (c && okId(c.id) && !seen.has(c.id) && typeof c.name === 'string') { seen.add(c.id); out.push({ id: c.id, name: Array.from(c.name).slice(0, GROUP_NAME_MAX).join(''), icon: typeof c.icon === 'string' && hasOwn(CG_ICONS, c.icon) ? c.icon : 'note' }); } });
  return out;
};
const DESC_MAX = 40;   // 電台說明（選填）最多 40 字
const cleanDesc = s => Array.from(s.replace(/[ -‪-‮⁦-⁩]/g, ' ').trim()).slice(0, DESC_MAX).join('');
const loadStations = () => { const v = store.get('stations', []); return Array.isArray(v) ? v.filter(s => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.url === 'string').map(s => { if (s.desc == null) return s; const d = typeof s.desc === 'string' ? cleanDesc(s.desc) : ''; if (d === s.desc) return s; const c = { ...s }; if (d) c.desc = d; else delete c.desc; return c; }) : []; };
let customGroups = loadGroups();                        // [{ id, name, icon }]
const newGroupId = (used = new Set()) => {              // 自動產生不衝突的分類 id
  for (;;) {
    const id = 'g_' + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
    if (!used.has(id) && !customGroups.some(c => c.id === id)) return id;
  }
};
const cgOf = g => customGroups.find(c => c.id === g);
const groupName = g => g === UNCAT ? t('group.uncat') : ((cgOf(g) || {}).name || g);
const groupLabel = groupName;
const tabIcon = g => { const c = cgOf(g); return c ? tabSvg(hasOwn(CG_ICONS, c.icon) ? CG_ICONS[c.icon] : CG_ICONS.note) : (hasOwn(TAB_ICON, g) ? TAB_ICON[g] : ''); };
const stGroup = st => cgOf(st.group) ? st.group : UNCAT;   // 電台實際所在分類：沒有分類或分類已不存在就是「未分類」
function syncGroups() {                                  // 分類順序：使用者分類，最後是「未分類」
  GROUPS.length = 0; customGroups.forEach(c => GROUPS.push(c.id)); GROUPS.push(UNCAT);
}
syncGroups();

let stations = loadStations();
const strList = k => { const v = store.get(k, []); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; };   // 清單型的設定：型別不對（損毀或被改過）就當作空的
const iconFor = n => `/icons/icon-${store.get('palette', 'a')}-${n}.png`;
let currentId = null;                            // 沒有預設電台、不自動播放；null = 尚未選擇電台
let engine = store.get('engine', 'native');      // native | hlsjs
let watchdogOn = store.get('watchdog', true);

let wantPlay = false;          // 使用者意圖：按下播放後為 true
let sysPaused = false;         // 系統暫停（來電、藍牙斷開…）：wantPlay 仍為 true，但主按鈕顯示播放
let hls = null;
let retryPending = false, wdFails = 0, hlsNetFails = 0, lastMark = 0;
let retryTimer = null, retryDelay = RETRY_MIN, reconnects = 0;
let lastTime = 0, lastAdvance = Date.now(), playingSince = 0;
let lastError = '—';

const isHls = u => /\.m3u8(\?|$)/i.test(u);
const cur = () => stations.find(s => s.id === currentId) || null;   // 沒有當前電台時為 null，呼叫端都要處理

/* ---------- 記錄 / 狀態 ---------- */
const logLines = [];
const logTimeFmt = new Intl.DateTimeFormat('zh-TW', { hour12: false, hour: 'numeric', minute: 'numeric', second: 'numeric' });   // 與 toLocaleTimeString('zh-TW',{hour12:false}) 輸出相同
const LOG_MAX = 400, LOG_SHOW = 150, LOG_SAVE_N = 200, LOG_SAVE_MS = 5000;   // 記憶體上限／顯示行數／持久化行數／持久化最短間隔
const refreshLog = () => { $('log').textContent = logLines.slice(-LOG_SHOW).join('\n'); };
let logSavedAt = 0, logSaveTimer = null, logDirty = false;
function saveLog() {   // 把最近記錄寫入 localStorage（lr.diagLog）；失敗一律忽略
  clearTimeout(logSaveTimer); logSaveTimer = null; logDirty = false; logSavedAt = Date.now();
  try { store.set('diagLog', logLines.slice(-LOG_SAVE_N)); } catch {}
}
function log(msg) {
  const ts = logTimeFmt.format(new Date());
  logLines.push(`${ts} ${msg}`);
  if (logLines.length > LOG_MAX) logLines.shift();
  if (!$('paneLog').hidden) refreshLog();   // 記錄區看得到才更新；打開時會補更新一次
  logDirty = true;                           // 節流寫入：距上次寫入滿 5 秒就立即寫，否則排程在滿 5 秒時寫
  if (!logSaveTimer) { const w = logSavedAt + LOG_SAVE_MS - Date.now(); if (w <= 0) saveLog(); else logSaveTimer = setTimeout(saveLog, w); }
}
try {   // 還原上次的記錄（頁面被系統收掉後仍可查看），並加分隔行
  const prev = store.get('diagLog', []);
  if (Array.isArray(prev) && prev.length) { for (const l of prev.slice(-LOG_SAVE_N)) if (typeof l === 'string') logLines.push(l.slice(0, 300)); logLines.push('—— 上次記錄結束 ——'); }
} catch {}
/* 「輕觸播放鍵開始收聽」提示：記錄第一次使用的日期，滿 2 天後不再出現（其他狀態訊息不受影響） */
const HINT_DAYS = 2;
let firstUse = store.get('firstUse', 0);
if (!firstUse) { firstUse = Date.now(); store.set('firstUse', firstUse); }
const hintExpired = () => Date.now() - firstUse >= HINT_DAYS * 86400000;
function setStatus(text, cls = '', hint = false) {
  const el = $('nowStatus');
  if (hint && hintExpired()) text = '';
  el.textContent = text; el.className = 'status ' + cls;
}
const setHint = () => setStatus(t('status.tapToPlay'), '', true);
if (stations.length) setHint(); else setStatus('');

/* ---------- 閒置超時（對應 IdleTimeoutPolicy） ---------- */
const markActive = () => store.set('lastActiveAt', Date.now());
const autoResumeAllowed = () => Date.now() - store.get('lastActiveAt', 0) <= IDLE_LIMIT_MS;

/* ---------- 載入 / 播放 ---------- */
/* hls.js（約 415KB）只在選了 hls.js 引擎且要播 m3u8 時才載入；預設的 Safari 原生引擎完全不需要 */
let hlsLoading = null, hlsFailed = false;
function ensureHlsJs() {
  if (window.Hls) return Promise.resolve(true);
  return hlsLoading || (hlsLoading = new Promise(res => {
    const sc = document.createElement('script');
    sc.src = '/vendor/hls.min.js'; sc.onload = () => res(!!window.Hls);
    sc.onerror = () => { hlsLoading = null; res(false); };
    document.head.appendChild(sc);
  }).then(ok => { if (!ok) hlsFailed = true; return ok; }));
}
if (engine === 'hlsjs') ensureHlsJs();
function destroyHls() { if (hls) { hls.destroy(); hls = null; } }

function load(url) {
  destroyHls(); hlsNetFails = 0;
  const useHlsJs = isHls(url) && engine === 'hlsjs' && window.Hls && Hls.isSupported();
  if (useHlsJs) {
    hls = new Hls({
      lowLatencyMode: false,
      maxBufferLength: 60,          // 對應 Android max buffer 60s
      maxMaxBufferLength: 60,
      backBufferLength: 10,
      manifestLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 15000, timeoutRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 }, errorRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 } } },
      fragLoadPolicy:     { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 20000, timeoutRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 }, errorRetry: { maxNumRetry: 4, retryDelayMs: 1000, maxRetryDelayMs: 8000 } } },
    });
    hls.on(Hls.Events.ERROR, (_, d) => {
      lastError = `hls.js ${d.type}/${d.details}${d.fatal ? ' (fatal)' : ''}`;
      log(lastError);
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR) { if (++hlsNetFails <= 3) hls.startLoad(); else scheduleRetry('hls network'); }
      else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      else scheduleRetry('hls fatal');
    });
    hls.loadSource(url);
    hls.attachMedia(audio);
  } else {
    audio.src = url;
    audio.load();
  }
}

let lastConnect = { id: null, at: 0 };
function connectAndPlay(reason) {
  clearTimeout(retryTimer); retryPending = false;
  const s = cur(); if (!s) return;
  if (pvUrl) pvRelease();   // 匯入預覽正在試聽：主播放開始前先釋放，避免兩個 audio 同時出聲
  if (isHls(s.url) && engine === 'hlsjs' && !window.Hls && !hlsFailed) {   // 引擎尚未載入：載完再連線；載入失敗就改用原生
    setStatus(t('status.loadingEngine'));
    ensureHlsJs().then(() => { if (wantPlay && cur() && cur().id === s.id) connectAndPlay(reason); });
    return;
  }
  if (reason === '手動播放' && !sysPaused && lastConnect.id === s.id && Date.now() - lastConnect.at < 1000) { log('忽略重複連線'); return; }
  // 回前景與網路恢復常同時觸發：同一台、1.5 秒內剛連線過就略過（其他原因不受影響）
  if ((reason === '回前景' || reason === '網路恢復') && lastConnect.id === s.id && Date.now() - lastConnect.at < 1500) { log(`忽略重複連線（${reason}）`); return; }
  lastConnect = { id: s.id, at: Date.now() }; clearSoft(); clearSysPause();
  log(`連線 ${s.name}（${reason}，引擎 ${isHls(s.url) && engine === 'hlsjs' ? 'hls.js' : '原生'}）`);
  setStatus(t('status.connecting'));
lastTime = 0; lastAdvance = Date.now();
  load(s.url);
  const p = audio.play();
  if (p) p.catch(e => {
    lastError = `play() ${e.name}: ${e.message}`; log(lastError);
    if (e.name === 'AbortError') return;   // 被新的 load 取代，非錯誤
    if (e.name === 'NotAllowedError') { wantPlay = false; setHint(); render(); }
    else scheduleRetry('play rejected');
  });
}

function scheduleRetry(reason) {
  if (!wantPlay) return;
  if (!autoResumeAllowed()) {
    wantPlay = false; sysPaused = false; log('閒置超過 360 分鐘，停止自動重連'); setStatus(t('status.idleTimeout')); render(); return;
  }
  if (retryPending) return;                   // 已排程等待中：多個事件同時觸發時不重複排程、不重複加倍退避
  retryPending = true; clearSysPause();
  const d = retryDelay;
  retryDelay = Math.min(retryDelay * 2, RETRY_MAX);
  setStatus(t('status.retryIn', { sec: Math.round(d / 1000) }), 'bad');
  log(`重試排程 ${d}ms（${reason}）`);
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { retryPending = false; reconnects++; connectAndPlay('retry'); }, d);
}

/* ---------- 定時停止（睡眠計時）：記下結束時間點；計時器、每秒檢查、時間更新事件三重保險 ---------- */
let sleepEnd = 0, sleepMin = 0, sleepTimer = null;
const SLEEP_MAX = 720;                                         // 自訂上限 12 小時
function cancelSleep() {
  if (!sleepEnd) return;
  clearTimeout(sleepTimer); sleepEnd = 0; sleepMin = 0; log('定時停止：已取消'); renderSleep();
}
function setSleep(min) {
  clearTimeout(sleepTimer);
  if (!min) { cancelSleep(); return; }
  sleepMin = min; sleepEnd = Date.now() + min * 60000;
  sleepTimer = setTimeout(sleepFire, min * 60000);
  log('定時停止：' + min + ' 分鐘後停止');
  renderSleep();
}
function sleepFire() {
  if (!sleepEnd) return;
  clearTimeout(sleepTimer); sleepEnd = 0; sleepMin = 0;
  log('定時停止：時間到，停止播放');
  if (wantPlay) { pauseSrc = '定時'; userPause(); }
  if (pvUrl) pvRelease();   // 匯入預覽試聽也一起停
  setStatus(t('status.sleepStopped')); renderSleep();
}
function sleepRemainMin() { return Math.max(1, Math.ceil((sleepEnd - Date.now()) / 60000)); }
function renderSleep() {
  $('btnSleep').classList.toggle('armed', !!sleepEnd);
  $('btnSleep').setAttribute('aria-label', sleepEnd ? t('sleep.armedAria', { min: sleepRemainMin() }) : t('sleep.aria'));
  document.querySelectorAll('#sleepPop [data-min]').forEach(b => b.classList.toggle('on', !!sleepEnd && +b.dataset.min === sleepMin));
  $('sleepInfo').hidden = $('sleepOff').hidden = !sleepEnd;
  if (sleepEnd) {
    const d = new Date(sleepEnd), hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
    $('sleepInfo').textContent = t('sleep.info', { min: sleepRemainMin(), time: hh + ':' + mm });
  }
}

function userPlay() {              // 手動播放：除了軟暫停後短時間內的軟恢復，一律重新連線
  if (!cur()) {                    // 還沒選電台：播第一台看得到的；完全沒有電台就什麼都不做
    const first = ordered()[0];
    if (!first) { setStatus(t('status.addFirst')); return; }
    currentId = first.id; updateMediaSession();
  }
  if (softPaused && !hls && softId === currentId && Date.now() - softAt < SOFT_RESUME_MS && audio.getAttribute('src') && !audio.error && !audio.ended) {
    softResume(); return;          // 軟暫停後短時間內：直接繼續，不重設 src、不 load()
  }
  if (softPaused) log(`從軟暫停重連（已暫停 ${((Date.now() - softAt) / 1000).toFixed(0)} 秒）`);
  wantPlay = true; retryDelay = RETRY_MIN; markActive(); clearSoft();
  connectAndPlay('手動播放'); render();
}
function softResume() {
  wantPlay = true; retryDelay = RETRY_MIN; markActive(); clearSoft(); sysPaused = false;
  lastTime = 0; lastAdvance = Date.now();
  const at = Date.now(), t0 = audio.currentTime;
  lastConnect = { id: currentId, at };
  setStatus(t('status.connecting')); log('軟恢復');
  const p = audio.play();
  if (p) p.catch(e => {
    lastError = `play() ${e.name}: ${e.message}`; log(lastError);
    if (e.name === 'AbortError') return;
    if (e.name === 'NotAllowedError') { wantPlay = false; setHint(); render(); }
    else if (wantPlay && lastConnect.at === at) { lastConnect = { id: null, at: 0 }; connectAndPlay('手動播放'); }   // 退回完整重連（清掉防連點紀錄才會放行）
  });
  setTimeout(() => {              // 安全網：5 秒內沒有恢復播放就完整重連（已被其他連線取代則不動作）
    if (!wantPlay || lastConnect.at !== at) return;
    if (audio.paused || (audio.currentTime <= t0 && audio.readyState < 3)) { log('軟恢復逾時，完整重連'); connectAndPlay('軟恢復逾時'); }
  }, SOFT_RESUME_CHECK_MS);
  render();
}
/* 軟暫停：只給鎖屏／耳機的「暫停」用；保留 src 讓 iOS 仍把本 App 當成 Now Playing，逾時才完整釋放 */
const SOFT_ENABLED = true;   // v157 實驗：鎖屏暫停保留 src（讓 iOS 維持 Now Playing），但按播放一律完整重連（SOFT_RESUME_MS=0），避免 v153 的緩衝下降問題
const SOFT_HOLD_MS = 10 * 60 * 1000;
const SOFT_RESUME_MS = 0, SOFT_RESUME_CHECK_MS = 5000;   // 軟暫停後 30 秒內按播放直接繼續；5 秒沒前進則完整重連
let softPaused = false, softTimer = null, softId = null, softAt = 0;
function clearSoft() { softPaused = false; clearTimeout(softTimer); softTimer = null; softId = null; softAt = 0; }
function releaseSoft() {
  if (!softPaused || wantPlay) return;
  clearSoft(); destroyHls(); audio.removeAttribute('src'); audio.load();
  log('軟暫停逾時，釋放串流');
}
let pauseSrc = '', pauseBy = '', pauseByAt = 0;   // 診斷用：暫停來源（呼叫端先設 pauseSrc；pause 事件讀取 pauseBy 後清除）
const clearSysPause = () => { if (sysPaused) { sysPaused = false; render(); } };
function userPause(soft = false, keepSleep = false) {
  wantPlay = false; sysPaused = false; clearTimeout(retryTimer); retryPending = false; if (!keepSleep) cancelSleep();   // 手動停止時一併取消定時（預覽試聽停主播放器時保留）
  clearSoft();
  if (!audio.paused) { pauseBy = pauseSrc || (soft === true ? '軟暫停' : '使用者停止'); pauseByAt = Date.now(); }
  pauseSrc = '';
  audio.pause();
  if (SOFT_ENABLED && soft === true && !hls) {   // 軟暫停（僅原生引擎）：保留 src、不 load()
    softPaused = true; softId = currentId; softAt = Date.now(); softTimer = setTimeout(releaseSoft, SOFT_HOLD_MS);
  } else {
    destroyHls(); audio.removeAttribute('src'); audio.load();   // 直播不保留舊位置
  }
  lastConnect = { id: null, at: 0 }; setPlaybackState('paused');   // 停止後立即再播放不可被防連點擋掉；鎖屏狀態同步
  setStatus(t('status.stopped')); log(soft === true && softPaused ? '使用者暫停（軟）' : '使用者停止'); render();
}
function selectStation(id, play = true) {
  currentId = id; updateMediaSession(); render();
  if (play) userPlay(); else if (wantPlay) userPause();
}
function step(delta) {
  const L = ordered(); if (!L.length) return;
  const i = L.findIndex(s => s.id === currentId);
  selectStation((i < 0 ? L[delta > 0 ? 0 : L.length - 1] : L[(i + delta + L.length) % L.length]).id);
}

/* ---------- audio 事件 ---------- */
audio.addEventListener('play', clearSysPause);
audio.addEventListener('playing', () => {
  sysPaused = false;
  const recentChanged = currentId ? pushRecent(currentId) : false;
  retryDelay = RETRY_MIN; wdFails = 0; hlsNetFails = 0; playingSince = Date.now(); lastAdvance = Date.now();
  markActive(); setStatus(t('status.playing'), 'ok'); setPlaybackState('playing');
  // 緩衝恢復時畫面通常沒有變化：只有「最近」清單變了且正在看、播放狀態或播放鍵顯示會改變時才重畫
  const bodyPlaying = document.body.classList.contains('playing'), btnLabel = $('btnPlay').getAttribute('aria-label');
  if ((recentChanged && activeTab === 'recent') || bodyPlaying !== (wantPlay && !audio.paused) || btnLabel !== t(wantPlay && !sysPaused ? 'player.stop' : 'player.play')) render();
});
audio.addEventListener('waiting', () => { if (wantPlay) { setStatus(t('status.buffering')); log('waiting'); } });
audio.addEventListener('stalled', () => { if (wantPlay) log('stalled'); });
audio.addEventListener('error', () => {
  if (!wantPlay || !audio.getAttribute('src') && !hls) return;
  const e = audio.error;
  lastError = `audio error code=${e ? e.code : '?'} ${e ? e.message : ''}`; log(lastError);
  scheduleRetry('audio error');
});
audio.addEventListener('ended', () => { if (wantPlay) { log('ended（直播不應結束）'); scheduleRetry('ended'); } });
audio.addEventListener('pause', () => {
  // 診斷記錄：有暫停來源旗標（3 秒內）記來源，否則記為系統暫停
  const by = pauseBy && Date.now() - pauseByAt < 3000 ? pauseBy : ''; pauseBy = '';
  diagGap();   // 若正處於中斷，立即以「已暫停」結束
  if (by) log('暫停（來源：' + by + '）');
  else log(`系統暫停（readyState ${audio.readyState}、緩衝 ${bufferedAhead().toFixed(1)}s、wantPlay=${wantPlay}）`);
  // 系統（如來電、藍牙斷開）暫停：不自動重連，同步 UI
  if (wantPlay && !audio.ended && audio.readyState > 0) { sysPaused = true; setStatus(t('status.paused')); }
  setPlaybackState('paused');
  render();
});

/* ---------- 播放診斷記錄（只記錄，不影響播放行為） ---------- */
const GAP_MS = 1500, GAP_LONG_MS = 20000, LOW_BUF_S = 3, LOW_BUF_RESET_S = 8, FREEZE_MS = 10000, EVT_LIMIT_MS = 2000, BEAT_MS = 30000;
let dCT = 0, dAt = 0, dAdv = false, gapAt = 0, gapWarned = false, gapN = 0, gapTotal = 0, gapMax = 0, lowBuf = false, lastTick = 0;
function gapEnd(now, note) {
  const s = (now - gapAt) / 1000;
  gapN++; gapTotal += s; if (s > gapMax) gapMax = s;
  log(`聲音${note ? '中斷結束（' + note + '）' : '恢復'}，中斷 ${s.toFixed(1)} 秒${s * 1000 > GAP_LONG_MS ? ' ⚠ 長中斷' : ''}`);
  gapAt = 0; gapWarned = false;
}
function diagGap() {   // timeupdate 與 2 秒計時器共用：必須極輕量（只比對時間與狀態）
  const ct = audio.currentTime;
  if (!wantPlay || audio.paused) {
    if (gapAt) gapEnd(Date.now(), '已暫停');
    dCT = ct; dAdv = false; return;
  }
  if (ct > dCT) {
    dCT = ct; dAt = Date.now(); dAdv = true;
    if (gapAt) gapEnd(dAt, '');
  } else if (ct < dCT) { dCT = ct; dAt = Date.now(); dAdv = false; }   // 重連／重設：重新起算
  else if (!gapAt && dAdv && Date.now() - dAt >= GAP_MS) {
    gapAt = dAt;
    log(`聲音停止（緩衝 ${bufferedAhead().toFixed(1)}s、readyState ${audio.readyState}、networkState ${audio.networkState}）`);
  }
}
audio.addEventListener('timeupdate', diagGap);
const evtAt = {};
function logLimited(key, msg) {   // 同一事件 2 秒內最多一行
  const n = Date.now();
  if (evtAt[key] && n - evtAt[key] < EVT_LIMIT_MS) return;
  evtAt[key] = n; log(msg);
}
for (const ev of ['emptied', 'suspend', 'seeking', 'seeked', 'ratechange']) {
  audio.addEventListener(ev, () => logLimited(ev, `audio ${ev}（readyState ${audio.readyState}）`));
}
audio.addEventListener('ended', () => { if (!wantPlay) logLimited('ended', 'audio ended（wantPlay=false）'); });   // wantPlay 時已由上方 ended 處理記錄
audio.addEventListener('error', () => { if (!(wantPlay && (audio.getAttribute('src') || hls))) logLimited('error', `audio error code=${audio.error ? audio.error.code : '?'}（未處理）`); });
window.addEventListener('pagehide', e => { log('pagehide persisted=' + e.persisted); if (logDirty) saveLog(); });
window.addEventListener('pageshow', e => log('pageshow persisted=' + e.persisted));
document.addEventListener('freeze', () => log('freeze'));
document.addEventListener('resume', () => log('resume'));

/* ---------- 網路 / 前景恢復 ---------- */
window.addEventListener('online', () => {
  log('網路恢復');
  if (wantPlay && autoResumeAllowed() && (audio.paused || audio.readyState < 3)) {
    retryDelay = RETRY_MIN; reconnects++; connectAndPlay('網路恢復');
  }
});
window.addEventListener('offline', () => { log('網路中斷'); if (wantPlay) setStatus(t('status.offline'), 'bad'); });
document.addEventListener('visibilitychange', () => {
  log('頁面 ' + document.visibilityState);
  if (document.visibilityState === 'visible' && wantPlay) {
    if (!autoResumeAllowed()) { pauseSrc = '閒置'; userPause(); return; }
    if (audio.paused || (audio.readyState < 2 && Date.now() - lastAdvance > 5000)) { reconnects++; connectAndPlay('回前景'); }   // 暫時緩衝不算卡住
  }
});

/* ---------- 卡住偵測 ---------- */
let lastBeat = 0;
setInterval(() => {
  { const n = Date.now();   // 診斷：計時器凍結偵測（只記錄）
    if (lastTick && n - lastTick > FREEZE_MS) log(`計時器被凍結 ${((n - lastTick) / 1000).toFixed(0)} 秒（頁面 ${document.visibilityState}）`);
    lastTick = n; }
  if (sleepEnd && Date.now() >= sleepEnd) sleepFire();
  if (sleepEnd && !$('sleepPop').hidden) renderSleep();
  diagGap();
  if (gapAt && !gapWarned && Date.now() - gapAt > GAP_LONG_MS) { gapWarned = true; log('⚠ 聲音中斷已超過 20 秒'); }
  if (wantPlay && !audio.paused && dAdv) {   // 緩衝偏低：一段低緩衝期間只記一次，回升到 8 秒以上才重新計
    const b = bufferedAhead();
    if (!lowBuf && b < LOW_BUF_S) { lowBuf = true; log(`緩衝偏低 ${b.toFixed(1)}s（readyState ${audio.readyState}）`); }
    else if (lowBuf && b >= LOW_BUF_RESET_S) lowBuf = false;
  }
  if (wantPlay && !audio.paused && Date.now() - lastBeat >= BEAT_MS) {   // 心跳記錄：證明背景期間仍在播放
    lastBeat = Date.now();
    log(`♥ ${document.visibilityState} t=${audio.currentTime.toFixed(0)}s 緩衝=${bufferedAhead().toFixed(0)}s rs=${audio.readyState} 重連=${reconnects} 中斷=${gapN}次/${gapTotal.toFixed(0)}s/最長${gapMax.toFixed(0)}s`);
  }
  if (wantPlay && Date.now() - lastMark >= 30000 && autoResumeAllowed()) { lastMark = Date.now(); markActive(); }   // 閒置時間點不必每 2 秒寫一次
  updateDiag();
  if (!wantPlay || !watchdogOn || audio.paused) return;
  if (audio.currentTime !== lastTime) { lastTime = audio.currentTime; lastAdvance = Date.now(); return; }
  if (Date.now() - lastAdvance > STALL_LIMIT_MS) {
    log('卡住 15 秒，強制重連'); lastAdvance = Date.now(); reconnects++;
    if (++wdFails > 2) scheduleRetry('watchdog');   // 連續多次重連仍卡住：改走指數退避，不再每 15 秒硬重連
    else connectAndPlay('watchdog');
  }
}, 2000);

/* ---------- MediaSession（鎖定螢幕 / CarPlay Now Playing） ---------- */
const setPlaybackState = st => { try { if ('mediaSession' in navigator) navigator.mediaSession.playbackState = st; } catch {} };
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const s = cur();
  try {
    if (!s) { navigator.mediaSession.metadata = null; return; }   // 沒有當前電台：清掉鎖定螢幕上的資訊
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.name, artist: groupName(stGroup(s)), album: 'LeaRadio',
      artwork: [{ src: iconFor(192), sizes: '192x192', type: 'image/png' }, { src: iconFor(512), sizes: '512x512', type: 'image/png' }],
    });
  } catch {}
}
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; log('audioSession ' + (navigator.audioSession ? navigator.audioSession.type : '不支援')); } catch (e) { log('audioSession 設定失敗 ' + e.name); }   // iOS 17+：宣告為播放類音訊
if ('mediaSession' in navigator) {
  const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  h('play', () => { log('鎖屏動作 play'); userPlay(); });
  h('pause', () => { log('鎖屏動作 pause'); pauseSrc = '鎖屏暫停'; userPause(true); });
  h('stop', () => { log('鎖屏動作 stop'); pauseSrc = '鎖屏停止'; userPause(); });
  h('previoustrack', () => { log('鎖屏動作 previoustrack'); step(-1); }); h('nexttrack', () => { log('鎖屏動作 nexttrack'); step(1); });
}

/* ---------- 診斷 ---------- */
function bufferedAhead() {
  const ct = audio.currentTime, b = audio.buffered;
  for (let i = 0; i < b.length; i++) if (ct >= b.start(i) - 0.1 && ct <= b.end(i)) return b.end(i) - ct;
  return 0;
}
function updateDiag() {
  if (!$('dlgSettings').open) return;
  const up = playingSince && !audio.paused ? Math.round((Date.now() - playingSince) / 1000) : 0;
  $('diag').textContent =
`狀態: ${wantPlay ? '想播放' : '停止'} / paused=${audio.paused} readyState=${audio.readyState}
前向緩衝: ${bufferedAhead().toFixed(1)} 秒
連續播放: ${up} 秒
重連次數: ${reconnects}（目前退避 ${retryDelay} ms）
網路: ${navigator.onLine ? '在線' : '離線'}
引擎: ${engine}${hls ? '（hls.js 運作中）' : ''}
最後錯誤: ${lastError}`;
}

/* ---------- UI ---------- */
const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2.5"/></svg>',
};
let hidden = new Set(strList('hidden'));          // 使用者隱藏的電台（不會刪除，隨時可再顯示）
const isShown = s => !hidden.has(s.id) || s.id === currentId;
// 分類內排序：中文名稱電台維持原順序排前面，英文名稱電台依字母順序排後面；「未分類」維持加入順序
const isEn = st => /^[A-Za-z0-9]/.test(st.name);
const zhCol = new Intl.Collator('zh', { sensitivity: 'base' }), enCol = new Intl.Collator('en', { sensitivity: 'base', numeric: true });   // 只建立一次
const zhCmp = (a, b) => zhCol.compare(a.name, b.name);          // 中文依拼音
const enCmp = (a, b) => enCol.compare(a.name, b.name);
const defaultSorted = (g, list) => g === UNCAT ? list : list.filter(st => !isEn(st)).sort(zhCmp).concat(list.filter(isEn).sort(enCmp));   // 「未分類」維持加入順序
// 使用者自訂順序（lr.order = { v:1, g:{ 分類: [電台 id…] } }）：只在該分類第一次拖曳後才建立；
// 顯示時只取還存在且仍在該分類的電台，新增／移入的電台接在最後面（依預設規則）
const getOrder = () => {                                // 回傳沒有原型的物件，用分類 id 取值不會取到 toString 之類的繼承屬性
  const o = store.get('order', null), g = o && typeof o === 'object' && o.g && typeof o.g === 'object' && !Array.isArray(o.g) ? o.g : {}, r = Object.create(null);
  Object.keys(g).forEach(k => { if (Array.isArray(g[k])) r[k] = g[k].filter(x => typeof x === 'string'); });
  return r;
};
const setOrder = g => store.set('order', { v: 1, g });
const inGroup = (g, ord = getOrder()) => {                // ord：呼叫端單次迴圈內共用，不跨 render 快取
  const list = stations.filter(st => stGroup(st) === g);
  const def = defaultSorted(g, list), saved = ord[g];
  if (!saved) return def;
  const byid = new Map(list.map(st => [st.id, st])), seen = new Set(), out = [];
  saved.forEach(id => { const st = byid.get(id); if (st && !seen.has(id)) { out.push(st); seen.add(id); } });
  return out.concat(def.filter(st => !seen.has(st.id)));
};
// 把「畫面上看得到的電台」的新順序，放回完整清單中它們原本佔的位置（被隱藏的電台位置不變）
const mergeOrder = (fullIds, visNew) => {
  const vs = new Set(visNew); let k = 0;
  return fullIds.map(id => vs.has(id) ? visNew[k++] : id);
};
// 左側分頁順序：使用者長按拖曳後的順序（lr.tabOrder），沒有設定則依分類建立順序；新增的分類自動補在後面；「未分類」固定在最後
const groupOrder = () => {                              // 「未分類」固定排最後
  const saved = strList('tabOrder').filter(g => g !== UNCAT && GROUPS.includes(g));
  const head = [...new Set(saved)];
  return head.concat(GROUPS.filter(g => g !== UNCAT && !head.includes(g)), [UNCAT]);
};
const ordered = () => { const ord = getOrder(); return groupOrder().filter(g => groupShown(g)).flatMap(g => inGroup(g, ord).filter(isShown)); };
let hiddenGroups = new Set(strList('hiddenGroups'));   // 使用者在設定裡關閉顯示的分類
const groupShown = g => !hiddenGroups.has(g);
let activeTab = 'fav';   // 預設停在「最愛」（不存在或被關閉時 render() 會退回最愛）
let favs = strList('favs');                  // 我的最愛
let recent = strList('recent');                // 最近播放（最新在前）
const byId = id => stations.find(s => s.id === id);
const isFav = id => favs.includes(id);
function toggleFav(id) {
  favs = isFav(id) ? favs.filter(x => x !== id) : [...favs, id];
  store.set('favs', favs); render();
}
function pushRecent(id) {
  if (recent[0] === id) return false;        // 已在最前面：不重寫
  recent = [id, ...recent.filter(x => x !== id)].slice(0, 6);
  store.set('recent', recent);
  return true;
}
const STAR = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>';

/* ---------- 左滑「移除」、右滑「移動」；都可在 8 秒內復原 ---------- */
const ACTION_W = 88;
let openSwipe = null;      // { li, row, x }：目前被滑開的列（同時只會有一列），x = ±ACTION_W
let swipedAt = 0;          // 剛滑動完的時間，用來避免放手時誤觸點擊
function closeSwipe(exceptLi) {
  if (openSwipe && openSwipe.li !== exceptLi) {
    openSwipe.row.style.transform = ''; openSwipe.li.classList.remove('open'); openSwipe = null;
  }
}
document.addEventListener('pointerdown', e => {          // 點到別處就收回
  if (openSwipe && !openSwipe.li.contains(e.target)) { closeSwipe(); swipedAt = Date.now(); }
}, true);

function setGroupsHidden(ids, hide) {
  ids.forEach(g => hide ? hiddenGroups.add(g) : hiddenGroups.delete(g));
  store.set('hiddenGroups', [...hiddenGroups]); render();
}
const shownNote = ids => ids.map(g => t('group.autoShown', { name: groupName(g) })).join('\n');
function moveStation(st, g) {
  const prev = stGroup(st), opened = hiddenGroups.has(g) ? [g] : [];
  const apply = ng => { st.group = ng; store.set('stations', stations); render(); };
  apply(g); setGroupsHidden(opened, false);
  const note = opened.length ? '\n' + shownNote(opened) : '';
  showUndo(t('station.moved', { name: st.name, group: groupLabel(g) }) + note, () => { setGroupsHidden(opened, true); apply(prev); });
}
function openMove(st) {
  $('moveTitle').textContent = t('station.moveTitle', { name: st.name });
  const box = $('moveList'); box.innerHTML = '';
  groupOrder().forEach(g => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'mvopt';
    const cur = stGroup(st) === g;
    b.disabled = cur; if (cur) b.classList.add('cur');
    b.innerHTML = tabIcon(g) + '<span></span>' + (cur ? t('station.current.html') : '');
    b.querySelector('span').textContent = groupLabel(g);
    b.onclick = () => { $('dlgMove').close(); moveStation(st, g); };
    box.appendChild(b);
  });
  $('dlgMove').showModal();
}
$('btnMoveCancel').onclick = () => $('dlgMove').close();
const swipeable = st => st.id !== currentId;   // 目前選取的電台不可滑

function attachSwipe(li, row, st) {
  const act = document.createElement('button');
  act.type = 'button'; act.className = 'swipe-act del'; act.textContent = t('station.remove');
  li.appendChild(act);
  act.onclick = ev => { ev.stopPropagation(); closeSwipe(); removeStation(st); };
  const mv = document.createElement('button');            // 右滑：移動到其他分類
  mv.type = 'button'; mv.className = 'swipe-act move'; mv.textContent = t('station.move');
  li.appendChild(mv);
  mv.onclick = ev => { ev.stopPropagation(); closeSwipe(); openMove(st); };

  let sx = 0, sy = 0, base = 0, tracking = false, dragging = false, pid = null;
  row.style.touchAction = 'pan-y';                        // 垂直捲動交給瀏覽器，橫向由我們處理
  row.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.star')) return;
    sx = e.clientX; sy = e.clientY; pid = e.pointerId; tracking = true; dragging = false;
    base = openSwipe && openSwipe.li === li ? openSwipe.x : 0;
  });
  row.addEventListener('pointermove', e => {
    if (!tracking || e.pointerId !== pid || rowDragging) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!dragging) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        dragging = true; row.setPointerCapture?.(pid); closeSwipe(li); row.classList.add('dragging');
      } else if (Math.abs(dy) > 10) { tracking = false; return; }
    }
    if (dragging) row.style.transform = `translateX(${Math.max(-ACTION_W * 1.15, Math.min(ACTION_W * 1.15, base + dx))}px)`;
  });
  const end = e => {
    if (!tracking || e.pointerId !== pid) return;
    tracking = false;
    if (!dragging) return;
    row.classList.remove('dragging'); swipedAt = Date.now();
    const x = new DOMMatrix(getComputedStyle(row).transform).m41;
    if (Math.abs(x) > ACTION_W / 2) { const ox = x < 0 ? -ACTION_W : ACTION_W; row.style.transform = `translateX(${ox}px)`; openSwipe = { li, row, x: ox }; li.classList.add('open'); }
    else { row.style.transform = ''; if (openSwipe && openSwipe.li === li) openSwipe = null; li.classList.remove('open'); }
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
}

/* ---------- 長按電台列後上下拖曳：調整順序（分類頁與最愛頁） ---------- */
let rowDragging = false;
function attachRowDrag(li, row) {
  let timer = null, sx = 0, sy = 0, pid = null, lastY = 0, raf = 0;
  const list = () => li.parentElement;
  const stop = () => { clearTimeout(timer); timer = null; cancelAnimationFrame(raf); raf = 0; };
  const finish = () => {
    stop();
    if (!rowDragging) return;
    rowDragging = false; swipedAt = Date.now();
    li.classList.remove('lift'); li.style.transform = '';
    const vis = [...list().children].map(el => el.dataset.id);
    if (activeTab === 'fav') { favs = mergeOrder(favs, vis); store.set('favs', favs); }
    else { const o = getOrder(); o[activeTab] = mergeOrder(inGroup(activeTab).map(x => x.id), vis); setOrder(o); }
    render();
  };
  const place = () => {
    const others = [...list().children].filter(el => el !== li);
    const ref = others.find(el => { const r = el.getBoundingClientRect(); return lastY < r.top + r.height / 2; }) || null;
    if (li.nextElementSibling !== ref) list().insertBefore(li, ref);
    li.style.transform = '';
    const r = li.getBoundingClientRect();
    li.style.transform = 'translateY(' + (lastY - (r.top + r.height / 2)) + 'px)';
  };
  const loop = () => {                                           // 拖到畫面上下緣時自動捲動
    if (!rowDragging) return;
    const h = innerHeight, edge = 90;
    if (lastY < edge) scrollBy(0, -10); else if (lastY > h - edge) scrollBy(0, 10);
    place(); raf = requestAnimationFrame(loop);
  };
  row.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.star')) return;
    sx = e.clientX; sy = e.clientY; lastY = sy; pid = e.pointerId; stop();
    timer = setTimeout(() => {                                   // 按住約 0.4 秒且沒移動才進入拖曳
      timer = null; rowDragging = true; closeSwipe(); li.classList.add('lift');
      try { row.setPointerCapture(pid); } catch {}
      if (navigator.vibrate) navigator.vibrate(10);
      raf = requestAnimationFrame(loop);
    }, 400);
  });
  row.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    if (!rowDragging) { if (timer && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) stop(); return; }
    lastY = e.clientY; place();
  });
  row.addEventListener('touchmove', e => { if (rowDragging) e.preventDefault(); }, { passive: false });   // 拖曳時不要捲動頁面
  row.addEventListener('pointerup', finish);
  row.addEventListener('pointercancel', finish);
  row.addEventListener('contextmenu', e => e.preventDefault());
}

function stationRow(st, swipe = false) {
  const li = document.createElement('li');
  if (st.id === currentId) li.className = 'active';
  li.innerHTML = '<div class="row"><div class="info" role="button" tabindex="0"><div class="name"></div><div class="desc"></div><div class="tag"></div></div><span class="eq"><i></i><i></i><i></i></span><button class="star" type="button"></button></div>';
  const row = li.querySelector('.row');
  li.dataset.id = st.id;
  li.querySelector('.name').textContent = st.name;
  li.querySelector('.desc').textContent = typeof st.desc === 'string' ? st.desc : '';
  li.querySelector('.tag').textContent = groupName(stGroup(st));
  const star = li.querySelector('.star');
  star.innerHTML = STAR;
  star.classList.toggle('on', isFav(st.id));
  star.setAttribute('aria-label', t(isFav(st.id) ? 'station.unfav' : 'station.fav'));
  star.setAttribute('aria-pressed', isFav(st.id) ? 'true' : 'false');
  if (st.id === currentId) li.setAttribute('aria-current', 'true');
  const infoEl = li.querySelector('.info');
  infoEl.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selectStation(st.id); } });
  star.onclick = ev => { ev.stopPropagation(); toggleFav(st.id); };
  row.onclick = () => {                                  // 整列都可點，手指好按
    if (Date.now() - swipedAt < 350) return;
    if (openSwipe) { closeSwipe(); return; }
    selectStation(st.id);
  };
  if (swipe && swipeable(st)) attachSwipe(li, row, st);
  if (activeTab !== 'recent') attachRowDrag(li, row);
  return li;
}

/* 復原提示：管理視窗開著時顯示在視窗內，否則顯示在畫面下方 */
let undoFn = null, undoTimer = null;
/* 訊息第一行是狀態（粗體、放大），其餘是細節 */
function setMsg(el, text) {
  const i = text.indexOf(String.fromCharCode(10)); el.textContent = '';
  if (i < 0) { el.textContent = text; return; }
  const b = document.createElement('b'); b.textContent = text.slice(0, i);
  el.append(b, text.slice(i + 1));
}
function showUndo(text, fn) {
  undoFn = fn; clearTimeout(undoTimer);
  $('btnUndo').hidden = $('btnToastUndo').hidden = !fn;   // 沒有復原動作時只顯示訊息
  const host = [$('dlgManage'), $('dlgGroupPick')].find(d => d.open), inDialog = !!host;
  if (host) host.querySelector('.actions').before($('undoBar'));
  const bar = inDialog ? $('undoBar') : $('toast');
  setMsg(inDialog ? $('undoText') : $('toastText'), text);
  $('undoBar').hidden = true; $('toast').hidden = true; bar.hidden = false;
  $('toastScrim').hidden = inDialog;
  undoTimer = setTimeout(hideUndo, 8000);
}
function hideUndo() { $('undoBar').hidden = true; $('toast').hidden = true; $('toastScrim').hidden = true; undoFn = null; }
/* 站內確認視窗（取代系統 confirm：系統視窗只跟手機明暗走、跟不上 App 設定的明暗）。回傳 Promise<boolean> */
function askConfirm(title, text, yes) {
  return new Promise(res => {
    const d = $('dlgConfirm'); let ans = false;
    $('cfTitle').textContent = title; $('cfText').textContent = text; $('btnCfYes').textContent = yes || t('confirm.yes');
    $('btnCfYes').onclick = () => { ans = true; d.close(); };
    $('btnCfNo').onclick = () => d.close();
    d.addEventListener('close', () => res(ans), { once: true });
    d.showModal();
  });
}
function doUndo() { const f = undoFn; hideUndo(); if (f) { f(); if ($('dlgManage').open) renderManage(); if ($('dlgGroupPick').open) renderGroupPick(); } }

/* ---------- 長按分頁圖示拖曳調整上下順序（最愛、最近固定在最上面） ---------- */
let tabDragAt = 0, tabDragging = false;
const isCatTab = el => el.dataset.key && el.dataset.key !== 'fav' && el.dataset.key !== 'recent';
function attachTabDrag(b) {
  let timer = null, startY = 0;
  const nav = $('tabs');
  const end = () => {
    clearTimeout(timer); timer = null;
    if (!tabDragging) return;
    tabDragging = false; tabDragAt = Date.now();
    b.classList.remove('lift'); b.style.transform = '';
    const shownOrder = [...nav.children].filter(isCatTab).map(el => el.dataset.key);
    store.set('tabOrder', shownOrder.concat(groupOrder().filter(g => !shownOrder.includes(g))));
    render();
  };
  b.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startY = e.clientY; clearTimeout(timer);
    timer = setTimeout(() => {                                   // 按住約 0.4 秒才進入拖曳，一般點擊與捲動不受影響
      timer = null; tabDragging = true; b.classList.add('lift');
      try { b.setPointerCapture(e.pointerId); } catch {}
      if (navigator.vibrate) navigator.vibrate(10);
    }, 400);
  });
  b.addEventListener('pointermove', e => {
    if (!tabDragging) { if (timer && Math.abs(e.clientY - startY) > 10) { clearTimeout(timer); timer = null; } return; }
    b.style.transform = '';
    const others = [...nav.children].filter(el => el !== b && isCatTab(el));
    const ref = others.find(el => { const r = el.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; }) || null;
    if (b.nextElementSibling !== ref) nav.insertBefore(b, ref);
    const r = b.getBoundingClientRect();
    b.style.transform = 'translateY(' + (e.clientY - (r.top + r.height / 2)) + 'px) scale(1.08)';
  });
  b.addEventListener('pointerup', end);
  b.addEventListener('pointercancel', end);
  b.addEventListener('contextmenu', e => e.preventDefault());
}
$('tabs').addEventListener('touchmove', e => { if (tabDragging) e.preventDefault(); }, { passive: false });   // 拖曳時不讓頁面跟著捲動

/* ---------- 版面：直排類別（左側）／橫排類別（標題下方 5 欄，預設兩排，可展開） ---------- */
const LAYOUT_ICON = {
  v: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  h: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3.5" width="16" height="4.5" rx="1.8"/><rect x="4" y="9.800" width="16" height="4.5" rx="1.8"/><rect x="4" y="16" width="16" height="4.5" rx="1.8"/></svg>',
};
let layout = store.get('layout', 'v') === 'h' ? 'h' : 'v';   // 記住最後使用的版面
let tabsOpen = false;                                        // 橫排：是否展開第三排以後
function applyLayout() {
  document.querySelector('.browse').classList.toggle('h', layout === 'h');
  $('btnLayout').innerHTML = LAYOUT_ICON[layout];
  $('btnLayout').setAttribute('aria-label', t(layout === 'v' ? 'tab.layoutToH' : 'tab.layoutToV'));
}
$('btnLayout').onclick = () => { layout = layout === 'v' ? 'h' : 'v'; store.set('layout', layout); closeSwipe(); applyLayout(); render(); };
$('tabMore').onclick = () => { tabsOpen = !tabsOpen; render(); };
/* 依實際頁面寬度算出按鈕寬度，讓橫排剛好一排 6 個（格距 4px，最大 54px）；直排用同一個寬度，最愛的位置兩版一致 */
function calcTabW() {
  const w = document.querySelector('.browse').clientWidth;
  const tw = Math.max(36, Math.min(54, Math.floor((w - 5 * 4) / 6 * 10) / 10));
  document.documentElement.style.setProperty('--tw', tw + 'px');
}
calcTabW();
addEventListener('resize', calcTabW);
addEventListener('orientationchange', () => setTimeout(calcTabW, 200));

function render() {
  const noStations = !stations.length;                       // 沒有任何電台：顯示空白狀態與引導
  $('emptyState').hidden = !noStations;
  const hintEl = $('emptyStandalone'); if (hintEl) hintEl.hidden = !(noStations && isStandalone());   // 主畫面版與 Safari 資料不互通：空清單時提示匯入
  document.querySelector('.browse').hidden = noStations;
  $('btnAdd').hidden = noStations;
  calcTabW();
  const s = cur();
  $('nowName').textContent = s ? s.name : t('player.noStation');
  $('nowName').classList.toggle('none', !s);                 // 沒有當前電台：窄螢幕用較小字級，才放得下
  $('nowGroup').textContent = s ? groupName(stGroup(s)) : '';
  const playing = wantPlay && !sysPaused;
  document.body.classList.toggle('playing', playing && !audio.paused);
  $('btnPlay').innerHTML = playing ? ICON.stop : ICON.play;
  $('btnPlay').setAttribute('aria-label', t(playing ? 'player.stop' : 'player.play'));
  const nothing = !s && !ordered().length;                   // 沒有當前電台、也沒有可播放的電台
  $('btnPlay').disabled = $('btnPrev').disabled = $('btnNext').disabled = nothing;

  // 左側垂直分頁（由上到下）：最愛、最近、各分類；右側顯示所選分頁的電台
  const tabs = [{ key: 'fav', label: t('tab.fav') }, { key: 'recent', label: t('tab.recent') }]
    .concat(groupOrder().filter(g => groupShown(g) && stations.some(st => stGroup(st) === g && isShown(st)))
      .map(g => ({ key: g, label: groupLabel(g) })));
  if (!tabs.some(tb => tb.key === activeTab)) activeTab = 'fav';
  const nav = $('tabs'), keepTop = nav.scrollTop; nav.innerHTML = '';
  const H_COLLAPSED = 6, more = $('tabMore');
  const collapse = layout === 'h' && tabs.length > H_COLLAPSED && !tabsOpen;
  more.hidden = !(layout === 'h' && tabs.length > H_COLLAPSED);
  more.setAttribute('aria-expanded', tabsOpen);
  more.setAttribute('aria-label', t(tabsOpen ? 'tab.collapse' : 'tab.more'));
  more.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.500 3.500L5 7l3.500-3.500"/></svg>';
  (collapse ? tabs.slice(0, H_COLLAPSED) : tabs).forEach(tb => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', tb.key === activeTab);
    b.className = 'tab' + (tb.key === activeTab ? ' on' : '');
    const ic = tabIcon(tb.key); if (ic) b.innerHTML = ic; else b.textContent = tb.label;   // 名稱不進 innerHTML
    b.setAttribute('aria-label', tb.label); b.title = tb.label;
    b.dataset.key = tb.key;
    b.onclick = () => { if (Date.now() - tabDragAt < 400 || tb.key === activeTab) return; closeSwipe(); activeTab = tb.key; render(); };
    if (layout === 'v' && tb.key !== 'fav' && tb.key !== 'recent') attachTabDrag(b);   // 只有直排可長按拖曳調整順序
    nav.appendChild(b);
  });
  nav.classList.toggle('many', layout === 'v' && tabs.length > 10);   // 分類很多時直排分頁可上下捲動，否則下面的分類按不到
  nav.classList.toggle('hopen', layout === 'h' && tabsOpen && tabs.length > H_COLLAPSED);   // 橫排展開時限制高度、可捲動，避免把電台清單推到很下面
  nav.scrollTop = keepTop;

  const special = activeTab === 'fav' || activeTab === 'recent';
  let rows;
  if (activeTab === 'fav') rows = favs.map(byId).filter(st => st && isShown(st));
  else if (activeTab === 'recent') rows = recent.map(byId).filter(st => st && isShown(st)).slice(0, 6);
  else rows = inGroup(activeTab).filter(isShown);

  const tl = $('tabList'); tl.innerHTML = '';
  tl.classList.toggle('show-tag', special);                    // 最愛／最近 會顯示電台所屬分類
  rows.forEach(st => tl.appendChild(stationRow(st, !special))); // 只有分類頁可以左滑隱藏／移除
  tl.hidden = !rows.length;
  const empty = $('paneEmpty');
  empty.hidden = !!rows.length;
  empty.textContent = activeTab === 'fav' ? t(stations.some(isShown) ? 'empty.fav.none' : 'empty.fav.allHidden') : t('empty.recent');
  $('tabHint').hidden = special;
}

/* ---------- 深色／淺色主題（預設跟隨系統，按鈕可手動切換並記住） ---------- */
const THEME_ICON = {
  moon: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
};
applyLayout();
let theme = store.get('theme', null);                 // null = 跟隨系統
const sysDark = matchMedia('(prefers-color-scheme: dark)');
const effTheme = () => theme || (sysDark.matches ? 'dark' : 'light');
function applyTheme() {
  const th = effTheme();
  document.documentElement.dataset.theme = th;
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f6f1e9';
  $('btnTheme').innerHTML = th === 'dark' ? THEME_ICON.sun : THEME_ICON.moon;
  $('btnTheme').setAttribute('aria-label', t(th === 'dark' ? 'theme.toLight' : 'theme.toDark'));
}
/* 定時停止：按鈕下方的小浮層。點時間直接設定並收起；點「自訂」才展開輸入；點外面收起 */
audio.addEventListener('timeupdate', () => { if (sleepEnd && Date.now() >= sleepEnd) sleepFire(); });
document.addEventListener('visibilitychange', () => { if (sleepEnd && Date.now() >= sleepEnd) sleepFire(); });
const sleepPop = $('sleepPop');
function toggleSleepPop(show) {
  sleepPop.hidden = !show;
  if (show) { renderSleep(); $('sleepCustomRow').hidden = true; $('sleepCustomBtn').hidden = false; $('sleepCustom').value = ''; $('sleepCustom').classList.remove('bad'); }
  $('btnSleep').setAttribute('aria-expanded', show);
}
$('btnSleep').onclick = () => toggleSleepPop(sleepPop.hidden);
document.addEventListener('pointerdown', e => {
  if (!sleepPop.hidden && !sleepPop.contains(e.target) && !$('btnSleep').contains(e.target)) toggleSleepPop(false);
}, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sleepPop.hidden) toggleSleepPop(false); });
sleepPop.querySelectorAll('[data-min]').forEach(b => b.onclick = () => { setSleep(+b.dataset.min); toggleSleepPop(false); });
$('sleepCustomBtn').onclick = () => { $('sleepCustomBtn').hidden = true; $('sleepCustomRow').hidden = false; $('sleepCustom').focus(); };
$('sleepCustom').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 3); e.target.classList.remove('bad'); });
function applySleepCustom() {
  const v = Number($('sleepCustom').value);
  if (!Number.isInteger(v) || v < 1 || v > SLEEP_MAX) { $('sleepCustom').classList.add('bad'); return; }   // 無效就把輸入框標紅
  setSleep(v); toggleSleepPop(false);
}
$('sleepCustomOk').onclick = applySleepCustom;
$('sleepCustom').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applySleepCustom(); } });
renderSleep();
$('btnTheme').onclick = () => { theme = effTheme() === 'dark' ? 'light' : 'dark'; store.set('theme', theme); applyTheme(); };
sysDark.addEventListener?.('change', () => { if (!theme) applyTheme(); });
/* 配色：a 暖紙奶茶（預設）、b 海鹽灰藍、c 薄荷森林、d 暮色薰衣草；每套都有淺色與深色 */
let palette = store.get('palette', 'a');
if (!['a', 'b', 'c', 'd'].includes(palette)) palette = 'a';
const linkApple = document.querySelector('link[rel=apple-touch-icon]'), linkIcon = document.querySelector('link[rel=icon]');
const DEFAULT_ICON_HREFS = [linkApple.getAttribute('href'), linkIcon.getAttribute('href')];   // index.html 預設（與 icon-a-* 內容相同）
function applyPalette() {
  if (palette === 'a') delete document.documentElement.dataset.palette; else document.documentElement.dataset.palette = palette;
  document.querySelectorAll('#palettes button').forEach(b => { const on = b.dataset.p === palette; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  // 主畫面圖示與分頁圖示跟著配色（iPhone 加入主畫面時會讀取目前的 apple-touch-icon）
  // 預設配色 a 直接用 HTML 原本的連結（內容與 icon-a-* 相同），不多抓一份重複圖；從其他配色切回時才還原
  const hrefs = palette === 'a' ? DEFAULT_ICON_HREFS : [iconFor(180), iconFor(192)];
  if (linkApple.getAttribute('href') !== hrefs[0]) linkApple.href = hrefs[0];
  if (linkIcon.getAttribute('href') !== hrefs[1]) linkIcon.href = hrefs[1];
  try { updateMediaSession(); } catch {}
}
document.querySelectorAll('#palettes button').forEach(b => b.onclick = () => { palette = b.dataset.p; store.set('palette', palette); applyPalette(); });
applyTheme();
applyPalette();
/* 設定：即時診斷／事件記錄 分頁按鈕，平常收合；再點一次或關閉設定就收起 */
function closeSegs() {
  document.querySelectorAll('#segs button').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-selected', 'false'); });
  $('paneDiag').hidden = $('paneLog').hidden = true;
}
document.querySelectorAll('#segs button').forEach(b => b.onclick = () => {
  const wasOn = b.classList.contains('on'); closeSegs();
  if (wasOn) return;
  b.classList.add('on'); b.setAttribute('aria-selected', 'true');
  (b.dataset.pane === 'diag' ? $('paneDiag') : $('paneLog')).hidden = false;
  refreshLog(); updateDiag();
});
$('dlgSettings').addEventListener('close', closeSegs);

/* 進階選項（播放引擎、卡住偵測）預設隱藏；需要時在網址後加 ?advanced=1 開啟，?advanced=0 再關閉。隱藏時沿用已存的設定（預設 Safari 原生、卡住偵測開啟） */
{
  const q = new URLSearchParams(location.search).get('advanced');
  if (q === '1') store.set('advanced', true); else if (q === '0') store.set('advanced', false);
  $('advancedOpts').hidden = !store.get('advanced', false);
  $('segs').hidden = !store.get('advanced', false);   // 即時診斷／事件記錄也只在進階模式顯示
}

/* 加入主畫面：iOS 沒有一鍵加入的功能，只能教使用者；Android／電腦的 Chrome 可以直接叫出系統安裝視窗 */
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInApp = () => /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter|TikTok|KAKAOTALK/i.test(navigator.userAgent);   // App 內建瀏覽器
const isIOSOtherBrowser = () => /CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
let installEvt = null;
const isDesktop = () => !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const refreshInstall = () => {
  const installed = isStandalone();
  $('btnInstall').hidden = installed;                         // 已經是從主畫面開啟就不顯示
  $('setGrid').style.setProperty('--c', [...$('setGrid').children].filter(x => !x.hidden).length === 3 ? 3 : 2);   // 3 個一排，4 個 2×2
  $('uninstallHint').hidden = !(installed && isDesktop());    // 電腦版已安裝：提示可以到應用程式解除安裝
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; refreshInstall(); });
window.addEventListener('appinstalled', () => { installEvt = null; log('已加入主畫面'); refreshInstall(); });
$('btnInstall').onclick = async () => {
  $('dlgSettings').close();
  if (installEvt) {
    const evt = installEvt; installEvt = null;
    evt.prompt(); try { await evt.userChoice; } catch {}
    return;
  }
  const ios = isIOS(), inApp = isInApp();
  $('instIOS').hidden = !ios; $('instOther').hidden = ios;
  const note = ios && (inApp || isIOSOtherBrowser());
  $('instNote').hidden = !note;
  $('instNoteText').textContent = t(inApp ? 'install.note.inApp' : 'install.note.safari');
  $('btnCopyUrl').hidden = !inApp;
  copyUrlReset();
  $('dlgInstall').showModal();
  focusDlg($('dlgInstall')); $('instBody').scrollTop = 0;   // 一開始就從最上面顯示，不要跳到最下面的按鈕
};
let copyUrlTimer = null;
function showCopyUrl(failedUrl) {   // 複製失敗時把網址列出來讓使用者自己選取（內建瀏覽器常沒有網址列）
  $('instUrl').textContent = failedUrl; $('instUrl').hidden = !failedUrl;
  $('instNote').classList.toggle('fail', !!failedUrl);
}
function copyUrlReset() { clearTimeout(copyUrlTimer); $('btnCopyUrl').textContent = t('install.copyUrl'); showCopyUrl(''); }
$('btnCopyUrl').onclick = async () => {
  const url = location.href.split('#')[0];
  let ok = true;
  try { await navigator.clipboard.writeText(url); } catch { ok = false; }
  clearTimeout(copyUrlTimer);
  $('btnCopyUrl').textContent = t(ok ? 'install.copied' : 'install.copyFailed');
  showCopyUrl(ok ? '' : url);
  copyUrlTimer = setTimeout(() => { $('btnCopyUrl').textContent = t('install.copyUrl'); }, ok ? 1500 : 3000);
};
$('btnInstallClose').onclick = () => $('dlgInstall').close();
/* 對話框焦點：開啟時移到標題（不跳到底部按鈕、也不叫出鍵盤），關閉時還給原本的按鈕 */
function focusDlg(d) { const h = d.querySelector('h1,h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
(() => {
  const orig = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { this._opener = document.activeElement; orig.call(this); };
  document.addEventListener('close', e => { const o = e.target._opener; if (o && o.isConnected && o.focus) { try { o.focus({ preventScroll: true }); } catch {} } }, true);
})();
/* 聯絡與留言：送到 /api/feedback（存入 D1），附帶版本、版面、目前電台等資訊方便重現問題 */
const ctErr = m => { $('ctErr').textContent = m; $('ctErr').hidden = !m; };
/* Cloudflare Turnstile（互動時才顯示的驗證）：開啟留言視窗時才載入腳本，token 一次有效，送出後重設 */
const TS_KEY = '0x4AAAAAAGURAr3rjOOeDlB6';
let tsId = null, tsToken = '', tsLoading = null;
const tsLoad = () => tsLoading || (tsLoading = new Promise(res => {
  const sc = document.createElement('script');
  sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  sc.async = true; sc.onload = () => res(true); sc.onerror = () => { tsLoading = null; res(false); };
  document.head.appendChild(sc);
}));
async function tsInit() {
  tsToken = '';
  if (!(await tsLoad()) || !window.turnstile) return;
  if (tsId !== null) { try { turnstile.reset(tsId); } catch {} return; }
  tsId = turnstile.render('#ctTs', {
    sitekey: TS_KEY, appearance: 'interaction-only', language: I18N.lang ? ({ en: 'en', cs: 'cs' }[I18N.lang()] || 'zh-tw') : 'zh-tw',
    callback: tk => { tsToken = tk; ctErr(''); },
    'expired-callback': () => { tsToken = ''; }, 'error-callback': () => { tsToken = ''; },
  });
}
$('btnContact').onclick = () => {
  $('dlgSettings').close(); $('formContact').reset(); ctErr('');
  $('ctForm').hidden = false; $('ctDone').hidden = true; $('ctDoneNum').hidden = false; $('ctDonePlain').hidden = true; $('btnCtSend').disabled = false; $('btnCtSend').textContent = t('feedback.send');
  $('dlgContact').showModal();
  tsInit();
};
$('btnCtCancel').onclick = $('btnCtDone').onclick = () => $('dlgContact').close();
['ctName', 'ctEmail', 'ctMsg'].forEach(id => $(id).addEventListener('input', () => ctErr('')));
$('formContact').onsubmit = async e => {
  e.preventDefault();
  const name = $('ctName').value.trim(), email = $('ctEmail').value.trim(), message = $('ctMsg').value.trim();
  if (!name) { ctErr(t('feedback.err.name')); $('ctName').focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { ctErr(t('feedback.err.email')); $('ctEmail').focus(); return; }
  if (message.length < 5) { ctErr(t('feedback.err.short')); $('ctMsg').focus(); return; }
  if (!tsToken) { ctErr(t('feedback.err.verifying')); if (tsId === null) tsInit(); return; }
  const btn = $('btnCtSend'); btn.disabled = true; btn.textContent = t('feedback.sending');
  const appVersion = APP_VERSION;   // 實際執行中的程式版本（留言時一併記錄，方便追蹤問題）
  const s = cur();
  const ctx = {
    appVersion, pageUrl: location.href.split('#')[0], layout, palette: store.get('palette', 'a'), theme: effTheme(),
    station: s ? s.id + ' ' + s.name : '', tab: activeTab, standalone: isStandalone(), language: navigator.language, viewport: innerWidth + 'x' + innerHeight,
  };
  try {
    const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, message, website: $('ctWeb').value, ts: tsToken, ctx }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { $('ctNo').textContent = j.id ? '#' + j.id : ''; $('ctDoneNum').hidden = !j.id; $('ctDonePlain').hidden = !!j.id; $('ctForm').hidden = true; $('ctDone').hidden = false; log('已送出留言 ' + (j.id || '')); return; }
    ctErr(r.status === 429 ? t(j.scope === 'ip' ? 'feedback.err.rateIp' : 'feedback.err.rateGlobal') : r.status === 422 ? t('feedback.err.format') : j.error === 'captcha' ? t('feedback.err.captcha') : r.status === 503 ? t('feedback.err.captchaDown') : t('feedback.err.failed'));
  } catch { ctErr(t('feedback.err.network')); }
  tsInit();   // token 只能用一次，失敗後重新取得
  btn.disabled = false; btn.textContent = t('feedback.send');
};
$('aboutVer').textContent = t('about.version', { ver: APP_VERSION });
$('btnAbout').onclick = () => { $('dlgSettings').close(); $('dlgAbout').showModal(); focusDlg($('dlgAbout')); $('aboutBody').scrollTop = 0; };
// 「?」：首頁開啟說明視窗；分類頁沒有該視窗，改回首頁
$('btnIntro').onclick = () => {
  const d = $('dlgIntro');
  if (!d) { location.href = '/'; return; }
  $('dlgSettings').close(); d.showModal(); focusDlg(d); $('introBody').scrollTop = 0;
};
refreshInstall();

$('btnPlay').onclick = () => wantPlay && !sysPaused ? userPause() : userPlay();
$('btnPrev').onclick = () => step(-1);
$('btnNext').onclick = () => step(1);
$('btnSettings').onclick = () => { $('selEngine').value = engine; $('chkWatchdog').checked = watchdogOn; closeSegs(); $('dlgSettings').showModal(); updateDiag(); };
$('selEngine').onchange = e => { engine = e.target.value; store.set('engine', engine); log('引擎切換 ' + engine); if (wantPlay) connectAndPlay('切換引擎'); };
$('chkWatchdog').onchange = e => { watchdogOn = e.target.checked; store.set('watchdog', watchdogOn); };
$('btnCopyLog').onclick = () => navigator.clipboard?.writeText(logLines.join('\n'));
$('btnClearLog').onclick = () => {   // 清除事件記錄（記憶體與已存的 lr.diagLog），並留下一行說明
  logLines.length = 0; logDirty = false; clearTimeout(logSaveTimer); logSaveTimer = null; logSavedAt = 0;
  try { store.set('diagLog', []); } catch {}
  log('記錄已清除'); refreshLog();
};
/* ---------- 管理電台（依分類收合；隱藏／顯示、移除，並可復原） ---------- */
const manageOpen = new Set();   // 展開的分類 id；每次打開視窗重設
const TRASH = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5"/></svg>';
function renderManage() {
  const box = $('manageList'), top = box.scrollTop; box.innerHTML = '';
  const ord = getOrder();
  GROUPS.forEach((g, i) => {
    const list = inGroup(g, ord);
    if (!list.length) return;
    const h = document.createElement('h3'), head = document.createElement('button'); head.type = 'button';
    head.innerHTML = '<span class="mgname"></span><span class="mgcount"></span>';
    head.querySelector('.mgname').textContent = groupName(g);
    head.querySelector('.mgcount').textContent = t('import.count.stations', { n: list.length });
    head.dataset.g = g;
    h.appendChild(head); box.appendChild(h);
    const card = document.createElement('div'); card.className = 'mcard'; card.id = 'manageCard' + i; box.appendChild(card);
    card.hidden = !manageOpen.has(g);
    head.setAttribute('aria-controls', card.id); head.setAttribute('aria-expanded', !card.hidden);
    head.onclick = () => {
      card.hidden = !card.hidden; head.setAttribute('aria-expanded', !card.hidden);
      card.hidden ? manageOpen.delete(g) : manageOpen.add(g);
    };
    list.forEach(st => {
      const row = document.createElement('div'); row.className = 'mrow'; row.dataset.id = st.id;
      row.innerHTML = '<button type="button" class="mname medit"></button><span class="mact"></span>';
      const nm = row.querySelector('.medit'), edit = t('manage.editAria', { name: st.name });   // 點名稱開編輯視窗
      nm.textContent = st.name; nm.setAttribute('aria-label', edit); nm.title = edit; nm.onclick = () => openStationForm(st);
      const act = row.querySelector('.mact');
      const del = document.createElement('button'), label = t('manage.removeAria', { name: st.name });
      del.type = 'button'; del.className = 'textbtn mdel'; del.innerHTML = TRASH;
      del.setAttribute('aria-label', label); del.title = label; del.onclick = () => removeStation(st); act.appendChild(del);
      const sw = document.createElement('input'); sw.type = 'checkbox'; sw.className = 'switch';
      sw.checked = !hidden.has(st.id); sw.setAttribute('aria-label', t('manage.showAria', { name: st.name }));
      sw.onchange = () => { sw.checked ? hidden.delete(st.id) : hidden.add(st.id); store.set('hidden', [...hidden]); render(); };
      act.appendChild(sw);
      card.appendChild(row);
    });
  });
  if (!stations.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = t('manage.empty'); box.appendChild(p); }
  box.scrollTop = top;
}
// 移除後的焦點：同類下一台的「移除」→上一台→下一個分類標題→「完成」
function focusAfterRemove(g, pos) {
  const heads = [...$('manageList').querySelectorAll('h3 button')], own = heads.find(h => h.dataset.g === g);
  const btns = own ? $(own.getAttribute('aria-controls')).querySelectorAll('.mdel') : [];
  const next = btns[Math.min(pos, btns.length - 1)] || heads.find(h => GROUPS.indexOf(h.dataset.g) > GROUPS.indexOf(g)) || $('btnManageDone');
  next.focus({ preventScroll: true });
}
function removeStation(st) {
  if (st.id === currentId) { userPause(); currentId = null; updateMediaSession(); }
  const idx = stations.findIndex(x => x.id === st.id);
  if (idx < 0) return;
  const g = stGroup(st), pos = inGroup(g).findIndex(x => x.id === st.id);
  stations.splice(idx, 1); store.set('stations', stations);
  render(); if ($('dlgManage').open) { renderManage(); focusAfterRemove(g, pos); }
  showUndo(t('station.removed', { name: st.name }), () => { stations.splice(Math.min(idx, stations.length), 0, st); store.set('stations', stations); render(); });
  if ($('manageList').contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' });   // 復原列出現後清單變矮
}
$('btnUndo').onclick = doUndo;
$('btnToastUndo').onclick = doUndo;
$('btnToastClose').onclick = hideUndo;
$('btnReset').onclick = () => { const h = $('resetMenu').hidden; $('resetMenu').hidden = !h; $('btnReset').setAttribute('aria-expanded', h); };
$('dlgSettings').addEventListener('close', () => { $('resetMenu').hidden = true; $('btnReset').setAttribute('aria-expanded', 'false'); });
$('btnResetTabs').onclick = () => {
  store.set('tabOrder', []); render();
  const b = $('btnResetTabs').querySelector('span'); b.textContent = t('settings.reset.tabsDone');
  setTimeout(() => { b.textContent = t('settings.reset.tabs'); }, 1500);
};
$('btnResetOrder').onclick = () => {
  store.set('order', null); render();
  const b = $('btnResetOrder').querySelector('span'); b.textContent = t('settings.reset.orderDone');
  setTimeout(() => { b.textContent = t('settings.reset.order'); }, 1500);
};
/* 清空電台與分類：清掉電台、分類、順序、隱藏、最愛、最近播放；配色、版面、定時不動。先備份到 lr.importBackup，可復原（最近播放不還原） */
$('btnResetAll').onclick = async () => {
  const n = stations.length, m = customGroups.length;
  if (!await askConfirm(t('settings.reset.all.confirmTitle'), t('settings.reset.all.confirmBody1', { n, m }) + '\n' + t('settings.reset.all.confirmBody2'), t('settings.reset.all.confirmBtn'))) return;
  const writes = { stations: [], customGroups: [], hidden: [], hiddenGroups: [], order: null, tabOrder: [], favs: [] };
  if (!commitWrites(writes)) { $('dlgSettings').close(); showUndo(t('settings.reset.all.failTitle') + '\n' + t('settings.reset.all.failBody'), null); return; }
  try { recent = []; store.set('recent', recent); } catch {}
  $('dlgSettings').close();
  reloadState(); refreshBackupRow();
  showUndo(t('settings.reset.all.doneTitle') + '\n' + t('settings.reset.all.doneBody', { n, m }), undoImport);
};
function renderGroupPick() {
  const box = $('groupPickList'); box.innerHTML = '';
  if (!customGroups.length && !stations.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = t('group.pick.empty'); box.appendChild(p); }
  groupOrder().forEach(g => {
    const custom = !!cgOf(g);
    if (!custom && !stations.some(st => stGroup(st) === g)) return;   // 分類即使還是空的也列出，才能編輯；「未分類」只在有電台時才列出
    const lab = document.createElement('label'); lab.className = 'mrow';   // 與電台清單管理同樣版面：名稱在左，按鈕在右
    lab.innerHTML = '<span class="mname cgname"></span><span class="mact"><input type="checkbox" class="switch"></span>';
    const nm = lab.querySelector('.mname'); nm.insertAdjacentHTML('beforeend', tabIcon(g)); const nt = document.createElement('span'); nt.className = 'cgtext'; nt.textContent = groupName(g); nm.append(nt);   // 名稱前顯示分頁圖示
    const act = lab.querySelector('.mact');
    if (custom) {
      const eb = document.createElement('button'); eb.type = 'button'; eb.className = 'textbtn'; eb.textContent = t('common.edit');
      eb.onclick = ev => { ev.preventDefault(); openCG(cgOf(g)); };
      act.prepend(eb);
    }
    const cb = lab.querySelector('input'); cb.checked = groupShown(g); cb.setAttribute('aria-label', t('manage.showAria', { name: groupName(g) }));
    cb.onchange = () => { cb.checked ? hiddenGroups.delete(g) : hiddenGroups.add(g); store.set('hiddenGroups', [...hiddenGroups]); render(); };
    box.appendChild(lab);
  });
}
const iconName = k => t('icon.' + k);   // 圖示按鈕的唸讀名稱
/* 新增／編輯分類：名稱（最多 10 字）＋ 圖示 */
let cgEditing = null, cgIcon = 'note';
function renderCgIcons() {
  const box = $('cgIcons'); box.innerHTML = '';
  Object.keys(CG_ICONS).forEach(k => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cgic' + (k === cgIcon ? ' on' : '');
    b.innerHTML = tabSvg(CG_ICONS[k]); b.setAttribute('aria-label', iconName(k));
    b.onclick = () => { cgIcon = k; renderCgIcons(); };
    box.appendChild(b);
  });
}
function openCG(c) {
  cgEditing = c || null;
  $('cgTitle').textContent = t(c ? 'group.cg.editTitle' : 'group.cg.addTitle');
  $('cgName').value = c ? c.name : ''; cgIcon = c ? c.icon : 'note';
  $('btnCgDelete').hidden = !c; renderCgIcons();
  $('dlgGroupPick').close(); $('dlgCG').showModal();
}
$('btnCgAdd').onclick = () => openCG(null);
/* 輸入框字數上限以「字元」（Array.from）計，不用 maxlength（它以 UTF-16 單位計，emoji 會被算成 2）。組字期間不截斷、不打斷輸入法；在 compositionend、非組字的 input（含貼上）、change 與送出時套用 */
function limitChars(el, max) {
  let composing = false;
  const cut = () => { const a = Array.from(el.value); if (a.length > max) el.value = a.slice(0, max).join(''); };
  el.addEventListener('compositionstart', () => { composing = true; });
  el.addEventListener('compositionend', () => { composing = false; cut(); });
  el.addEventListener('input', e => { if (!composing && !e.isComposing) cut(); });
  el.addEventListener('change', cut);
}
limitChars($('cgName'), GROUP_NAME_MAX); limitChars($('addName'), 80); limitChars($('addDesc'), DESC_MAX);
$('btnCgCancel').onclick = () => $('dlgCG').close();
$('dlgCG').addEventListener('close', () => { renderGroupPick(); $('dlgGroupPick').showModal(); });   // 結束後回到分類清單
$('formCG').onsubmit = () => {
  const name = Array.from($('cgName').value.trim()).slice(0, GROUP_NAME_MAX).join(''); if (!name) return;
  if (cgEditing) { cgEditing.name = name; cgEditing.icon = cgIcon; }
  else {
    customGroups.push({ id: newGroupId(), name, icon: cgIcon });
  }
  store.set('customGroups', customGroups); syncGroups(); render();
};
$('btnCgDelete').onclick = async () => {
  const id = cgEditing && cgEditing.id; if (!id) return;
  if (!await askConfirm(t('group.deleteTitle', { name: cgEditing.name }), t('group.deleteBody'), t('common.delete'))) return;
  if (!cgEditing || cgEditing.id !== id) return;
  const opened = hiddenGroups.has(UNCAT) && stations.some(st => st.group === id) ? [UNCAT] : [];
  stations.forEach(st => { if (st.group === id) st.group = UNCAT; });
  store.set('stations', stations);
  const o = getOrder(); delete o[id]; setOrder(o);
  store.set('tabOrder', strList('tabOrder').filter(g => g !== id));
  hiddenGroups.delete(id); store.set('hiddenGroups', [...hiddenGroups]);
  customGroups = customGroups.filter(c => c.id !== id); store.set('customGroups', customGroups); syncGroups();
  if (activeTab === id) activeTab = 'fav';
  setGroupsHidden(opened, false); $('dlgCG').close();
  if (opened.length) $('dlgCG').addEventListener('close', () => showUndo(shownNote(opened), () => setGroupsHidden(opened, true)), { once: true });   // 等分類清單重開，提示才不會被擋在視窗後面
};
$('btnGroupPick').onclick = () => { $('dlgSettings').close(); renderGroupPick(); $('dlgGroupPick').showModal(); };
$('btnGroupPickDone').onclick = () => $('dlgGroupPick').close();
$('btnManage').onclick = () => {
  $('dlgSettings').close(); hideUndo();
  const used = new Set(stations.map(stGroup));
  manageOpen.clear(); if (used.size === 1) manageOpen.add([...used][0]);   // 只有一個分類有電台就直接展開
  renderManage(); $('dlgManage').showModal(); $('manageList').scrollTop = 0;
};
$('btnManageDone').onclick = () => $('dlgManage').close();

/* 新增／編輯電台共用視窗；editing 為 null＝新增 */
let editing = null;        // { st, loaded }：loaded 是開啟時的欄位值，沒改的欄位保留原資料
const formValues = () => ({ name: $('addName').value, url: $('addUrl').value, desc: $('addDesc').value, group: $('addGroup').value });
function openStationForm(st) {
  $('formAdd').reset(); addErr('');
  const title = $('dlgAddTitle'); title.dataset.i18n = st ? 'edit.title' : 'add.title';   // 重套語言時標題仍跟著模式
  title.textContent = st ? t('edit.title') : t('add.title');
  $('formAdd').noValidate = !!st;       // 舊資料的網址可能過不了原生檢查，編輯時一律由程式檢查
  const sel = $('addGroup'); sel.innerHTML = '';
  GROUPS.forEach(g => { const o = document.createElement('option'); o.value = g; o.textContent = groupName(g); sel.appendChild(o); });
  sel.value = GROUPS.includes(activeTab) ? activeTab : UNCAT;       // 在分類分頁按新增，就預設放進該分類
  if (st) { $('addName').value = st.name; $('addUrl').value = st.url; $('addDesc').value = typeof st.desc === 'string' ? st.desc : ''; sel.value = stGroup(st); }
  editing = st ? { st, loaded: formValues() } : null;
  $('dlgAdd').showModal();
}
$('btnAdd').onclick = () => openStationForm(null);
$('btnAddCancel').onclick = () => $('dlgAdd').close();
/* 網址前處理（新增電台、匯入、匯出共用）：去頭尾空白，網址中間的一般空白改成 %20；換行、tab 等控制字元不處理，交給 validateStreamUrl 拒絕 */
const normalizeStreamUrl = raw => typeof raw === 'string' ? raw.trim().replace(/ /g, '%20') : raw;
/* 串流網址規則（新增電台與匯入清單共用）：通過回傳 null，否則回傳 { label: 簡短原因, msg: 給使用者的說明 } */
function validateStreamUrl(raw) {
  const err = (c, vars) => ({ label: t(`url.err.${c}.label`, vars), msg: t(`url.err.${c}.msg`, vars) });
  if (typeof raw !== 'string' || raw.length > 2048) return err('tooLong');
  let u;
  if (/[\x00-\x20\x7f]/.test(raw)) u = null;      // 含空白或控制字元（URL 解析會悄悄吃掉換行與 tab，所以先擋）
  else { try { u = new URL(raw); } catch { u = null; } }
  if (!u) return err('format');
  if (u.protocol === 'http:') return err('http');
  if (u.protocol !== 'https:') return err('notHttps');
  if (/\.(pls|m3u|asx|xspf)$/i.test(u.pathname)) return err('playlist', { ext: u.pathname.split('.').pop() });
  return null;
}
/* 新增／編輯電台前檢查網址，有問題就在視窗內提示（不關閉視窗） */
function checkStreamUrl(raw, self) {
  const bad = validateStreamUrl(raw);
  if (bad) return bad.msg;
  const nraw = normalizeStreamUrl(raw), dup = stations.find(st => st !== self && normalizeStreamUrl(st.url) === nraw);   // 兩邊都先正規化再比（舊資料的網址可能含空白）
  if (dup) return t('add.err.dup', { name: dup.name });
  return '';
}
const addErr = msg => { $('addErr').textContent = msg; $('addErr').hidden = !msg; };
$('addUrl').addEventListener('input', () => addErr(''));
/* 正在選取的電台換了網址：舊連線（含軟暫停保留的 src）一律丟掉；播放中就用新網址重連 */
function refreshStream() {
  if (wantPlay) { retryDelay = RETRY_MIN; markActive(); connectAndPlay('改網址'); return; }
  clearSoft(); destroyHls(); audio.removeAttribute('src'); audio.load();
  lastConnect = { id: null, at: 0 };
}
function applyStation(st, v) {
  const urlChanged = v.url !== st.url;
  Object.assign(st, v); if (st.desc === undefined) delete st.desc;
  store.set('stations', stations);
  if (st.id === currentId) { updateMediaSession(); if (urlChanged) refreshStream(); }
  render();
}
function saveEdit(e) {
  e.preventDefault();
  const { st, loaded } = editing, now = formValues();
  const prev = { name: st.name, url: st.url, desc: st.desc, group: st.group }, next = { ...prev };
  if (now.name !== loaded.name) next.name = Array.from(now.name.trim()).slice(0, 80).join('');
  if (!now.name.trim()) { addErr(t('add.err.noName')); return; }
  if (now.url !== loaded.url) {
    next.url = normalizeStreamUrl(now.url);
    const problem = checkStreamUrl(next.url, st);
    if (problem) { addErr(problem); return; }
  }
  if (now.desc !== loaded.desc) next.desc = cleanDesc(now.desc) || undefined;
  if (now.group !== loaded.group && GROUPS.includes(now.group)) next.group = now.group;
  $('dlgAdd').close();                    // 先關閉，電台管理才能接收焦點
  if (Object.keys(prev).every(k => prev[k] === next[k])) return;
  const opened = next.group !== prev.group && hiddenGroups.has(next.group) ? [next.group] : [];
  applyStation(st, next); setGroupsHidden(opened, false);
  manageOpen.add(stGroup(st)); renderManage();
  const note = opened.length ? '\n' + shownNote(opened) : '';
  showUndo(t('station.updated', { name: st.name }) + note, () => { setGroupsHidden(opened, true); applyStation(st, prev); });
  const btn = [...$('manageList').querySelectorAll('.mrow')].find(r => r.dataset.id === st.id)?.querySelector('.medit');
  if (btn) { btn.focus({ preventScroll: true }); btn.scrollIntoView({ block: 'nearest' }); }
}
$('formAdd').onsubmit = e => {
  if (editing) { saveEdit(e); return; }
  const name = Array.from($('addName').value.trim()).slice(0, 80).join(''), url = normalizeStreamUrl($('addUrl').value);
  const problem = name ? checkStreamUrl(url) : t('add.err.noName');
  if (problem) { e.preventDefault(); addErr(problem); return; }
  if (name && url) {
    const g = GROUPS.includes($('addGroup').value) ? $('addGroup').value : UNCAT;
    const desc = cleanDesc($('addDesc').value), st = { id: 'u' + Date.now(), group: g, name, url }; if (desc) st.desc = desc;
    stations.push(st); store.set('stations', stations);
    activeTab = g; render();
    if (hiddenGroups.has(g)) {                          // 選的分類被關閉顯示時自動打開，並可復原
      hiddenGroups.delete(g); store.set('hiddenGroups', [...hiddenGroups]); render();
      showUndo(t('group.autoShown', { name: groupName(g) }), () => { hiddenGroups.add(g); store.set('hiddenGroups', [...hiddenGroups]); render(); });
    }
  }
};

/* ---------- 匯入／匯出電台清單（規格見 docs/IMPORT-EXPORT-DESIGN.md；全部在瀏覽器內完成，不上傳） ---------- */
const LIST_VERSION = 1, LIST_MAX_BYTES = 4 * 1024 * 1024;       // 4 MB 只是技術保護，不是產品上限
const LIST_KEYS = ['stations', 'customGroups', 'hidden', 'hiddenGroups', 'order', 'tabOrder', 'favs'];   // 匯入會寫入（並可復原）的 localStorage 鍵
const cleanText = s => s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();   // 控制字元與方向覆寫字元
const own = (o, k) => hasOwn(o, k) ? o[k] : undefined;
const asArr = v => Array.isArray(v) ? v : [];

/* 匯出（格式版本 1 不變；「customStations」是歷史名稱，現在代表使用者的全部電台，「groupOverrides」固定為空物件） */
let exportSkipped = 0;
function buildExport() {
  // 名稱截到 80 字、網址空白編碼；仍不合規則（例如舊資料的 http:// 或含換行）的電台無法匯回，不匯出並計數，確保「匯出的都能匯回」
  const customs = [];
  exportSkipped = 0;
  stations.forEach(s => {
    const name = Array.from(cleanText(String(s.name == null ? '' : s.name))).slice(0, 80).join(''), url = normalizeStreamUrl(String(s.url == null ? '' : s.url));
    if (!name || !okId(s.id) || validateStreamUrl(url)) { exportSkipped++; return; }
    const o = { id: s.id, group: stGroup(s), groupName: groupName(stGroup(s)), name, url }, d = typeof s.desc === 'string' ? cleanDesc(s.desc) : '';
    if (d) o.desc = d;
    customs.push(o);   // groupName 只是方便人讀，匯入時忽略
  });
  const customIds = new Set(customs.map(s => s.id));
  const ok = id => customIds.has(id);
  const order = Object.create(null), so = getOrder();
  Object.keys(so).forEach(g => { if (GROUPS.includes(g) && Array.isArray(so[g])) { const l = so[g].filter(ok); if (l.length) order[g] = l; } });
  return {
    app: 'LeaRadio', type: 'station-list', version: LIST_VERSION, exportedAt: new Date().toISOString(), appVersion: APP_VERSION,
    customGroups: customGroups.map(c => ({ id: c.id, name: c.name, icon: c.icon })),
    customStations: customs, groupOverrides: {},
    hidden: [...hidden].filter(ok), hiddenGroups: [...hiddenGroups].filter(g => GROUPS.includes(g)),
    order, tabOrder: strList('tabOrder').filter(g => GROUPS.includes(g)), favorites: favs.filter(ok),
  };
}


/* 解析並驗證：整體格式錯誤回傳 { error }；個別項目不合規則則略過並記錄原因 */
function parseListText(text) {
  if (typeof text === 'string') text = text.replace(/^\uFEFF/, '');   // 檔案或貼上的開頭可能有 BOM
  if (typeof text !== 'string' || !text.trim()) return { error: t('import.err.empty') };
  if (new Blob([text]).size > LIST_MAX_BYTES) return { error: t('import.err.tooBig') };
  let j;
  try { j = JSON.parse(text); } catch { return { error: t('import.err.notJson') }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { error: t('import.err.format') };
  if (own(j, 'app') !== 'LeaRadio' || own(j, 'type') !== 'station-list') return { error: t('import.err.notList') };
  const ver = own(j, 'version');
  if (!Number.isInteger(ver) || ver < 1) return { error: t('import.err.version') };
  if (ver > LIST_VERSION) return { error: t('import.err.newer') };

  const skipped = new Map();                                   // 原因 → [名稱…]
  const skip = (reason, name) => { if (!skipped.has(reason)) skipped.set(reason, []); if (name) skipped.get(reason).push(name); else skipped.get(reason).push(''); };
  const shortName = s => typeof s === 'string' ? Array.from(cleanText(s)).slice(0, 20).join('') : '';

  const groups = [], gIds = new Set();
  asArr(own(j, 'customGroups')).forEach(g => {
    if (!g || typeof g !== 'object') return skip(t('import.reason.groupData'));
    const id = own(g, 'id'), raw = own(g, 'name');
    if (!okId(id)) return skip(t('import.reason.groupId'), shortName(raw));
    if (gIds.has(id)) return skip(t('import.reason.groupIdDup'), shortName(raw));
    const name = Array.from(typeof raw === 'string' ? cleanText(raw) : '').slice(0, GROUP_NAME_MAX).join('');   // 名稱最多 10 字
    if (!name) return skip(t('import.reason.groupNoName'));
    const ic = own(g, 'icon');
    gIds.add(id);
    groups.push({ id, name, icon: typeof ic === 'string' && hasOwn(CG_ICONS, ic) ? ic : 'note' });
  });

  const sts = [], seenId = new Set(), seenUrl = new Set();
  asArr(own(j, 'customStations')).forEach(s => {
    if (!s || typeof s !== 'object') return skip(t('import.reason.stationData'));
    const id = own(s, 'id'), rawName = own(s, 'name'), rawUrl = own(s, 'url');
    const name = typeof rawName === 'string' ? cleanText(rawName) : '', url = typeof rawUrl === 'string' ? normalizeStreamUrl(rawUrl) : '';
    const label = Array.from(name).slice(0, 20).join('');
    if (!okId(id)) return skip(t('import.reason.stationId'), label);
    if (seenId.has(id)) return skip(t('import.reason.stationIdDup'), label);
    const nlen = Array.from(name).length;
    if (!nlen || nlen > 80) return skip(t('import.reason.stationName'), label);
    const bad = validateStreamUrl(url);
    if (bad) return skip(bad.label, label);
    if (seenUrl.has(url)) return skip(t('import.reason.urlDupFile'), label);
    seenId.add(id); seenUrl.add(url);
    const g = own(s, 'group');
    const rd = own(s, 'desc'), desc = typeof rd === 'string' ? cleanDesc(rd) : '';   // 超過 40 字截斷，不略過
    const o = { id, group: typeof g === 'string' ? g : '', name, url }; if (desc) o.desc = desc;
    sts.push(o);
  });

  const strs = (v, f) => { const seen = new Set(); return asArr(v).filter(x => typeof x === 'string' && f(x) && !seen.has(x) && seen.add(x)); };
  const gname = x => x.length <= 40;
  const order = Object.create(null), ro = own(j, 'order'), rov = own(j, 'groupOverrides');
  if (ro && typeof ro === 'object' && !Array.isArray(ro)) Object.keys(ro).forEach(g => { if (gname(g)) order[g] = strs(ro[g], okId); });
  const ov = Object.create(null);
  if (rov && typeof rov === 'object' && !Array.isArray(rov)) Object.keys(rov).forEach(id => { if (okId(id) && typeof rov[id] === 'string' && gname(rov[id])) ov[id] = rov[id]; });
  return {
    groups, stations: sts, skipped, order, ov,
    hidden: strs(own(j, 'hidden'), okId), favorites: strs(own(j, 'favorites'), okId),
    hiddenGroups: strs(own(j, 'hiddenGroups'), gname), tabOrder: strs(own(j, 'tabOrder'), gname),
    meta: { appVersion: typeof own(j, 'appVersion') === 'string' ? own(j, 'appVersion').slice(0, 12) : '' },
  };
}

/* 依「合併／取代」算出要寫入的新資料（純計算，不碰 localStorage 與畫面） */
let idSeq = 0;
function buildPlan(p, mode) {
  const merge = mode === 'merge';
  const skipped = new Map([...p.skipped].map(([k, v]) => [k, v.slice()]));
  const skip = (reason, name) => { if (!skipped.has(reason)) skipped.set(reason, []); skipped.get(reason).push(name || ''); };

  // 分類：合併時名稱相同視為同一個；id 衝突就產生新 id
  const outGroups = merge ? customGroups.map(c => ({ ...c })) : [];
  const usedG = new Set(outGroups.map(c => c.id)), gMap = new Map();
  let addedGroups = 0;
  p.groups.forEach(g => {
    const same = merge && outGroups.find(c => c.name === g.name);
    if (same) { gMap.set(g.id, same.id); return; }
    const id = usedG.has(g.id) ? newGroupId(usedG) : g.id;
    usedG.add(id); gMap.set(g.id, id); outGroups.push({ id, name: g.name, icon: g.icon }); addedGroups++;
  });
  const known = new Set([UNCAT, ...outGroups.map(c => c.id)]);
  const mapG = g => gMap.has(g) ? gMap.get(g) : known.has(g) ? g : null;

  // 電台：以網址去重；id 衝突就產生新 id（參照也一併換）。取代時現有電台全部不保留
  const kept = merge ? stations : [];
  const keptIds = new Set(kept.map(s => s.id));
  const usedId = new Set(keptIds);
  const urlOwner = new Map(kept.map(s => [normalizeStreamUrl(s.url), s.id]));   // 網址一律用正規化後的字串比對（不改動已儲存的資料）
  const idMap = new Map(), added = [], fillDesc = new Map();   // fillDesc：合併時補上說明（現有電台 id → 說明）
  p.stations.forEach(s => {
    if (urlOwner.has(s.url)) {
      const oid = urlOwner.get(s.url); idMap.set(s.id, oid);
      const ex = kept.find(k => k.id === oid);
      if (merge && s.desc && ex && !(typeof ex.desc === 'string' && ex.desc.trim()) && !fillDesc.has(oid)) { fillDesc.set(oid, s.desc); return; }   // 只補說明：不算略過
      skip(t('import.reason.urlExists'), s.name); return;
    }
    let id = s.id;
    while (usedId.has(id)) id = 'u' + Date.now() + (++idSeq);
    usedId.add(id); urlOwner.set(s.url, id); idMap.set(s.id, id);
    const a = { id, group: gMap.has(s.group) ? gMap.get(s.group) : UNCAT, name: s.name, url: s.url }; if (s.desc) a.desc = s.desc;
    added.push(a);   // 找不到分類的歸入「未分類」
  });
  const addedIds = new Set(added.map(s => s.id));
  let dropped = 0;
  const mapRef = id => idMap.has(id) ? idMap.get(id) : keptIds.has(id) ? id : null;   // 不存在的電台 id 一律略過
  const refs = list => { const seen = new Set(), out = []; list.forEach(id => { const m = mapRef(id); if (!m) { dropped++; return; } if (!seen.has(m)) { seen.add(m); out.push(m); } }); return out; };

  const impFav = refs(p.favorites), impHidden = refs(p.hidden);
  const impHG = [...new Set(p.hiddenGroups.map(mapG).filter(Boolean))], impTab = [...new Set(p.tabOrder.map(mapG).filter(Boolean))];
  const impOrder = Object.create(null);
  Object.keys(p.order).forEach(g0 => { const g = mapG(g0); if (g) impOrder[g] = refs(p.order[g0]); });

  // 舊檔的 groupOverrides：只套用到這次匯入的電台，找不到對象或分類就略過
  const newGroup = new Map();
  Object.keys(p.ov).forEach(id0 => {
    const id = mapRef(id0), g = mapG(p.ov[id0]);
    if (id && g && addedIds.has(id)) newGroup.set(id, g);
  });
  const outStations = kept.map(s => fillDesc.has(s.id) ? { ...s, desc: fillDesc.get(s.id) } : { ...s }).concat(added.map(s => newGroup.has(s.id) ? { ...s, group: newGroup.get(s.id) } : s));

  const union = (a, b) => [...new Set([...a, ...b])];
  const so = merge ? Object.assign(Object.create(null), getOrder()) : Object.create(null);
  Object.keys(impOrder).forEach(g => { if (!impOrder[g].length) return; so[g] = merge && Array.isArray(so[g]) ? union(so[g], impOrder[g]) : impOrder[g]; });
  for (let i = 0; i < dropped; i++) skip(t('import.reason.deadRef'), '');
  // 本機關閉、這次有新電台進來的分類自動打開；匯入檔自己標示關閉的維持關閉
  const curAt = new Set(stations.map(s => stGroup(s) + ' ' + normalizeStreamUrl(s.url)));
  const entering = new Set(outStations.map(s => ({ g: known.has(s.group) ? s.group : UNCAT, url: normalizeStreamUrl(s.url) })).filter(x => !curAt.has(x.g + ' ' + x.url)).map(x => x.g));
  const opened = [...hiddenGroups].filter(g => entering.has(g) && !impHG.includes(g));
  // 合併的分頁順序：現有分類照目前畫面順序，新分類接後
  const curTab = groupOrder().filter(g => g !== UNCAT), newTab = impTab.filter(g => g !== UNCAT && !curTab.includes(g));
  const writes = {
    stations: outStations, customGroups: outGroups,
    hidden: merge ? union([...hidden], impHidden) : impHidden,
    hiddenGroups: merge ? union([...hiddenGroups], impHG).filter(g => !opened.includes(g)) : impHG,
    order: { v: 1, g: so },
    tabOrder: !merge ? impTab : newTab.length ? curTab.concat(newTab) : strList('tabOrder'),
    favs: merge ? union(favs, impFav) : impFav,
  };
  let removed = null;                                          // 取代模式：只算「匯入後不會保留」的（電台比正規化網址、分類比 id、最愛比電台身分）
  if (!merge) {
    const keepUrls = new Set(added.map(s => normalizeStreamUrl(s.url))), keepGroups = new Set(outGroups.map(c => c.id));
    const outById = new Map(outStations.map(s => [s.id, s]));
    const keyOf = (m, id) => { const s = m.get(id); return s ? normalizeStreamUrl(s.url) : null; };
    const curById = new Map(stations.map(s => [s.id, s])), newFavs = new Set(writes.favs.map(id => keyOf(outById, id)));
    removed = {
      stations: stations.filter(s => !keepUrls.has(normalizeStreamUrl(s.url))).length,
      groups: customGroups.filter(c => !keepGroups.has(c.id)).length,
      favs: favs.filter(f => curById.has(f) && !newFavs.has(keyOf(curById, f))).length,
      names: stations.filter(s => !keepUrls.has(normalizeStreamUrl(s.url))).map(s => s.name),   // AI 匯入預覽明列將被移除的電台
    };
    if (!removed.stations && !removed.groups && !removed.favs) removed = null;   // 沒有東西會被移除：不顯示警告、不跳確認
  }
  const newOnly = (a, b) => { const cur = new Set(b); return a.filter(x => !cur.has(x)).length; };   // 匯入後新出現的最愛／隱藏（現有的不算）
  const addedFavs = newOnly(writes.favs, favs), addedHidden = newOnly(writes.hidden, [...hidden]);
  return { writes, skipped, addedList: added, addedStations: added.length, addedDescs: fillDesc.size + added.filter(s => s.desc).length, addedGroups, addedFavs, addedHidden, removed, opened };
}


/* 一次寫入：先把舊值備份到 lr.importBackup，任何一步失敗就整體回復 */
function restoreKeys(snap) {
  for (let pass = 0; pass < 2; pass++) {                       // 空間吃緊時第二輪才放得下
    LIST_KEYS.forEach(k => {
      try { snap[k] == null ? localStorage.removeItem('lr.' + k) : localStorage.setItem('lr.' + k, snap[k]); } catch {}
    });
  }
}
function commitWrites(writes) {
  const snap = {}, prev = localStorage.getItem('lr.importBackup');
  LIST_KEYS.forEach(k => { snap[k] = localStorage.getItem('lr.' + k); });
  const keepPrev = () => { try { localStorage.removeItem('lr.importBackup'); if (prev) localStorage.setItem('lr.importBackup', prev); } catch {} };   // 失敗時保留上一次的復原點
  try {
    localStorage.removeItem('lr.importBackup');
    localStorage.setItem('lr.importBackup', JSON.stringify({ at: Date.now(), keys: snap }));
  } catch { keepPrev(); return false; }
  try {
    LIST_KEYS.forEach(k => localStorage.setItem('lr.' + k, JSON.stringify(writes[k])));
  } catch {
    try { localStorage.removeItem('lr.importBackup'); } catch {}
    restoreKeys(snap); keepPrev();
    return false;
  }
  return true;
}
function reloadState() {                                       // 從 localStorage 重建記憶體中的狀態
  customGroups = loadGroups(); syncGroups();
  stations = loadStations();
  hidden = new Set(strList('hidden')); hiddenGroups = new Set(strList('hiddenGroups'));
  favs = strList('favs');
  if (currentId && (!byId(currentId) || hidden.has(currentId))) { userPause(); currentId = null; updateMediaSession(); }   // 正在播放的電台被移除或隱藏：停止，回到「尚未選擇電台」
  if (activeTab !== 'fav' && activeTab !== 'recent' && !GROUPS.includes(activeTab)) activeTab = 'fav';
  render();
}
const hasImportBackup = () => { try { return !!localStorage.getItem('lr.importBackup'); } catch { return false; } };
function undoImport() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem('lr.importBackup')); } catch {}
  const k = b && typeof b === 'object' && b.keys && typeof b.keys === 'object' ? b.keys : null;
  if (!k) return;
  const snap = {};
  LIST_KEYS.forEach(key => { const v = own(k, key); snap[key] = typeof v === 'string' ? v : null; });
  try { localStorage.removeItem('lr.importBackup'); } catch {}
  restoreKeys(snap);
  reloadState(); refreshBackupRow();
}
function refreshBackupRow() { $('btnImportUndo').hidden = !hasImportBackup(); }

/* ----- 匯出 ----- */
const exportNote = () => t('backup.note');
const skipNote = () => exportSkipped ? t('backup.skipNote', { n: exportSkipped }) : '';
function exportName() { const d = new Date(), z = n => String(n).padStart(2, '0'); return t('backup.fileName', { y: d.getFullYear(), m: z(d.getMonth() + 1), d: z(d.getDate()) }); }
async function exportList() {
  const text = JSON.stringify(buildExport(), null, 2), name = exportName();
  $('dlgSettings').close();
  try {
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {   // iPhone：分享面板（可存到「檔案」）
      await navigator.share({ files: [file] });
      showUndo(t('backup.exportDone') + '\n' + exportNote() + skipNote(), null); return;
    }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showUndo(t('backup.exportDone') + '\n' + exportNote() + skipNote(), null);
  } catch { openListText('copy', text); }
}
async function copyList() {
  const text = JSON.stringify(buildExport(), null, 2);
  $('dlgSettings').close();
  try { await navigator.clipboard.writeText(text); showUndo(t('backup.copyDone') + '\n' + exportNote() + skipNote(), null); }
  catch { openListText('copy', text); }                        // 無法寫入剪貼簿：改顯示文字讓使用者自己複製
}
$('btnExport').onclick = exportList;
$('btnCopyList').onclick = copyList;

/* ----- 匯入 ----- */
let impParsed = null, impAi = null;   // impAi：AI 匯入的預覽狀態（一般 JSON 匯入時為 null）
function openListText(mode, text) {
  const copy = mode === 'copy';
  $('listTextTitle').textContent = t(copy ? 'backup.copyTitle' : 'backup.importText');
  $('listTextHint').textContent = copy ? t('backup.copyHint', { note: exportNote(), skip: skipNote() }) : t('backup.pasteHint');
  const ta = $('listText'); ta.value = copy ? text : ''; ta.readOnly = copy;
  $('btnListTextGo').hidden = copy; $('btnListTextCancel').textContent = t(copy ? 'common.close' : 'common.cancel');
  $('dlgListText').showModal();
  if (copy) { ta.focus(); ta.select(); }
}
$('btnImportText').onclick = () => { $('dlgSettings').close(); openListText('paste'); };
$('btnListTextCancel').onclick = () => $('dlgListText').close();
$('btnListTextGo').onclick = () => {
  const pasted = $('listText').value;
  if (!pasted.trim()) return;
  $('dlgListText').close(); startImport(pasted);
};
$('btnImportFile').onclick = () => { $('dlgSettings').close(); $('fileImport').click(); };
$('fileImport').onchange = async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (f.size > LIST_MAX_BYTES) { showImportError(t('import.err.tooBig')); return; }
  let content = '';
  try { content = await f.text(); } catch { showImportError(t('import.err.read')); return; }
  startImport(content);
};
function showImportError(msg) {
  impParsed = null; pvReset(); $('impList').textContent = ''; $('impListWrap').hidden = true;
  $('impErr').textContent = msg; $('impErr').hidden = false;
  $('impBody').hidden = true; $('btnImpGo').hidden = true; $('btnImpCancel').textContent = t('common.close');
  $('dlgImport').showModal();
}
function startImport(text) {
  impAi = null; pvReset();
  const p = parseListText(text);
  if (p.error) { showImportError(p.error); return; }
  impParsed = p;
  $('impErr').hidden = true; $('impBody').hidden = false; $('btnImpGo').hidden = false; $('btnImpCancel').textContent = t('common.cancel');
  document.querySelector('input[name=impMode][value=merge]').checked = true;
  $('impSkip').open = false; impShown = PV_CHUNK;
  renderImportPreview(); $('dlgImport').showModal();
}
const impMode = () => (document.querySelector('input[name=impMode]:checked') || {}).value === 'replace' ? 'replace' : 'merge';
const removeText = r => {
  if (impAi && r.names && r.names.length) {                     // AI 匯入：明列要被移除的電台名稱（最多 8 個）
    const first = r.names.slice(0, 8).join(t('common.listSep'));
    const shown = r.names.length > 8 ? t('import.remove.more', { names: first, n: r.names.length }) : first;
    return t('import.remove.named', { names: shown, n: r.stations, g: r.groups, f: r.favs });
  }
  return t('import.remove.counts', { n: r.stations, g: r.groups, f: r.favs });
};
function importSummary(plan, done, mode) {                            // 預覽與完成提示共用：只列有變動的項目
  const parts = [];
  if (plan.addedStations) parts.push(t('import.count.stations', { n: plan.addedStations }));
  if (plan.addedGroups) parts.push(t('import.count.groups', { n: plan.addedGroups }));
  if (plan.addedFavs) parts.push(t('import.count.favs', { n: plan.addedFavs }));
  if (plan.addedHidden) parts.push(t('import.count.hidden', { n: plan.addedHidden }));
  if (plan.addedDescs) parts.push(t('import.count.descs', { n: plan.addedDescs }));
  if (!parts.length) return { none: true, text: t(done ? 'import.summary.noneDone' : 'import.summary.none') };
  const rep = mode === 'replace';
  return { none: false, text: t(done ? (rep ? 'import.summary.replaceDone' : 'import.summary.addedDone') : (rep ? 'import.summary.replace' : 'import.summary.added'), { list: parts.join(t('common.listSep')) }) };
}
/* ----- 預覽試聽：使用者點 ▶ 才連線；獨立的預覽用 <audio>，不碰主播放器的狀態、最近播放、mediaSession 與診斷記錄 ----- */
const PV_TIMEOUT_MS = 10000, PV_CHUNK = 50;   // 逾時 10 秒；名單一次只建 50 筆 DOM，其餘按「顯示更多」
const pvEl = $('pvAudio');
let pvUrl = null, pvTimer = null, impShown = PV_CHUNK, impListSig = '';
const pvState = new Map();   // 網址 → { cls, text }（只在預覽視窗開著時保留；不寫入儲存空間，匯入後不留「已測試」標記）
const pvRows = new Map();    // 網址 → { st, btn, name, cb }
const pvSkip = new Set(), pvAuto = new Set();   // 預覽中不匯入的網址（pvAuto＝因試聽失敗自動排除；只在預覽視窗開著時保留）
const pvNativeHls = !!pvEl.canPlayType('application/vnd.apple.mpegurl');   // 不支援原生 HLS 的瀏覽器：不載入 hls.js，只提示匯入後用主播放器試聽
const pvBlocked = url => { try { return !!LRAI.isPrivateHost(new URL(url).hostname); } catch { return true; } };
function pvPaint(url) {
  const r = pvRows.get(url); if (!r) return;
  const s = pvState.get(url), on = pvUrl === url;
  r.st.textContent = s ? s.text : (r.note || ''); r.st.className = 'pvst' + (s && s.cls ? ' ' + s.cls : '');
  r.btn.textContent = on ? '■' : '▶'; r.btn.setAttribute('aria-label', t(on ? 'preview.stopAria' : 'preview.playAria', { name: r.name }));
}
function pvRelease() {   // 停止並立即釋放連線
  clearTimeout(pvTimer); pvTimer = null;
  const u = pvUrl; pvUrl = null;
  pvEl.pause(); pvEl.removeAttribute('src'); pvEl.load();
  if (u) { const s = pvState.get(u); if (s && s.cls !== 'bad') pvState.delete(u); pvPaint(u); }
}
function pvReset() { pvRelease(); pvState.clear(); pvRows.clear(); pvSkip.clear(); pvAuto.clear(); impListSig = ''; }
function pvSetSkip(url, skip, auto) {   // 勾選框與排除名單同步；auto＝由試聽結果自動設定
  const r = pvRows.get(url);
  if (skip) { pvSkip.add(url); if (auto) pvAuto.add(url); else pvAuto.delete(url); } else { pvSkip.delete(url); pvAuto.delete(url); }
  if (r && r.cb) r.cb.checked = !skip;
  if (impParsed) renderImportPreview();
}
function impEffective() {   // 去掉預覽中取消勾選的電台（含它們在最愛／隱藏／順序／分類覆蓋中的參照）
  if (!impParsed || !pvSkip.size) return impParsed;
  const gone = new Set(impParsed.stations.filter(x => pvSkip.has(x.url)).map(x => x.id)), f = l => l.filter(id => !gone.has(id));
  const order = Object.create(null); Object.keys(impParsed.order).forEach(g => { order[g] = f(impParsed.order[g]); });
  const ov = Object.create(null); Object.keys(impParsed.ov).forEach(id => { if (!gone.has(id)) ov[id] = impParsed.ov[id]; });
  return { ...impParsed, stations: impParsed.stations.filter(x => !pvSkip.has(x.url)), favorites: f(impParsed.favorites), hidden: f(impParsed.hidden), order, ov };
}
function pvFail(url, why) {   // 標記失敗，並自動取消勾選（不匯入；使用者可自行重新勾選）
  if (pvUrl !== url) return;
  pvRelease(); pvState.set(url, { cls: 'bad', text: t('preview.failed', { why }) }); pvPaint(url);
  const r = pvRows.get(url); if (r && r.cb && !r.cb.disabled) pvSetSkip(url, true, true);
}
function pvToggle(url) {
  if (pvUrl === url) { pvRelease(); return; }
  pvRelease();
  if (pvBlocked(url) || validateStreamUrl(url) || (isHls(url) && !pvNativeHls)) return;
  if (wantPlay || !audio.paused) { pauseSrc = '預覽'; userPause(false, true); log('預覽試聽：已先停止主播放器'); }   // 主播放器正在播放：先停掉（結束預覽後不自動恢復）
  pvUrl = url; pvState.set(url, { cls: '', text: t('status.connecting') }); pvPaint(url);
  pvTimer = setTimeout(() => pvFail(url, t('preview.err.timeout')), PV_TIMEOUT_MS);
  pvEl.src = url;
  const p = pvEl.play();
  if (p && p.catch) p.catch(e => { if (e && e.name === 'AbortError') return; pvFail(url, t(e && e.name === 'NotAllowedError' ? 'preview.err.notAllowed' : 'preview.err.play')); });
}
pvEl.addEventListener('playing', () => {
  if (!pvUrl) return;
  clearTimeout(pvTimer); pvTimer = null;
  pvState.set(pvUrl, { cls: 'ok', text: t('status.playing') }); pvPaint(pvUrl);
  if (pvAuto.has(pvUrl)) pvSetSkip(pvUrl, false);   // 之前因失敗自動排除、這次能播：恢復勾選
});
pvEl.addEventListener('error', () => { if (pvUrl && pvEl.getAttribute('src')) pvFail(pvUrl, t('preview.err.connect')); });
pvEl.addEventListener('ended', () => { if (pvUrl) pvRelease(); });
window.addEventListener('pagehide', () => { if (pvUrl) pvRelease(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pvUrl) pvRelease(); });
function renderPreviewList(plan) {
  const list = plan.addedList, wrap = $('impListWrap');
  wrap.hidden = !list.length;
  if (pvUrl && !list.some(s => s.url === pvUrl)) pvRelease();
  const keep = impAi && impMode() === 'replace' ? new Set(stations.map(x => normalizeStreamUrl(x.url))) : null;   // AI 取代模式：與現有電台相同者標「保留」
  const sig = impShown + '|' + (keep ? 'k' : '') + list.map(s => s.url + '\n' + s.name).join('\n');
  if (sig === impListSig) return;                             // 名單沒變就不重建（例如只改分類名稱）
  impListSig = sig;
  const ul = $('impList'); ul.textContent = ''; pvRows.clear();
  const frag = document.createDocumentFragment();
  list.slice(0, impShown).forEach(s => {
    let host = ''; try { host = new URL(s.url).hostname; } catch {}
    const li = document.createElement('li');
    const tx = document.createElement('div'); tx.className = 'pvtxt';
    const nm = document.createElement('span'); nm.className = 'pvname'; nm.textContent = s.name;   // 名稱一律 textContent
    const sub = document.createElement('span'); sub.className = 'pvsub'; sub.textContent = host + (keep && keep.has(normalizeStreamUrl(s.url)) ? t('preview.keep') : '');
    tx.append(nm, sub);
    const st = document.createElement('span'); st.className = 'pvst'; st.setAttribute('role', 'status');
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pvbtn';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.className = 'pvcb';
    const isKeep = !!(keep && keep.has(normalizeStreamUrl(s.url)));   // 取代模式的「保留現有電台」不可排除（否則等於刪除它）
    cb.checked = isKeep || !pvSkip.has(s.url); cb.disabled = isKeep; cb.setAttribute('aria-label', t('preview.importAria', { name: s.name }));
    cb.onchange = () => pvSetSkip(s.url, !cb.checked, false);
    const row = { st, btn, name: s.name, note: '', cb };
    if (pvBlocked(s.url) || validateStreamUrl(s.url)) { btn.disabled = true; row.note = t('preview.blocked'); }
    else if (isHls(s.url) && !pvNativeHls) { btn.disabled = true; row.note = t('preview.hlsNote'); }
    else btn.onclick = () => pvToggle(s.url);
    pvRows.set(s.url, row);
    li.append(cb, tx, st, btn); frag.appendChild(li);
  });
  ul.appendChild(frag);
  pvRows.forEach((_, u) => pvPaint(u));
  const left = list.length - impShown, more = $('impMore');
  more.hidden = left <= 0;
  if (left > 0) more.textContent = t('preview.more', { n: left });
}
$('impMore').onclick = () => { impShown += PV_CHUNK; renderImportPreview(); };
function renderImportPreview() {
  const full = buildPlan(impParsed, impMode()), plan = pvSkip.size ? buildPlan(impEffective(), impMode()) : full;   // 清單顯示全部；摘要與匯入只算有勾選的
  $('impSummary').textContent = importSummary(plan, false, impMode()).text;
  $('impWarn').hidden = !plan.removed;
  if (plan.removed) $('impWarn').textContent = removeText(plan.removed) + t('import.remove.undoNote');
  const n = [...plan.skipped.values()].reduce((a, l) => a + l.length, 0);
  $('impSkip').hidden = !n;
  $('impSkipSum').textContent = t('import.skipped.summary', { n });
  const ul = $('impSkipList'); ul.innerHTML = '';
  plan.skipped.forEach((names, reason) => {                    // 名稱一律用 textContent
    const li = document.createElement('li');
    const shown = names.filter(Boolean).slice(0, 5);
    li.textContent = t('import.skipped.line', { reason, n: names.length }) + (shown.length ? t('import.skipped.names', { names: shown.join(t('common.listSep')) + (names.length > shown.length ? '…' : '') }) : '');
    ul.appendChild(li);
  });
  renderAiPreview(plan, n);
  if (pvSkip.size) $('impSummary').textContent = $('impSummary').textContent.replace(/。$/, '') + t('import.unchecked', { n: pvSkip.size });
  renderPreviewList(full);
  $('impErr2').hidden = true;
}
document.querySelectorAll('input[name=impMode]').forEach(r => r.onchange = () => { if (impParsed) renderImportPreview(); });
$('btnImpCancel').onclick = () => { pvRelease(); impParsed = null; impAi = null; $('dlgImport').close(); };
$('dlgImport').addEventListener('close', () => { impParsed = null; impAi = null; pvReset(); });
$('dlgAI').addEventListener('close', pvReset);
$('btnImpGo').onclick = async () => {
  if (!impParsed) return;
  const mode = impMode();
  const plan = buildPlan(impEffective(), mode);
  if (plan.removed && !await askConfirm(t('import.replace.confirmTitle'), removeText(plan.removed) + t('import.replace.confirmNote'), t('import.replace.confirmBtn'))) return;
  if (!impParsed) return;
  pvRelease();   // 匯入前先停止預覽試聽
  if (!commitWrites(plan.writes)) {
    $('impErr2').textContent = t('import.err.write'); $('impErr2').hidden = false;
    return;
  }
  $('dlgImport').close(); $('dlgAI').close();
  reloadState();
  { const s = importSummary(plan, true, mode);
    const note = plan.opened.length ? '\n' + shownNote(plan.opened) : '';
    showUndo(t(s.none ? 'import.doneNone' : 'import.doneOk') + '\n' + s.text + note, undoImport); }
};
/* ----- AI 匯入：提示詞視窗、貼回文字解析、預覽中的分類設定（解析與提示詞在 ai-import-*.js；全部在瀏覽器內，不上傳、不連線測試網址） ----- */
const AI_MAX = 30;
const skipText = x => x.code === 'url' ? x.params.label : t('aiImport.skip.' + x.code, x.params);
let aiIcon = 'note';
function aiFillSelects() {
  const add = (sel, v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; $(sel).appendChild(o); };
  LRAI.LANGUAGES.forEach(l => add('aiLang', l.en, l.en ? l.native : t('aiImport.lang.any')));
  LRAI.REGIONS.forEach(r => add('aiRegion', r, r === 'Any' ? t('aiImport.lang.any') : t('region.' + r)));   // 只翻顯示文字；value 維持英文（送進提示詞）
  LRAI.GENRES.forEach(r => add('aiGenre', r, r === 'Any' ? t('aiImport.lang.any') : t('genre.' + r)));
}
aiFillSelects();
function aiUpdatePrompt() {
  const q = LRAI.sanitizeQuery($('aiQuery').value);
  const text = q ? LRAI.buildPrompt({ query: q, language: $('aiLang').value, region: $('aiRegion').value, genre: $('aiGenre').value }) : '';
  $('aiPrompt').value = text; $('btnAiCopy').disabled = !text; $('aiCopyMsg').textContent = '';
}
['aiQuery', 'aiLang', 'aiRegion', 'aiGenre'].forEach(id => { $(id).addEventListener('input', aiUpdatePrompt); $(id).addEventListener('change', aiUpdatePrompt); });
$('btnAiImport').onclick = () => { $('dlgSettings').close(); aiUpdatePrompt(); $('dlgAI').showModal(); };
$('btnAiClose').onclick = () => $('dlgAI').close();
$('btnAiCopy').onclick = async () => {
  const ta = $('aiPrompt'); if (!ta.value) return;
  try { await navigator.clipboard.writeText(ta.value); $('aiCopyMsg').textContent = t('aiImport.copied'); }
  catch { $('aiPromptBox').open = true; ta.focus(); ta.select(); $('aiCopyMsg').textContent = t('aiImport.copyFailed'); }
};
$('btnAiPreview').onclick = () => startAiImport($('aiPaste').value);
function startAiImport(text) {
  text = String(text || '').replace(/^﻿/, '');
  if (!text.trim()) { $('aiCopyMsg').textContent = t('aiImport.pasteFirst'); return; }
  if (text.trimStart().startsWith('{')) { startImport(text); return; }          // JSON：走既有匯入路徑
  // 不把現有網址交給解析器去重：與現有電台相同的項目由 buildPlan 處理（合併＝略過並顯示、取代＝保留原 id 與最愛），否則取代模式會誤刪它們
  // 30 筆上限只計「新電台」：與現有電台網址相同者（freeUrls）不占額度，取代模式才不會把被上限擠出的現有電台移除
  const r = LRAI.parseAiList(text, { validateUrl: validateStreamUrl, max: AI_MAX, freeUrls: stations.map(s => s.url) });
  const isOver = x => x.code === 'overLimit', isDup = x => x.code === 'dupBatch';
  const isNote = x => x.code === 'noUrl' || x.code === 'source' || x.code === 'note';   // 說明文字（含來源行）
  pvReset();
  const noUrl = r.skipped.filter(isNote).length;
  const over = r.skipped.filter(isOver).length;
  const batchDup = r.skipped.filter(isDup).length;
  const bad = r.skipped.filter(x => !isNote(x) && !isOver(x) && !isDup(x));
  const g0 = (r.stations.find(s => s.group) || {}).group || '';
  const ex = g0 && customGroups.find(c => c.name === g0);
  impAi = { stations: r.stations, bad, noUrl, over, batchDup, truncated: r.truncated, inputTruncated: !!r.inputTruncated, processedLines: r.processedLines || 0, noName: r.stations.filter(s => s.noName).length,
    cat: ex ? ex.id : g0 ? '@new' : '', catName: Array.from(g0).slice(0, GROUP_NAME_MAX).join(''), newId: newGroupId() };
  aiIcon = 'note';
  aiSyncParsed();
  $('impErr').hidden = true; $('impBody').hidden = false; $('btnImpGo').hidden = !r.stations.length; $('btnImpCancel').textContent = t('common.cancel');
  document.querySelector('input[name=impMode][value=merge]').checked = true;
  $('impSkip').open = bad.length > 0; impShown = PV_CHUNK;
  renderImportPreview(); $('dlgImport').showModal();
}
/* 依使用者選的分類，產生既有預覽／套用流程吃的匯入物件 */
function aiSyncParsed() {
  const a = impAi, groups = [];
  let name = '', icon = 'note', gid = a.newId, old = null;
  if (a.cat === '@new') { name = Array.from(a.catName.trim()).slice(0, GROUP_NAME_MAX).join(''); icon = aiIcon; }
  else if (a.cat) { old = customGroups.find(x => x.id === a.cat); if (old) { name = old.name; icon = old.icon; gid = old.id; } }
  if (name) groups.push({ id: gid, name, icon });
  const stamp = Date.now().toString(36);
  /* 與現有電台網址相同者：沿用現有電台的 id、名稱、說明，並帶入它的最愛／隱藏狀態。
     合併模式由 buildPlan 以網址去重略過；取代模式因此保留它（不被刪、不換 id、最愛不掉）。分類則依使用者在預覽選的分類。 */
  const key = u => { try { return new URL(u).href; } catch { return normalizeStreamUrl(u); } };
  const exist = new Map(stations.map(s => [key(s.url), s]));
  const favorites = [], hid = [];
  const out = a.stations.map((s, i) => {
    const g = name ? gid : '', ex = exist.get(key(s.url));
    if (!ex) return { id: 'ai' + stamp + i, group: g, name: s.name, url: s.url };
    if (favs.includes(ex.id)) favorites.push(ex.id);
    if (hidden.has(ex.id)) hid.push(ex.id);
    const o = { id: ex.id, group: g, name: ex.name, url: normalizeStreamUrl(ex.url) };
    if (typeof ex.desc === 'string' && ex.desc.trim()) o.desc = ex.desc;
    return o;
  });
  /* 併入既有分類：帶著它的電台自訂順序與分頁位置，取代模式才不會弄丟 */
  const order = Object.create(null), saved = old && getOrder()[gid], ids = new Set(out.map(s => s.id));
  if (saved) order[gid] = saved.filter(id => ids.has(id));
  impParsed = {
    groups, skipped: new Map(), order, ov: Object.create(null), hidden: hid, favorites, hiddenGroups: [], tabOrder: old ? strList('tabOrder').filter(g => g === gid) : [], meta: { appVersion: '' },
    stations: out,
  };
}
function renderAiCatUi() {
  const a = impAi, sel = $('impCat');
  sel.innerHTML = '';
  const add = (v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; sel.appendChild(o); };
  add('', t('aiImport.cat.none'));
  customGroups.forEach(c => add(c.id, c.name));
  add('@new', t('aiImport.cat.new'));
  sel.value = a.cat;
  $('impCatNew').hidden = a.cat !== '@new';
  if (a.cat === '@new') {
    $('impCatName').value = a.catName;
    const box = $('impCatIcons'); box.innerHTML = '';
    Object.keys(CG_ICONS).forEach(k => {
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'cgic' + (k === aiIcon ? ' on' : '');
      bt.innerHTML = tabSvg(CG_ICONS[k]); bt.setAttribute('aria-label', iconName(k));
      bt.onclick = () => { aiIcon = k; aiSyncParsed(); renderAiCatUi(); renderImportPreview(); };
      box.appendChild(bt);
    });
  }
}
$('impCat').onchange = () => { if (!impAi) return; impAi.cat = $('impCat').value; aiSyncParsed(); renderAiCatUi(); renderImportPreview(); };
$('impCatName').addEventListener('input', () => { if (!impAi) return; impAi.catName = $('impCatName').value; aiSyncParsed(); renderImportPreview(); });
limitChars($('impCatName'), GROUP_NAME_MAX);
function renderAiPreview(plan, n) {
  const a = impAi;
  $('impAi').hidden = !a;
  if (!a) return;
  if (document.activeElement !== $('impCatName')) renderAiCatUi();
  const notes = [];
  if (a.inputTruncated) notes.push(t('aiImport.info.inputTruncated', { n: a.processedLines }));
  if (a.truncated || a.over) notes.push(a.over ? t('aiImport.info.limitOver', { max: AI_MAX, n: a.over }) : t('aiImport.info.limit', { max: AI_MAX }));
  if (a.noName) notes.push(t('aiImport.info.noName', { n: a.noName }));
  notes.push(t('aiImport.info.noTest'));
  $('impAiNote').textContent = notes.join('');
  // 摘要：合併＝新增 N、已存在略過 M；取代＝保留 K（與現有電台相同）、新增 N
  const dup = n;                                               // buildPlan 略過的「網址已在清單中」（合併模式）
  if (impMode() === 'replace') {
    const keepUrls = new Set(stations.map(x => normalizeStreamUrl(x.url)));
    const kept = plan.addedList.filter(x => keepUrls.has(normalizeStreamUrl(x.url))).length, fresh = plan.addedList.length - kept;
    if (kept) $('impSummary').textContent = t('aiImport.summary.replace', { total: plan.addedList.length, kept, fresh });
  } else if (dup) $('impSummary').textContent = $('impSummary').textContent.replace(/。$/, '') + t('aiImport.summary.dup', { n: dup });
  const total = a.bad.length + a.noUrl + a.batchDup + n;
  $('impSkip').hidden = !total;
  const parts = [];                                            // 只列數量大於 0 的類別
  if (a.bad.length) parts.push(t('aiImport.count.bad', { n: a.bad.length }));
  if (a.batchDup) parts.push(t('aiImport.count.dupBatch', { n: a.batchDup }));
  if (dup) parts.push(t('aiImport.count.exists', { n: dup }));
  if (a.noUrl) parts.push(t('aiImport.count.notes', { n: a.noUrl }));
  $('impSkipSum').textContent = parts.length ? t('aiImport.skipped.summary', { list: parts.join(t('common.listSep')) }) : '';
  const ul = $('impSkipList'), SHOW = 100;
  a.bad.slice(0, SHOW).forEach(x => {                          // 一律 textContent；最多列 100 筆，其餘只算數量
    const li = document.createElement('li');
    li.textContent = t('aiImport.skipped.line', { line: x.line, reason: skipText(x) }); ul.appendChild(li);
  });
  if (a.bad.length > SHOW) { const li = document.createElement('li'); li.textContent = t('aiImport.skipped.moreBad', { n: a.bad.length - SHOW }); ul.appendChild(li); }
  if (a.batchDup) { const li = document.createElement('li'); li.textContent = t('aiImport.skipped.dupBatch', { n: a.batchDup }); ul.appendChild(li); }
  if (a.noUrl) { const li = document.createElement('li'); li.textContent = t('aiImport.skipped.notes', { n: a.noUrl }); ul.appendChild(li); }
}
$('btnImportUndo').onclick = () => { $('dlgSettings').close(); undoImport(); showUndo(t('backup.undoDone') + '\n' + t('backup.undoDoneBody'), null); };
$('btnBackup').onclick = () => { const h = $('backupMenu').hidden; $('backupMenu').hidden = !h; $('btnBackup').setAttribute('aria-expanded', h); refreshBackupRow(); };
$('dlgSettings').addEventListener('close', () => { $('backupMenu').hidden = true; $('btnBackup').setAttribute('aria-expanded', 'false'); });

document.addEventListener('touchstart', () => {}, { passive: true });   // iOS Safari 要有 touchstart 監聽，:active（按下才亮）才會生效
$('btnEmptyAdd').onclick = () => $('btnAdd').click();   // 空白狀態：新增電台（沿用同一個新增視窗）
$('btnEmptyPaste').onclick = () => openListText('paste');   // 空白狀態備援：不經選檔視窗，貼上匯出的文字
$('btnEmptyAi').onclick = () => { aiUpdatePrompt(); $('dlgAI').showModal(); };   // 空白狀態：AI 匯入（同設定裡的入口）
$('btnEmptyImport').onclick = () => $('fileImport').click();   // 空白狀態：匯入清單（沿用同一個匯入流程）
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // 開啟時一律從頂端（LeaRadio 標題）開始
render(); updateMediaSession(); window.scrollTo(0, 0);
if (migrationMsg) log(migrationMsg);
for (const key of I18N.missing) log('缺少字串鍵 ' + key);
I18N.onMissing = key => log('缺少字串鍵 ' + key);
if (migrationNotice) showUndo(migrationNotice, null);
log(`啟動 UA=${navigator.userAgent.slice(0, 60)} standalone=${navigator.standalone === true || matchMedia('(display-mode: standalone)').matches}`);
if ('serviceWorker' in navigator) {   // 有新版時：沒在播放、沒開視窗就自動重新載入，否則下次開啟才換
  let hadCtrl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadCtrl) { hadCtrl = true; return; } if (!wantPlay && !document.querySelector('dialog[open]')) location.reload(); });
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(e => log('SW 註冊失敗 ' + e.message));

/* 設定與其四個選項的視窗（顯示分類、電台管理、加入主畫面教學）：點視窗外的範圍（背景）就關閉；視窗內部不受影響 */
['dlgSettings', 'dlgGroupPick', 'dlgManage', 'dlgInstall', 'dlgAbout', 'dlgIntro', 'dlgAI', 'dlgLang'].forEach(id => $(id) && $(id).addEventListener('click', e => {
  const d = e.currentTarget; if (e.target !== d) return;
  const r = d.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
}));
