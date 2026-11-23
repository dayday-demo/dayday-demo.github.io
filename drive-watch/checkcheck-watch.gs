/**
 * CheckCheck — 資料夾小程式 W2（回報＋動手）
 * 版本 W2-20261121
 *
 * ── 這支程式是什麼 ─────────────────────────────────────────────
 * 裝在你放案場資料夾的那個 Google 帳號裡（一個帳號只裝這一支，帳號裡所有案場它一起顧）。
 * 每 1 分鐘做三件事：
 *   一、看「這個帳號的雲端硬碟有什麼變動」，把案場資料夾裡的變動回報給 CheckCheck，
 *       腦圖就會照資料夾現況長出你放的檔和子資料夾。
 *   二、向 CheckCheck 拿「要幫忙動的事」（搬、改名、建資料夾、複製、建捷徑），照做，再回報做成沒。
 *       簽核頁要看的檔（報價單、簽辦單、議價紀錄表）：把內容傳進 CheckCheck 的私有檔案庫（只讀，不改你的檔）；
 *       簽核頁按〔存回資料夾〕：把那份 Word 放進那一件的資料夾（建新檔；只蓋 CheckCheck 自己做、你沒改過的那份）。
 *   三、把 CheckCheck 想要的縮圖（圖片、PDF）取下來送過去。
 *
 * ── 它「永遠不做」的事（重要）─────────────────────────────────
 *   永遠不刪檔、不丟垃圾桶、不清垃圾桶、不改分享權限。
 *   「刪除」在這裡的意思＝搬到案場資料夾底下的 _已移除，隨時可以搬回來。
 *   動手前一定先查：檔案還在、還在原本的位置、名字沒被你改過。對不上就不做（回報 skipped）。
 *   只動案場資料夾裡面的東西；不搬案場根資料夾本身，不搬出案場。
 *   每 1 分鐘最多做 20 個動作；傳檔、放檔一輪最多 3 個、最多 90 秒，單檔不超過 20 MB。
 *   案場資料夾以外的檔，只把檔案編號回報給 CheckCheck，不送檔名。
 *   案場資料夾底下名字以「_」開頭的資料夾（例如 _已移除、_備份）整棵不回報內容。
 *   名字以「.」開頭的檔案和資料夾（例如 .tmp.driveupload、.DS_Store）在哪一層都不回報。
 *   setup 會讀一次「我的雲端硬碟」根資料夾（目的是讓 Google 跳出雲端硬碟權限）。
 *
 * ── 怎麼裝、怎麼換新版 ─────────────────────────────────────────
 *   由 CheckCheck「設定總表 → Drive 分頁 → 自動安裝」替你建在這個帳號裡（通關碼已經填好）；
 *   之後換新版也是 CheckCheck 遠端直接換，你不用複製貼上、不用改這份程式。
 *   第一次裝好時，Google 規定要你本人在這個專案按一次 setup「執行」並允許權限
 *   （權限是給你自己的帳號，不是給 CheckCheck）。之後每 1 分鐘自動跑一次。
 *
 * ── 兩個排程 ───────────────────────────────────────────────────
 *   syncOnce：主要排程，每 1 分鐘（用量多時 5 分鐘）跑一輪。
 *   watchdog：備用排程，每天一次。主要排程不見了，它照原本的間隔裝回去，下一輪回報給 CheckCheck。
 *   換間隔一律「先建好新的、確定建起來了，才刪舊的」；建不起來就留著舊的、把錯回報給 CheckCheck，
 *   不會一個排程都不剩、自己停掉。
 *
 * ── 想停掉 ─────────────────────────────────────────────────────
 *   下拉選單選 stopSync → 按「執行」（兩個排程一起刪）。（要重新開始再執行 setup。）
 *
 * ── 換了新的小程式之後 ─────────────────────────────────────────
 *   CheckCheck 替這個帳號裝了新的一支（通關碼會換新），舊的這支下一次跟 CheckCheck 講話時
 *   會收到「請停」，自己把排程刪掉，不會兩支一起跑、一起吃額度。
 *
 * ── 它怎麼控制用量 ─────────────────────────────────────────────
 *   Google 個人帳號每天排程總執行時間 90 分鐘。這支自己計時：當天累積超過 60 分鐘，
 *   就自動改成 5 分鐘跑一次，隔天（台北時間）再改回 1 分鐘。
 */

const VERSION = 'W2-20261121';
const PASSCODE = '請貼上通關碼（ccw_ 開頭）';
const CHECKCHECK_URL = 'https://checkcheck-now.vercel.app';
const DRIVE_API = 'https://www.googleapis.com/drive/v3/';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/';

const RUN_BUDGET_MS = 270000;          // 一輪最多做 4 分半（Google 單次上限 6 分鐘）
const DAY_LIMIT_MS = 60 * 60 * 1000;   // 當天累積超過這麼久 → 改 5 分鐘一次
const HEARTBEAT_MS = 10 * 60 * 1000;   // 心跳間隔（有錯馬上送）
const MAX_DEPTH = 20;                  // 往上找案場根最多幾層
const FOLDERS_PER_QUERY = 30;          // 掃資料夾：一次查最多幾個資料夾（網址還要 ≤ URL_MAX，資料夾編號長就自動少放）
const URL_MAX = 2000;                  // Google 網址上限 2KB（UrlFetch 配額頁）；留一點餘裕
const QUERIES_PER_FETCH = 20;          // 掃資料夾：同時送幾個查詢（fetchAll 一起送）
const CHANGES_RESERVE_MS = 60000;      // 有整棵掃排隊時先掃，但留這麼久給「看變動」
const CHANGES_MAX_MS = 120000;         // 「看變動」一輪最多用這麼久，剩下的時間留給掃描
const CACHE_TTL = 21600;               // 「資料夾→案場」快取秒數（Google 上限 6 小時）
const REPORT_CHUNK = 300;              // 一次回報最多幾筆變動
const SNAPSHOT_CHUNK = 1500;           // 一次送最多幾筆現況
const MAX_ACTIONS = 20;                // 一輪最多做幾個動作（指令）
const TRANSFERS_PER_RUN = 3;           // 一輪最多傳幾個檔／放幾個檔（簽核頁的；檔大，每天能跑的時間有上限）
const TRANSFER_BUDGET_MS = 90000;      // 傳檔、放檔這段一輪最多用這麼久（算在 RUN_BUDGET_MS 裡）
const TRANSFER_MAX_BYTES = 20 * 1024 * 1024; // 單檔上限（CheckCheck 的檔案庫也是 20 MB）
const CHANGE_PAGES_PER_RUN = 40;       // 一輪最多讀幾頁變動（Google 一頁常常給得比要的少；以前 5 頁，帳號裡案場外的變動一多就落後好幾小時）
const THUMBS_PER_RUN = 30;             // 一輪最多送幾張縮圖
const THUMB_PACK_MAX = 900000;         // 一包縮圖（base64 字數）上限，伺服器收 1MB
const THUMB_QUEUE_MAX = 600;           // 待送縮圖清單最多記幾個檔案編號
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const CHANGE_FIELDS = 'nextPageToken,newStartPageToken,changes(fileId,removed,time,file(id,name,mimeType,parents,trashed,md5Checksum,size,modifiedTime))';
const CMD_KINDS = ['create_folder', 'move', 'rename', 'copy', 'shortcut', 'upload', 'put'];
const FILE_FIELDS = 'id,name,mimeType,parents,trashed,md5Checksum,size,modifiedTime';
const STORAGE_URL_RE = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\//; // CheckCheck 給的限時網址（Supabase 檔案庫）
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const MAIN_HANDLER = 'syncOnce';
const WATCHDOG_HANDLER = 'watchdog';   // 備用排程叫的函式（名字不加 _：_ 結尾是私用函式，不保證排程叫得到）
const WATCHDOG_HOUR = 4;               // 備用排程每天台北幾點跑
const WATCHDOG_CHECK_MS = 60 * 60 * 1000; // 每輪順手看備用排程在不在：最多一小時看一次（省執行時間）
const CARRY_MAX = 5;                   // 留到下一輪心跳送的錯最多幾筆

// ═══════════════════════════ 手動函式 ═══════════════════════════

function setup() {
  const props = PropertiesService.getScriptProperties();
  const code = passcode_();
  props.deleteAllProperties();
  props.setProperty('passcode', code);
  // 只為了讓 Google 跳出「雲端硬碟」授權；不用它的結果、也不用它做任何事
  DriveApp.getRootFolder();
  const ctx = newCtx_();
  // 先拿書籤、再掃全部：書籤之後發生的變動一定看得到
  props.setProperty('cursor', drive_('changes/startPageToken', { fields: 'startPageToken' }).startPageToken);
  props.setProperty('cacheGen', '0');
  registerSites_(ctx);
  props.setProperty('day', taipeiDay_());
  props.setProperty('rt_ms', '0');
  if (!setTrigger_(ctx, 1)) throw new Error(ctx.errors[ctx.errors.length - 1]);
  ensureWatchdog_(ctx, true);
  carryErrors_(ctx, ctx.errors); // 備用排程這次沒裝上：下一輪心跳回報、一小時後再試
  Logger.log('裝好了。之後每 1 分鐘自動跑一次，案場資料夾會先整棵掃一遍。');
  syncOnce();
}

function stopSync() {
  // 記「是我自己停的」：備用排程萬一還在、或這一輪剛好在看備用排程，都不會再把自己裝回去
  PropertiesService.getScriptProperties().setProperty('stopped', '1');
  ScriptApp.getProjectTriggers().forEach(function (t) {
    const h = t.getHandlerFunction();
    if (h === 'syncOnce' || h === 'watchdog') ScriptApp.deleteTrigger(t);
  });
  Logger.log('停了（兩個排程都刪了）。要重新開始就再執行 setup。');
}

/**
 * 備用排程（每天一次）：主要排程（syncOnce）不見了，就照原本的間隔裝回去，下一輪心跳回報這件事。
 * 主要排程還在、正在跑、按過 stopSync、還沒 setup 過：什麼都不做。
 * 不打 CheckCheck：它一回報，CheckCheck 會以為主要排程還在跑，「小程式停了」的提醒就不見了。
 */
function watchdog() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('stopped') === '1' || !props.getProperty('passcode')) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // syncOnce 正在跑＝主要排程還活著
  try {
    if (hasTrigger_(MAIN_HANDLER)) return;
    const ctx = { props: props, errors: [] };
    const minutes = props.getProperty('interval') === '5' ? 5 : 1;
    if (setTrigger_(ctx, minutes)) ctx.errors.push('主要排程不見了，備用排程已經裝回去（每 ' + minutes + ' 分鐘一次）');
    carryErrors_(ctx, ctx.errors);
  } finally {
    lock.releaseLock();
  }
}

// ═══════════════════════════ 每一輪 ═══════════════════════════

function syncOnce() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // 上一輪還在跑
  const ctx = newCtx_();
  CURRENT_CTX = ctx;
  try {
    loadCarried_(ctx); // 上一輪心跳送完才出的錯（換排程沒成功、備用排程裝回主要排程）：這一輪的心跳送
    rollDay_(ctx);
    ensureSetup_(ctx);
    dailyScan_(ctx);
    const end = ctx.t0 + RUN_BUDGET_MS;
    // 先拿指令（伺服器在這裡叫「現在整棵掃」），再先掃後看變動；兩段各有時間上限，誰都不會把對方餓死
    timed_(ctx, 'pull', function () { pullAndRun_(ctx); });
    timed_(ctx, 'scan', function () { stepScan_(ctx, end - CHANGES_RESERVE_MS); });
    timed_(ctx, 'changes', function () { stepChanges_(ctx, Math.min(Date.now() + CHANGES_MAX_MS, end)); });
    timed_(ctx, 'scan', function () { stepScan_(ctx, end); });
    timed_(ctx, 'thumbs', function () { sendThumbs_(ctx); });
  } catch (e) {
    if (!ctx.stopped) ctx.errors.push(msg_(e));
  } finally {
    if (!ctx.stopped) {
      try { saveTiming_(ctx); } catch (e4) { /* 記不下來不影響下一輪 */ }
      try { heartbeat_(ctx); } catch (e2) { if (!ctx.stopped) ctx.errors.push(msg_(e2)); }
    }
    if (!ctx.stopped) { // 心跳時收到「請停」就不再碰排程
      const sent = ctx.errors.length;
      try { addRuntime_(ctx); } catch (e3) { ctx.errors.push('記今天的用量、換排程時出錯：' + msg_(e3)); }
      // 心跳已經送過：換排程沒成功的錯不准吞掉，留到下一輪的心跳送
      try { carryErrors_(ctx, ctx.errors.slice(sent)); } catch (e5) { /* 留不下來：下一輪換排程會再試、再記一次 */ }
    }
    lock.releaseLock();
  }
}

/** 記每段花多久（毫秒）；同一段跑兩次就加起來 */
function timed_(ctx, key, fn) {
  const t = Date.now();
  try { fn(); } finally { ctx.timing[key] = (ctx.timing[key] || 0) + (Date.now() - t); }
}

/** 這一輪每段的時間存起來：心跳送這一輪的，回報／現況送上一輪的（伺服器記在 last_report，看得到時間花在哪） */
function saveTiming_(ctx) {
  const t = { at: new Date(ctx.t0).toISOString(), total: Date.now() - ctx.t0 };
  ['pull', 'commands', 'scan', 'changes', 'thumbs', 'server'].forEach(function (k) { t[k] = ctx.timing[k] || 0; });
  ctx.props.setProperty('timing', JSON.stringify(t));
  return t;
}

function lastRound_(ctx) {
  try { return JSON.parse(ctx.props.getProperty('timing') || 'null'); } catch (e) { return null; }
}

function newCtx_() {
  const props = PropertiesService.getScriptProperties();
  const ctx = {
    props: props,
    cache: CacheService.getScriptCache(),
    t0: Date.now(),
    errors: [],
    timing: {},
    stopped: false,
    scanBackoff: false,
    deadline: Infinity,
    sites: [],
    rootIds: {},
    gen: Number(props.getProperty('cacheGen') || 0),
  };
  loadSites_(ctx);
  return ctx;
}

/** 名字以 . 開頭（.tmp.driveupload、.DS_Store）：一律略過 */
function isDot_(name) { return String(name || '').charAt(0) === '.'; }

function timeUp_(ctx) { return Date.now() - ctx.t0 > RUN_BUDGET_MS || Date.now() > ctx.deadline; }

/** 「這段時間到」：不是錯，下一輪接著做 */
function timeUpErr_() { const e = new Error('這段時間到，下一輪接著做'); e.soft = true; return e; }

function msg_(e) { return String((e && e.message) || e).slice(0, 300); }

// ─────────────── 通關碼 ───────────────

function passcode_() {
  const typed = String(PASSCODE || '').trim();
  const props = PropertiesService.getScriptProperties();
  if (typed && typed.indexOf('請貼上') !== 0) {
    if (props.getProperty('passcode') !== typed) props.setProperty('passcode', typed);
    return typed;
  }
  const saved = props.getProperty('passcode');
  if (saved) return saved;
  throw new Error('這支小程式沒有通關碼：請到 CheckCheck 設定頁按「自動安裝」重新裝一次');
}

// ─────────────── 時間與排程 ───────────────

function taipeiDay_() { return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd'); }
function taipeiHour_() { return Number(Utilities.formatDate(new Date(), 'Asia/Taipei', 'H')); }

function hasTrigger_(handler) {
  return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === handler; });
}

/**
 * 換主要排程的間隔（這是排程，不是檔案）。一定「先建新的、確定建起來了，才刪舊的」：
 *   建失敗或沒建起來 → 舊的留著（照舊的間隔繼續跑）、錯記進 ctx.errors、回 false（下一輪再試）。
 *   只刪 syncOnce 的排程，而且不刪剛建的那個；備用排程不動。
 */
function setTrigger_(ctx, minutes) {
  const what = '換排程（改成每 ' + minutes + ' 分鐘）';
  let made = null;
  try {
    made = ScriptApp.newTrigger(MAIN_HANDLER).timeBased().everyMinutes(minutes).create();
  } catch (e) {
    ctx.errors.push(what + '沒成功，原本的排程留著：' + msg_(e));
    return false;
  }
  const madeId = made && made.getUniqueId ? made.getUniqueId() : null;
  const mine = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'syncOnce'; });
  if (!madeId || !mine.some(function (t) { return t.getUniqueId() === madeId; })) {
    ctx.errors.push(what + '沒建起來，原本的排程留著');
    return false;
  }
  mine.forEach(function (t) {
    if (t.getUniqueId() === madeId) return;
    try { ScriptApp.deleteTrigger(t); } catch (e) { ctx.errors.push('舊的排程刪不掉（新舊會一起跑一陣子）：' + msg_(e)); }
  });
  ctx.props.setProperty('interval', String(minutes));
  return true;
}

/** 台北換日：今天的用量歸零；5 分鐘一次只為了當天用量，今天還沒用超過就換回 1 分鐘（換失敗下一輪再試） */
function rollDay_(ctx) {
  const today = taipeiDay_();
  if (ctx.props.getProperty('day') !== today) {
    ctx.props.setProperty('day', today);
    ctx.props.setProperty('rt_ms', '0');
  }
  if (ctx.props.getProperty('interval') === '5' && Number(ctx.props.getProperty('rt_ms') || 0) <= DAY_LIMIT_MS) setTrigger_(ctx, 1);
}

/** 記今天的用量；超過上限換 5 分鐘一次（換失敗：錯在 ctx.errors，下一輪再試） */
function addRuntime_(ctx) {
  const total = Number(ctx.props.getProperty('rt_ms') || 0) + (Date.now() - ctx.t0);
  ctx.props.setProperty('rt_ms', String(total));
  if (total > DAY_LIMIT_MS && ctx.props.getProperty('interval') !== '5') setTrigger_(ctx, 5);
}

/**
 * 備用排程（watchdog，每天一次）在不在：不在就裝。setup 一定看（force）；每輪最多一小時看一次
 * （舊版換成這版時沒人按 setup，靠這裡裝上）。按過 stopSync 就不裝。裝不上：錯記進 ctx.errors、一小時後再試。
 */
function ensureWatchdog_(ctx, force) {
  if (ctx.props.getProperty('stopped') === '1') return;
  const last = Number(ctx.props.getProperty('wdAt') || 0);
  if (!force && Date.now() - last < WATCHDOG_CHECK_MS) return;
  ctx.props.setProperty('wdAt', String(Date.now()));
  if (hasTrigger_(WATCHDOG_HANDLER)) return;
  try {
    ScriptApp.newTrigger(WATCHDOG_HANDLER).timeBased().everyDays(1).atHour(WATCHDOG_HOUR).create();
  } catch (e) {
    ctx.errors.push('備用排程裝不上，一小時後再試：' + msg_(e));
  }
}

/**
 * 心跳送完才出的錯：存起來，下一輪 syncOnce 開頭拿回來（有錯就馬上送心跳）；
 * 心跳送成功（heartbeat_）才清掉，送不出去就留著再送。
 */
function carryErrors_(ctx, list) {
  if (!list || !list.length) return;
  ctx.props.setProperty('carryErr', JSON.stringify(carried_(ctx).concat(list.map(String)).slice(-CARRY_MAX)));
}

function carried_(ctx) {
  try {
    const v = JSON.parse(ctx.props.getProperty('carryErr') || '[]');
    return Array.isArray(v) ? v.map(function (m) { return String(m).slice(0, 300); }) : [];
  } catch (e) {
    return []; // 壞掉的就丟掉
  }
}

function loadCarried_(ctx) {
  carried_(ctx).forEach(function (m) { ctx.errors.push(m); });
}

// ─────────────── 案場清單與初次設定 ───────────────

function loadSites_(ctx) {
  let sites = [];
  try { sites = JSON.parse(ctx.props.getProperty('sites') || '[]'); } catch (e) { sites = []; }
  ctx.sites = sites;
  ctx.rootIds = {};
  sites.forEach(function (s) { ctx.rootIds[s.rootId] = s.siteId; });
}

/** 收到新的案場清單：新案場整棵掃、不見的案場清掉它的掃描工作 */
function applySites_(ctx, sites) {
  const oldRoots = ctx.rootIds;
  ctx.sites = sites;
  ctx.rootIds = {};
  sites.forEach(function (s) { ctx.rootIds[s.rootId] = s.siteId; });
  ctx.props.setProperty('sites', JSON.stringify(sites.map(function (s) {
    return { siteId: s.siteId, name: s.name, rootId: s.rootId };
  })));
  sites.forEach(function (s) { if (!oldRoots[s.rootId]) enqueueScan_(ctx, s.rootId, s.rootId); });
  Object.keys(oldRoots).forEach(function (r) { if (!ctx.rootIds[r]) dropJobsOfRoot_(ctx, r); });
}

function registerSites_(ctx) {
  const res = post_('register', { email: Session.getEffectiveUser().getEmail(), version: VERSION });
  if (res.code !== 200 || !res.json || !res.json.sites) {
    throw new Error('CheckCheck 登記沒成功（' + res.code + '）：' + String((res.json && res.json.error) || '').slice(0, 200));
  }
  applySites_(ctx, res.json.sites);
}

function ensureSetup_(ctx) {
  if (!ctx.props.getProperty('cursor')) {
    ctx.props.setProperty('cursor', drive_('changes/startPageToken', { fields: 'startPageToken' }).startPageToken);
  }
  if (!ctx.props.getProperty('sites')) registerSites_(ctx);
  ensureWatchdog_(ctx, false);
}

/** 每天台北 03:00 後第一輪：每個案場整棵掃一次 */
function dailyScan_(ctx) {
  const today = taipeiDay_();
  if (taipeiHour_() < 3 || ctx.props.getProperty('lastFull') === today) return;
  ctx.sites.forEach(function (s) { enqueueScan_(ctx, s.rootId, s.rootId); });
  ctx.props.setProperty('lastFull', today);
}

// ─────────────── 心跳 ───────────────

function heartbeat_(ctx) {
  const last = Number(ctx.props.getProperty('hbAt') || 0);
  const due = Date.now() - last >= HEARTBEAT_MS - 15000;
  if (!ctx.errors.length && !due) return;
  ctx.props.setProperty('hbAt', String(Date.now()));
  const res = post_('heartbeat', {
    version: VERSION,
    runtimeTodayMs: Number(ctx.props.getProperty('rt_ms') || 0) + (Date.now() - ctx.t0),
    interval: Number(ctx.props.getProperty('interval') || 1),
    errors: ctx.errors.slice(0, 5),
    lastRound: lastRound_(ctx),
  });
  if (res.code === 200) ctx.props.deleteProperty('carryErr'); // 留著的錯送到了
  if (res.code === 200 && res.json && res.json.sites) applySites_(ctx, res.json.sites);
  else if (res.code !== 200) ctx.errors.push('心跳沒成功（' + res.code + '）');
}

// ═══════════════════════════ 第一段：看變動 ═══════════════════════════

function stepChanges_(ctx, end) {
  ctx.deadline = end;
  try {
    readChanges_(ctx);
  } catch (e) {
    if (!e.soft) throw e; // 時間到：這頁下一輪重看（資料夾歸屬已經記進快取，下一輪很快）
  } finally {
    ctx.deadline = Infinity;
  }
}

function readChanges_(ctx) {
  let token = ctx.props.getProperty('cursor');
  let pages = 0;
  while (token && pages < CHANGE_PAGES_PER_RUN && !timeUp_(ctx)) {
    let page;
    try {
      page = drive_('changes', {
        pageToken: token,
        pageSize: 1000,
        includeRemoved: true,
        spaces: 'drive',
        fields: CHANGE_FIELDS,
      });
    } catch (e) {
      if (e.status === 400 || e.status === 404 || e.status === 410) { // 書籤失效：重拿、全部重掃
        ctx.props.setProperty('cursor', drive_('changes/startPageToken', { fields: 'startPageToken' }).startPageToken);
        ctx.sites.forEach(function (s) { enqueueScan_(ctx, s.rootId, s.rootId); });
        ctx.errors.push('書籤失效，已重拿並排全掃');
        return;
      }
      throw e;
    }
    const out = buildChanges_(ctx, page.changes || []);
    for (let i = 0; i < out.length; i += REPORT_CHUNK) {
      const res = post_('report', { version: VERSION, changes: out.slice(i, i + REPORT_CHUNK), lastRound: lastRound_(ctx) });
      if (res.code !== 200) throw new Error('CheckCheck 收不下回報（' + res.code + '），書籤不動、下一輪重送');
      const rescan = (res.json && res.json.rescan) || [];
      for (let k = 0; k < rescan.length; k++) queueRescan_(ctx, rescan[k]);
      queueThumbs_(ctx, res.json && res.json.thumbWanted);
    }
    const next = page.nextPageToken || page.newStartPageToken;
    if (next && next !== token) ctx.props.setProperty('cursor', next); // 伺服器都收下了才推書籤
    if (!page.nextPageToken) return;
    token = next;
    pages++;
  }
}

function slim_(f, time, rootId) {
  return {
    id: f.id,
    time: time || null,
    removed: false,
    name: f.name,
    mimeType: f.mimeType,
    parents: f.parents || [],
    trashed: !!f.trashed,
    md5: f.md5Checksum || null,
    size: f.size !== undefined && f.size !== null ? Number(f.size) : null,
    modifiedTime: f.modifiedTime || null,
    rootId: rootId,
  };
}

/** 案場外（或 _ 開頭資料夾底下）：只送編號，不送名字 */
function idOnly_(id, time, removed) {
  return { id: id, time: time || null, removed: !!removed, rootId: null };
}

function buildChanges_(ctx, changes) {
  const out = [];
  for (let i = 0; i < changes.length; i++) {
    if (timeUp_(ctx)) throw timeUpErr_();
    const ch = changes[i];
    const f = ch.file;
    if (ch.removed || !f) { out.push(idOnly_(ch.fileId, ch.time, true)); continue; }
    if (ctx.rootIds[f.id]) { out.push(slim_(f, ch.time, f.id)); continue; }
    const parent = f.parents && f.parents[0];
    if (!parent) { out.push(idOnly_(f.id, ch.time, false)); continue; }
    const up = resolveFolder_(ctx, parent, 0);
    let hidden = up.kind !== 'R' || isDot_(f.name);
    if (f.mimeType === FOLDER_MIME) {
      const own = ownKind_(f, parent, up);
      noteFolderChange_(ctx, f, parent, own);
      hidden = own.kind !== 'R';
    }
    out.push(hidden ? idOnly_(f.id, ch.time, false) : slim_(f, ch.time, up.rootId));
  }
  return out;
}

// ─────────────── 資料夾 → 案場（快取） ───────────────

function ck_(ctx, id) { return 'p' + ctx.gen + ':' + id; }
function enc_(res, parent) { return res.kind + '|' + (res.rootId || '') + '|' + parent; }
function dec_(s) {
  const a = String(s).split('|');
  return { kind: a[0], rootId: a[1] || null };
}

/** 這個資料夾自己算哪一類：R 案場內、U 案場根底下 _ 開頭或任何層 . 開頭（含底下整棵）、X 案場外 */
function ownKind_(f, parent, up) {
  if (up.kind !== 'R') return { kind: up.kind, rootId: up.rootId || null, partial: up.partial };
  if (parent === up.rootId && String(f.name || '').charAt(0) === '_') return { kind: 'U', rootId: up.rootId };
  if (isDot_(f.name)) return { kind: 'U', rootId: up.rootId }; // . 開頭的資料夾（含底下整棵）
  return { kind: 'R', rootId: up.rootId };
}

/** 已知的資料夾被搬走、改成 _ 開頭、丟垃圾桶：它底下的快取全部作廢（換一代） */
function noteFolderChange_(ctx, f, parent, own) {
  const old = ctx.cache.get(ck_(ctx, f.id));
  if (old && (old !== enc_(own, parent) || f.trashed)) {
    ctx.gen++;
    ctx.props.setProperty('cacheGen', String(ctx.gen));
  }
  if (!own.partial) ctx.cache.put(ck_(ctx, f.id), enc_(own, parent), CACHE_TTL);
}

function resolveFolder_(ctx, fid, depth) {
  if (ctx.rootIds[fid]) return { kind: 'R', rootId: fid };
  const hit = ctx.cache.get(ck_(ctx, fid));
  if (hit) return dec_(hit);
  if (depth >= MAX_DEPTH) return { kind: 'X', rootId: null, partial: true };
  let f;
  try {
    f = drive_('files/' + encodeURIComponent(fid), { fields: 'id,name,parents,trashed' });
  } catch (e) {
    if (e.status === 404 || e.status === 403) {
      ctx.cache.put(ck_(ctx, fid), enc_({ kind: 'X', rootId: null }, ''), CACHE_TTL);
      return { kind: 'X', rootId: null };
    }
    throw e;
  }
  const parent = f.parents && f.parents[0];
  let res;
  if (!parent) res = { kind: 'X', rootId: null };
  else res = ownKind_(f, parent, resolveFolder_(ctx, parent, depth + 1));
  if (!res.partial) ctx.cache.put(ck_(ctx, fid), enc_(res, parent || ''), CACHE_TTL);
  return res;
}

// ═══════════════════════════ 第二段：整棵掃（現況重新對一次） ═══════════════════════════

function getJobs_(ctx) {
  try { return JSON.parse(ctx.props.getProperty('jobs') || '[]'); } catch (e) { return []; }
}
function saveJobs_(ctx, jobs) { ctx.props.setProperty('jobs', JSON.stringify(jobs)); }

function enqueueScan_(ctx, rootId, subtreeId) {
  const jobs = getJobs_(ctx);
  for (let i = 0; i < jobs.length; i++) if (jobs[i].subtreeId === subtreeId) return;
  const scanId = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
  bigSet_(ctx.props, 'pend_' + scanId, subtreeId);
  jobs.push({ rootId: rootId, subtreeId: subtreeId, scanId: scanId, at: new Date().toISOString() }); // at＝開始掃的時間，伺服器用它判斷「掃描開始後才動的別誤標」
  saveJobs_(ctx, jobs);
}

function dropJob_(ctx, job) {
  bigDel_(ctx.props, 'pend_' + job.scanId);
  saveJobs_(ctx, getJobs_(ctx).filter(function (j) { return j.scanId !== job.scanId; }));
}

function dropJobsOfRoot_(ctx, rootId) {
  getJobs_(ctx).filter(function (j) { return j.rootId === rootId; }).forEach(function (j) { dropJob_(ctx, j); });
}

/**
 * 整棵掃排到最前面（伺服器說「現在整棵掃」、或自我修復請整棵重掃）：
 * 同案場零碎的子樹掃描拿掉（整棵掃會蓋過它們），已經在掃的整棵掃保留進度、只是挪到最前面。
 */
function prioritizeFullScan_(ctx, rootId) {
  if (!ctx.rootIds[rootId]) return;
  getJobs_(ctx).forEach(function (j) { if (j.rootId === rootId && j.subtreeId !== rootId) dropJob_(ctx, j); });
  enqueueScan_(ctx, rootId, rootId);
  const jobs = getJobs_(ctx);
  const mine = jobs.filter(function (j) { return j.subtreeId === rootId; });
  saveJobs_(ctx, mine.concat(jobs.filter(function (j) { return j.subtreeId !== rootId; })));
}

/** 伺服器說「這個資料夾我沒見過」：找出它屬於哪個案場，下一輪掃那棵（案場根＝整棵掃，排最前面） */
function queueRescan_(ctx, folderId) {
  if (ctx.rootIds[folderId]) { prioritizeFullScan_(ctx, folderId); return; }
  const res = resolveFolder_(ctx, folderId, 0);
  if (res.kind === 'R' && res.rootId) enqueueScan_(ctx, res.rootId, folderId);
}

/**
 * 整棵掃：待掃清單是「一層一層」排的（新找到的資料夾接在後面），一次拿最多
 * FOLDERS_PER_QUERY × QUERIES_PER_FETCH 個，切成每段 FOLDERS_PER_QUERY 個、用 fetchAll 一起查。
 * 沒有「一輪幾批」的上限，只看時間（end）。
 * 某一段查詢失敗（429、500…）：那一段的資料夾留在待掃清單最前面，這輪先停、下一輪重來；
 *   只有全部資料夾都查成功才送 done，伺服器才會把「沒出現的」標不在——所以查失敗不會誤標。
 * 待掃清單只在這批的現況都被伺服器收下之後才更新（中途被砍也不會漏）。
 */
function stepScan_(ctx, end) {
  while (!ctx.scanBackoff && Date.now() < end && !timeUp_(ctx)) {
    const jobs = getJobs_(ctx);
    if (!jobs.length) return;
    const job = jobs[0];
    if (!ctx.rootIds[job.rootId]) { dropJob_(ctx, job); continue; }
    const pending = bigGet_(ctx.props, 'pend_' + job.scanId).split(',').filter(Boolean);
    const group = pending.slice(0, FOLDERS_PER_QUERY * QUERIES_PER_FETCH);
    const rest = pending.slice(group.length);
    const got = group.length ? listMany_(group) : { files: [], failed: [], codes: [] };
    const items = [];
    const newFolders = [];
    got.files.forEach(function (f) {
      if (isDot_(f.name)) return; // . 開頭：不送、資料夾也不往下掃
      const parent = (f.parents && f.parents[0]) || '';
      if (f.mimeType === FOLDER_MIME) {
        if (parent === job.rootId && String(f.name || '').charAt(0) === '_') return; // _ 開頭：整棵不送
        newFolders.push(f.id);
        ctx.cache.put(ck_(ctx, f.id), enc_({ kind: 'R', rootId: job.rootId }, parent), CACHE_TTL);
      }
      items.push(slim_(f, null, job.rootId));
    });
    const nextPending = got.failed.concat(rest, newFolders);
    const done = nextPending.length === 0;
    if (items.length || done) sendSnapshot_(ctx, job, items, done);
    if (done) dropJob_(ctx, job);
    else bigSet_(ctx.props, 'pend_' + job.scanId, nextPending.join(','));
    if (got.failed.length) {
      ctx.scanBackoff = true; // Google 叫我們慢一點（429）或暫時壞掉（5xx）：這輪不再掃，下一輪重來
      ctx.errors.push('掃資料夾時雲端硬碟回 ' + got.codes.join('/') + '，' + got.failed.length + ' 個資料夾下一輪重查');
      return;
    }
  }
}

function sendSnapshot_(ctx, job, items, done) {
  let sent = 0;
  do {
    const chunk = items.slice(sent, sent + SNAPSHOT_CHUNK);
    sent += SNAPSHOT_CHUNK;
    const last = sent >= items.length;
    const res = post_('snapshot', {
      version: VERSION,
      rootId: job.rootId,
      subtreeId: job.subtreeId,
      scanId: job.scanId,
      scannedAt: job.at,
      items: chunk,
      done: done && last,
      lastRound: lastRound_(ctx),
    });
    if (res.code !== 200) throw new Error('CheckCheck 收不下現況（' + res.code + '），下一輪重送這一批');
    queueThumbs_(ctx, res.json && res.json.thumbWanted);
  } while (sent < items.length);
}

/** 查「這幾個資料夾底下有什麼」的網址（一般 files.list；只用 GET） */
function listUrl_(folderIds, pageToken) {
  const q = '(' + folderIds.map(function (id) { return "'" + id + "' in parents"; }).join(' or ') + ') and trashed=false';
  return driveUrl_('files', {
    q: q,
    pageSize: 1000,
    spaces: 'drive',
    pageToken: pageToken || undefined,
    fields: 'nextPageToken,files(' + FILE_FIELDS + ')',
  });
}

/** 切段：每段最多 FOLDERS_PER_QUERY 個，而且網址不超過 URL_MAX */
function chunkFolders_(folderIds) {
  const out = [];
  let cur = [];
  folderIds.forEach(function (id) {
    if (cur.length && (cur.length >= FOLDERS_PER_QUERY || listUrl_(cur.concat([id]), null).length > URL_MAX)) {
      out.push(cur);
      cur = [];
    }
    cur.push(id);
  });
  if (cur.length) out.push(cur);
  return out;
}

/**
 * 一次查很多個資料夾底下的東西：切段、每 QUERIES_PER_FETCH 段用 fetchAll 一起送；有下一頁的接著查。
 * 下一頁的網址（多帶 pageToken）超過上限 → 這段對半切重查。
 * 回 { files, failed: 這次沒查成功的資料夾, codes: 失敗的狀態碼 }；失敗那段查到一半的結果整段丟掉。
 */
function listMany_(folderIds) {
  let queue = chunkFolders_(folderIds).map(function (ids) { return { ids: ids, token: null, files: [] }; });
  const files = [];
  const failed = [];
  const codes = [];
  while (queue.length) {
    const next = [];
    for (let i = 0; i < queue.length; i += QUERIES_PER_FETCH) {
      const part = queue.slice(i, i + QUERIES_PER_FETCH);
      const resps = UrlFetchApp.fetchAll(part.map(function (t) {
        return {
          url: listUrl_(t.ids, t.token),
          method: 'get',
          headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true,
        };
      }));
      part.forEach(function (t, k) {
        const r = resps[k];
        const code = r ? r.getResponseCode() : 0;
        let body = null;
        if (code > 0 && code < 300) {
          try { body = JSON.parse(r.getContentText() || '{}'); } catch (e) { body = null; }
        }
        if (!body) {
          for (let x = 0; x < t.ids.length; x++) failed.push(t.ids[x]);
          if (codes.indexOf(code) < 0) codes.push(code);
          return;
        }
        const have = t.files.concat(body.files || []);
        if (!body.nextPageToken) { for (let x = 0; x < have.length; x++) files.push(have[x]); return; }
        if (listUrl_(t.ids, body.nextPageToken).length <= URL_MAX) {
          next.push({ ids: t.ids, token: body.nextPageToken, files: have });
        } else if (t.ids.length > 1) {
          const h = Math.ceil(t.ids.length / 2);
          next.push({ ids: t.ids.slice(0, h), token: null, files: [] }, { ids: t.ids.slice(h), token: null, files: [] });
        } else {
          failed.push(t.ids[0]);
          if (codes.indexOf('url') < 0) codes.push('url');
        }
      });
    }
    queue = next;
  }
  return { files: files, failed: failed, codes: codes };
}

// ─────────────── 指令碼屬性放長字串（一個值上限 9KB，這裡切成 8000 字一段） ───────────────

function bigSet_(props, key, str) {
  const n = Math.max(1, Math.ceil(str.length / 8000));
  for (let i = 0; i < n; i++) props.setProperty(key + '#' + i, str.slice(i * 8000, (i + 1) * 8000));
  const old = Number(props.getProperty(key + '#n') || 0);
  for (let j = n; j < old; j++) props.deleteProperty(key + '#' + j);
  props.setProperty(key + '#n', String(n));
}
function bigGet_(props, key) {
  const n = Number(props.getProperty(key + '#n') || 0);
  let s = '';
  for (let i = 0; i < n; i++) s += props.getProperty(key + '#' + i) || '';
  return s;
}
function bigDel_(props, key) {
  const n = Number(props.getProperty(key + '#n') || 0);
  for (let i = 0; i < n; i++) props.deleteProperty(key + '#' + i);
  props.deleteProperty(key + '#n');
}

// ═══════════════════════════ 第三段：拿指令、動手 ═══════════════════════════

/**
 * 向 CheckCheck 拿指令（一次最多 20 個），一個一個「先查前提、再動手」，最後把結果回報。
 * 沒做完就時間到的指令不回報：CheckCheck 的租約到期後會重發，重做時會先查前提、找記號，不會做兩次。
 */
function pullAndRun_(ctx) {
  if (timeUp_(ctx)) return;
  // transfers＝這一輪做得了幾個傳檔／放檔（舊版不帶，CheckCheck 就不發這兩種）
  const res = post_('pull', { version: VERSION, max: MAX_ACTIONS, transfers: TRANSFERS_PER_RUN });
  if (res.code === 400 || res.code === 404) return; // 伺服器還沒升級到 W2 協定：這段先安靜跳過
  if (res.code !== 200) { ctx.errors.push('拿指令沒成功（' + res.code + '）'); return; }
  // 使用者按了「立即同步」：這幾個案場這一輪就整棵掃（排最前面）
  const full = (res.json && res.json.fullScanRoots) || [];
  for (let f = 0; f < full.length; f++) prioritizeFullScan_(ctx, String(full[f]));
  const t = Date.now();
  try { runCommands_(ctx, (res.json && res.json.commands) || []); } finally { ctx.timing.commands = (ctx.timing.commands || 0) + (Date.now() - t); }
}

function runCommands_(ctx, cmds) {
  const results = [];
  const t0 = Date.now();
  for (let i = 0; i < cmds.length && i < MAX_ACTIONS; i++) {
    if (timeUp_(ctx)) break; // 還沒開始做的不回報
    const cmd = normCmd_(cmds[i]);
    const transfer = cmd.kind === 'upload' || cmd.kind === 'put';
    if (transfer && Date.now() - t0 > TRANSFER_BUDGET_MS) continue; // 傳檔這段時間到：沒開始的不回報，租約到期後重發
    results.push(cmd.kind === 'upload' ? runUpload_(ctx, cmd) : runCommand_(ctx, cmd));
  }
  if (!results.length) return;
  const ack = post_('ack', { version: VERSION, results: results });
  if (ack.code !== 200) {
    // 不重試：CheckCheck 沒收到 → 租約到期會重發；重發時查前提會看到「已是目標樣子」，記 done，不會多做一次
    ctx.errors.push('回報指令結果沒成功（' + ack.code + '），下一輪重發時會直接對帳');
  }
}

function normCmd_(c) {
  const x = c || {};
  return {
    id: String(x.id || ''),
    kind: String(x.kind || ''),
    fileId: x.fileId || x.file_id || '',
    expect: x.expect || {},
    targetParentId: x.targetParentId || x.target_parent_id || '',
    newName: x.newName || x.new_name || '',
    url: String(x.url || ''),
    mime: String(x.mime || ''),
    exportMime: x.exportMime ? String(x.exportMime) : '',
    maxBytes: Number(x.maxBytes) > 0 ? Math.min(Number(x.maxBytes), TRANSFER_MAX_BYTES) : TRANSFER_MAX_BYTES,
    contentMd5: x.contentMd5 ? String(x.contentMd5) : '',
  };
}

function runCommand_(ctx, cmd) {
  let out;
  try {
    const pc = precheck_(ctx, cmd);
    if (pc.verdict === 'done') out = { status: 'done', newId: pc.newId || undefined };
    else if (pc.verdict === 'skipped') out = { status: 'skipped', error: pc.error };
    else if (pc.verdict === 'failed') out = { status: 'failed', error: pc.error };
    else {
      const content = cmd.kind === 'put' ? storageGet_(cmd.url) : null; // 放檔：先從 CheckCheck 的檔案庫拿那份 Word
      const w = driveWrite_(ctx, cmd, cmd.kind, pc.file, content);
      out = { status: 'done', http: 200 };
      if (cmd.kind !== 'move' && cmd.kind !== 'rename') out.newId = w && w.id;
      if (cmd.kind === 'move' && pc.file && pc.file.mimeType === FOLDER_MIME) { // 資料夾搬了：它底下的「屬於哪個案場」快取作廢
        ctx.gen++;
        ctx.props.setProperty('cacheGen', String(ctx.gen));
      }
    }
  } catch (e) {
    out = { status: 'failed', http: e.status || 0, error: msg_(e) };
  }
  out.id = cmd.id;
  return out;
}

function sameSet_(a, b) {
  const x = (a || []).slice().sort().join(',');
  const y = (b || []).slice().sort().join(',');
  return x === y;
}

/** 這個資料夾在不在我知道的案場裡（案場根本身、案場內、案場內 _ 或 . 開頭的資料夾都算） */
function inSite_(ctx, folderId) {
  if (!folderId) return false;
  if (ctx.rootIds[folderId]) return true;
  const r = resolveFolder_(ctx, folderId, 0);
  return (r.kind === 'R' || r.kind === 'U') && !!r.rootId;
}

function getFile_(id) {
  try {
    return drive_('files/' + encodeURIComponent(id), { fields: 'id,name,mimeType,parents,trashed,appProperties,md5Checksum,size,modifiedTime' });
  } catch (e) {
    if (e.status === 404 || e.status === 403) return null;
    throw e;
  }
}

/** 之前做過一半：目標夾裡找有沒有帶這筆指令記號的東西 */
function findByCmd_(parentId, cmdId) {
  const q = "'" + parentId + "' in parents and appProperties has { key='cc_cmd' and value='" + cmdId + "' } and trashed=false";
  const page = drive_('files', { q: q, pageSize: 10, spaces: 'drive', fields: 'files(id)' });
  return (page.files && page.files[0]) || null;
}

/**
 * 動手前一定要過的關（唯讀）。回：
 *   {verdict:'go', file}     可以動手
 *   {verdict:'done', newId?} 已經是目標樣子（或先前做過了）
 *   {verdict:'skipped', error:'precondition_changed'}  檔案被搬走／改名／丟垃圾桶／不見了：不動
 *   {verdict:'failed', error}  不准做（案場外、指令壞掉）
 * 只有回 go 才會放行 driveWrite_。
 */
function precheck_(ctx, cmd) {
  ctx.checked = ctx.checked || {};
  ctx.checked[cmd.id] = false;
  const kind = cmd.kind;
  if (CMD_KINDS.indexOf(kind) < 0) return { verdict: 'failed', error: 'unknown_kind' };
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cmd.id)) return { verdict: 'failed', error: 'bad_id' };
  const target = cmd.targetParentId;
  const putNew = kind === 'put' && !cmd.fileId;
  if (kind === 'put' && (!STORAGE_URL_RE.test(cmd.url) || !cmd.newName)) return { verdict: 'failed', error: 'no_url' };
  if (kind === 'rename') {
    if (!cmd.newName) return { verdict: 'failed', error: 'no_name' };
  } else {
    if (!target || String(target).indexOf('cmd:') === 0) return { verdict: 'failed', error: 'no_target' };
    if (!inSite_(ctx, target)) return { verdict: 'failed', error: 'outside_site' };
    if (kind === 'create_folder' && !cmd.newName) return { verdict: 'failed', error: 'no_name' };
  }
  if (kind === 'create_folder' || kind === 'copy' || kind === 'shortcut' || putNew) {
    const found = findByCmd_(target, cmd.id);
    if (found) return { verdict: 'done', newId: found.id };
  }
  if (kind !== 'rename') {
    const t = getFile_(target);
    if (!t || t.trashed) return { verdict: 'skipped', error: 'precondition_changed' };
  }
  if (kind === 'create_folder' || putNew) {
    ctx.checked[cmd.id] = true;
    return { verdict: 'go', file: null };
  }
  if (!cmd.fileId) return { verdict: 'failed', error: 'no_file' };
  if (ctx.rootIds[cmd.fileId]) return { verdict: 'failed', error: 'outside_site' }; // 案場根本身不准動
  const f = getFile_(cmd.fileId);
  if (!f || f.trashed) return { verdict: 'skipped', error: 'precondition_changed' };
  const parent = f.parents && f.parents[0];
  if (!parent || !inSite_(ctx, parent)) return { verdict: 'failed', error: 'outside_site' };
  if (kind === 'move' && f.parents.length === 1 && f.parents[0] === target) return { verdict: 'done' };
  if (kind === 'rename' && f.name === cmd.newName) return { verdict: 'done' };
  const ex = cmd.expect || {};
  if (ex.parents && !sameSet_(ex.parents, f.parents)) return { verdict: 'skipped', error: 'precondition_changed' };
  if (ex.name !== undefined && ex.name !== null && ex.name !== f.name) return { verdict: 'skipped', error: 'precondition_changed' };
  if (kind === 'put') {
    // 蓋檔：上一次放好了、回報沒送到＝已經是這一份；內容換過（你在 Word 改過）、是 Google 文件＝不蓋
    if (cmd.contentMd5 && f.md5Checksum === cmd.contentMd5) return { verdict: 'done', newId: f.id };
    if (!ex.md5 || ex.md5 !== f.md5Checksum || String(f.mimeType || '').indexOf('application/vnd.google-apps.') === 0) {
      return { verdict: 'skipped', error: 'precondition_changed' };
    }
  }
  ctx.checked[cmd.id] = true;
  return { verdict: 'go', file: f };
}

/**
 * 這支程式「唯一」可以寫雲端硬碟的地方，而且只有六種寫法：
 *   建資料夾、搬（改上層）、改名、複製（真的多一份）、建捷徑、放檔（簽核頁存的 Word：建新檔，或蓋 CheckCheck 自己做、沒被改過的那份）。
 * 沒有刪、沒有丟垃圾桶、沒有清垃圾桶、沒有改權限。沒先過 precheck_ 就寫會直接炸掉。
 */
function driveWrite_(ctx, cmd, kind, file, content) {
  if (!ctx.checked || ctx.checked[cmd.id] !== true) throw new Error('沒先查前提就想動手（程式錯誤）');
  ctx.checked[cmd.id] = false; // 查一次、寫一次
  let method;
  let path;
  let body;
  let base = DRIVE_API;
  let contentType = 'application/json';
  let payload = null;
  if (kind === 'create_folder') {
    method = 'post';
    path = 'files?fields=id,name,parents';
    body = { name: cmd.newName, mimeType: FOLDER_MIME, parents: [cmd.targetParentId], appProperties: { cc_cmd: cmd.id } };
  } else if (kind === 'move') {
    method = 'patch';
    path = 'files/' + encodeURIComponent(cmd.fileId) + '?fields=id,name,parents&addParents=' + encodeURIComponent(cmd.targetParentId) +
      '&removeParents=' + encodeURIComponent((file.parents || []).join(','));
    body = {};
  } else if (kind === 'rename') {
    method = 'patch';
    path = 'files/' + encodeURIComponent(cmd.fileId) + '?fields=id,name,parents';
    body = { name: cmd.newName };
  } else if (kind === 'copy') {
    method = 'post';
    path = 'files/' + encodeURIComponent(cmd.fileId) + '/copy?fields=id,name,parents';
    body = { parents: [cmd.targetParentId], appProperties: { cc_cmd: cmd.id } };
    if (cmd.newName) body.name = cmd.newName;
  } else if (kind === 'shortcut') {
    method = 'post';
    path = 'files?fields=id,name,parents';
    body = {
      name: cmd.newName || file.name,
      mimeType: SHORTCUT_MIME,
      parents: [cmd.targetParentId],
      shortcutDetails: { targetId: cmd.fileId },
      appProperties: { cc_cmd: cmd.id },
    };
  } else if (kind === 'put') {
    if (!content || !content.length) throw new Error('沒拿到要放的檔（程式錯誤）');
    base = DRIVE_UPLOAD;
    if (file) { // 蓋同一個檔（雲端硬碟留著舊版本）
      method = 'patch';
      path = 'files/' + encodeURIComponent(cmd.fileId) + '?uploadType=media&fields=id,name,parents,md5Checksum';
      contentType = cmd.mime || 'application/octet-stream';
      payload = content;
    } else { // 建新檔（帶指令記號，重做時找得到、不會放兩份）
      method = 'post';
      path = 'files?uploadType=multipart&fields=id,name,parents,md5Checksum';
      const boundary = 'cc' + String(cmd.id).replace(/[^A-Za-z0-9]/g, '');
      contentType = 'multipart/related; boundary=' + boundary;
      payload = multipart_(boundary, { name: cmd.newName, mimeType: cmd.mime, parents: [cmd.targetParentId], appProperties: { cc_cmd: cmd.id } }, cmd.mime, content);
    }
  } else {
    throw new Error('不支援的動作 ' + kind);
  }
  const res = UrlFetchApp.fetch(base + path, {
    method: method,
    contentType: contentType,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    payload: payload !== null ? payload : JSON.stringify(body),
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 300) {
    const err = new Error('雲端硬碟 ' + kind + ' 回 ' + code + '：' + String(text).slice(0, 200));
    err.status = code;
    throw err;
  }
  return text ? JSON.parse(text) : {};
}

/** 建新檔的那一包（說明＋內容；雲端硬碟的 multipart 上傳） */
function multipart_(boundary, meta, mime, bytes) {
  const head = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) +
    '\r\n--' + boundary + '\r\nContent-Type: ' + (mime || 'application/octet-stream') + '\r\n\r\n';
  const tail = '\r\n--' + boundary + '--';
  return Utilities.newBlob(head).getBytes().concat(bytes, Utilities.newBlob(tail).getBytes());
}

// ─────────────── 傳檔給簽核頁（只讀你的雲端硬碟） ───────────────

/**
 * upload：把一個檔的內容傳進 CheckCheck 的私有檔案庫（簽核頁要看的）。只讀雲端硬碟，不改它、不寫它。
 * 先查：檔還在、沒進垃圾桶、在案場裡、內容還是 CheckCheck 說的那一版（md5；Google 文件比修改時間）、不超過上限。
 * Google 文件、試算表匯出成 Word、Excel 再傳。
 */
function runUpload_(ctx, cmd) {
  let out;
  try {
    out = uploadOnce_(ctx, cmd);
  } catch (e) {
    out = { status: 'failed', http: e.status || 0, error: msg_(e) };
  }
  out.id = cmd.id;
  return out;
}

function uploadOnce_(ctx, cmd) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cmd.id)) return { status: 'failed', error: 'bad_id' };
  if (!cmd.fileId || !STORAGE_URL_RE.test(cmd.url)) return { status: 'failed', error: 'no_url' };
  if (ctx.rootIds[cmd.fileId]) return { status: 'failed', error: 'outside_site' };
  const f = getFile_(cmd.fileId);
  if (!f || f.trashed || f.mimeType === FOLDER_MIME) return { status: 'skipped', error: 'precondition_changed' };
  const parent = f.parents && f.parents[0];
  if (!parent || !inSite_(ctx, parent)) return { status: 'failed', error: 'outside_site' };
  const ex = cmd.expect || {};
  if (ex.md5 && ex.md5 !== f.md5Checksum) return { status: 'skipped', error: 'precondition_changed' };
  if (ex.modifiedTime && Date.parse(ex.modifiedTime) !== Date.parse(f.modifiedTime)) return { status: 'skipped', error: 'precondition_changed' };
  if (f.size !== undefined && f.size !== null && Number(f.size) > cmd.maxBytes) return { status: 'failed', error: 'too_big' };
  const id = encodeURIComponent(f.id);
  const bytes = cmd.exportMime ? drive_('files/' + id + '/export', { mimeType: cmd.exportMime }, true) : drive_('files/' + id, { alt: 'media' }, true);
  if (bytes.length > cmd.maxBytes) return { status: 'failed', error: 'too_big' };
  storagePut_(cmd.url, bytes, cmd.mime || 'application/octet-stream');
  return { status: 'done', http: 200 };
}

/** 傳進 CheckCheck 的檔案庫：只打 CheckCheck 給的限時網址，不帶你 Google 帳號的鑰匙 */
function storagePut_(url, bytes, mime) {
  if (!STORAGE_URL_RE.test(String(url || ''))) throw new Error('不是 CheckCheck 給的傳檔網址');
  const res = UrlFetchApp.fetch(url, { method: 'put', contentType: mime, headers: { 'x-upsert': 'true' }, payload: bytes, muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code >= 300) {
    const err = new Error('傳進 CheckCheck 回 ' + code + '：' + String(res.getContentText()).slice(0, 200));
    err.status = code;
    throw err;
  }
}

/** 從 CheckCheck 的檔案庫拿檔（簽核頁存的 Word）：只打 CheckCheck 給的限時網址，不帶你 Google 帳號的鑰匙 */
function storageGet_(url) {
  if (!STORAGE_URL_RE.test(String(url || ''))) throw new Error('不是 CheckCheck 給的拿檔網址');
  const res = UrlFetchApp.fetch(url, { method: 'get', muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code >= 300) {
    const err = new Error('從 CheckCheck 拿檔回 ' + code);
    err.status = code;
    throw err;
  }
  return res.getContent();
}

// ═══════════════════════════ 第四段：送縮圖 ═══════════════════════════

/** CheckCheck 說「這幾個檔我要縮圖」：記進待送清單（存指令碼屬性，跨輪不掉） */
function queueThumbs_(ctx, ids) {
  if (!ids || !ids.length) return;
  const cur = bigGet_(ctx.props, 'thumbq').split(',').filter(Boolean);
  const seen = {};
  cur.forEach(function (x) { seen[x] = true; });
  for (let i = 0; i < ids.length; i++) {
    const id = String(ids[i] || '');
    if (id && !seen[id] && cur.length < THUMB_QUEUE_MAX && /^[A-Za-z0-9_-]+$/.test(id)) { seen[id] = true; cur.push(id); }
  }
  saveThumbQ_(ctx, cur);
}

function saveThumbQ_(ctx, list) {
  if (list.length) bigSet_(ctx.props, 'thumbq', list.join(','));
  else bigDel_(ctx.props, 'thumbq');
}

/** 取一張縮圖；檔案不見、進垃圾桶、不在案場、沒縮圖 → null（這張放棄） */
function buildThumb_(ctx, id) {
  let f;
  try {
    f = drive_('files/' + encodeURIComponent(id), { fields: 'id,name,mimeType,parents,trashed,md5Checksum,modifiedTime,thumbnailLink' });
  } catch (e) {
    if (e.status === 404 || e.status === 403) return null;
    throw e;
  }
  if (!f || f.trashed || isDot_(f.name) || f.mimeType === FOLDER_MIME || !f.thumbnailLink) return null;
  const parent = f.parents && f.parents[0];
  const up = parent ? resolveFolder_(ctx, parent, 0) : { kind: 'X' };
  if (up.kind !== 'R') return null;
  const got = thumbBytes_(String(f.thumbnailLink).replace(/=s\d+$/, '=s256'));
  if (!got) return null;
  return { id: f.id, version: f.md5Checksum || f.modifiedTime || '', mime: got.mime || 'image/jpeg', b64: got.b64 };
}

/** 一輪最多 30 張、一包不超過 900KB（base64 字數）；伺服器沒收下的留到下一輪 */
function sendThumbs_(ctx) {
  const queue = bigGet_(ctx.props, 'thumbq').split(',').filter(Boolean);
  if (!queue.length) return;
  const take = queue.slice(0, THUMBS_PER_RUN);
  const rest = queue.slice(THUMBS_PER_RUN);
  const finished = {};
  let pack = [];
  let packIds = [];
  let size = 0;
  let stop = false;
  function flush() {
    if (!pack.length) return true;
    const res = post_('thumbs', { version: VERSION, items: pack });
    if (res.code !== 200) { ctx.errors.push('縮圖沒送成功（' + res.code + '），下一輪重送'); return false; }
    packIds.forEach(function (x) { finished[x] = true; });
    pack = [];
    packIds = [];
    size = 0;
    return true;
  }
  try {
    for (let i = 0; i < take.length && !stop; i++) {
      if (timeUp_(ctx)) break;
      const item = buildThumb_(ctx, take[i]);
      if (!item || item.b64.length > THUMB_PACK_MAX) { finished[take[i]] = true; continue; }
      if (size + item.b64.length > THUMB_PACK_MAX && !flush()) { stop = true; break; }
      pack.push(item);
      packIds.push(take[i]);
      size += item.b64.length;
    }
    if (!stop) flush();
  } catch (e) {
    ctx.errors.push(msg_(e));
  }
  saveThumbQ_(ctx, take.filter(function (x) { return !finished[x]; }).concat(rest));
}

/** 取縮圖圖檔（Google 縮圖網址，只讀） */
function thumbBytes_(link) {
  const res = UrlFetchApp.fetch(link, {
    method: 'get',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 300) return null;
  const h = (res.getHeaders && res.getHeaders()) || {};
  return { b64: Utilities.base64Encode(res.getContent()), mime: h['Content-Type'] || h['content-type'] || 'image/jpeg' };
}

// ═══════════════════════════ 連線 ═══════════════════════════

/** 自己帳號的雲端硬碟：這支只讀（只有 get）；寫入只在 driveWrite_ */
function driveUrl_(path, query) {
  const q = query
    ? '?' + Object.keys(query)
        .filter(function (k) { return query[k] !== undefined && query[k] !== null; })
        .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]); })
        .join('&')
    : '';
  return DRIVE_API + path + q;
}

/** 讀雲端硬碟（只有 get）；raw＝要檔的內容（位元組），不是 JSON */
function drive_(path, query, raw) {
  const res = UrlFetchApp.fetch(driveUrl_(path, query), {
    method: 'get',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  if (code >= 300) {
    const err = new Error('雲端硬碟 ' + path + ' 回 ' + code + '：' + String(res.getContentText()).slice(0, 200));
    err.status = code;
    throw err;
  }
  if (raw) return res.getContent();
  const text = res.getContentText();
  return text ? JSON.parse(text) : {};
}

/** 跟 CheckCheck 講話（帶通關碼）。回 {code, json}；連線本身失敗會丟錯 */
function post_(action, payload) {
  const t = Date.now();
  let res;
  try {
    res = UrlFetchApp.fetch(CHECKCHECK_URL + '/api/drive-watch', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + passcode_() },
      payload: JSON.stringify(Object.assign({ action: action }, payload || {})),
      muteHttpExceptions: true,
    });
  } finally {
    if (CURRENT_CTX) CURRENT_CTX.timing.server = (CURRENT_CTX.timing.server || 0) + (Date.now() - t);
  }
  let json = {};
  try { json = JSON.parse(res.getContentText() || '{}'); } catch (e) { json = {}; }
  const code = res.getResponseCode();
  // CheckCheck 說「這組通關碼已經換掉了，請停」（這個帳號已改裝新的小程式）：把自己的排程刪掉，不再跑
  if (code !== 200 && json && json.stop === true) stopBecauseRetired_();
  return { code: code, json: json };
}

/** 這一輪的 ctx（記時間用）；syncOnce 開始時設定 */
let CURRENT_CTX = null;

function stopBecauseRetired_() {
  stopSync();
  if (CURRENT_CTX) CURRENT_CTX.stopped = true;
  const e = new Error('CheckCheck 說這組通關碼已經換掉（帳號改裝了新的小程式），這支已自己停掉');
  e.stopped = true;
  throw e;
}
