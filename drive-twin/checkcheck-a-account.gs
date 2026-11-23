/**
 * CheckCheck — A 帳號小程式（兩份互保）
 * 版本 A7-20260928
 *
 * ── 這支程式是什麼 ─────────────────────────────────────────────
 * 裝在你的「A 帳號」（你自己的主帳號）裡，用 A 自己的身分做事。
 * CheckCheck 只拿到 B 帳號的授權，對 A 沒有任何權限。
 *
 * 一句話（老闆 2026-09-28 FOLDER01）：A 的案場資料夾＝正本（你電腦上同步的那個資料夾）、腦圖＝鏡子、B＝備份。
 *   A 的事件資料夾（和它底下的框資料夾）裡放的是真檔，打開就是檔，不是捷徑；B 那邊照舊是「原檔庫＋捷徑」（CheckCheck 內部用）。
 *   同一個檔放在兩件事件：第一個位置放真檔，其他位置放捷徑（指向 A 那份真檔）。
 *   就算 B 帳號整個沒了，A 一樣完整能用。
 *
 * ── 它做的事 ───────────────────────────────────────────────────
 *   檔案進來
 *     1. 從 CheckCheck 進來的（巡檢拍照、拖文件、LINE 備份）先進 B → 這支把真檔直接抄進 A 對應的事件／框資料夾
 *        （對照表照樣記「A 這份 ↔ B 原檔庫那一份」，改內容互相更新照舊）
 *        捷徑指到的檔不在案場資料夾裡（你從雲端硬碟挑進來的舊檔）→ 請 B 分享、把真檔抄到 A 那個位置
 *     2. 你直接丟進 A 事件資料夾的 → 這支把檔案遞給 B 的原檔庫（CheckCheck 記帳、放進那件事件、腦圖長框）；你丟的那份原地留著
 *     3. 你在 A 的事件資料夾裡自己開子資料夾 → 腦圖在那件事件長一個框（框名＝資料夾名）；丟進去的檔掛在那個框底下。
 *        改資料夾名＝框改名；在同一件裡搬＝框搬家；把資料夾丟垃圾桶＝不同步（腦圖框留著、下一輪從 B 補回 A）。
 *        在分類層或案場根開的資料夾不會變成事件（事件請在 CheckCheck 開），只照樣備份、CheckCheck 健康燈提醒。
 *   從舊版（A6：A 原檔庫放真檔、事件夾放捷徑）換上來：第一輪把真檔搬進它的事件／框資料夾、事件夾裡的舊捷徑搬進
 *   A 的「_已移除」（不刪），A 原檔庫留著空資料夾。每一輪最多做 4 分半，沒做完下一輪接著做（做過的不重做）。
 *   整理資料夾
 *     4. 在腦圖拖動或改名 → B 先搬 → 這支照著搬 A
 *     5. 你直接在 A 裡搬或改名 → 這支回報 CheckCheck → B 跟著搬；B 不肯（例如原檔庫的真檔不准搬）→ A 排回原樣
 *   改內容（老闆 2026-09-27：改一個字不准多一個檔）
 *     6. 在 B 改了內容 → 這支把 A 那份更新成新內容（同一個檔、不新增、不改名、不搬；舊內容留在版本紀錄）
 *     7. 你在 A 改了內容 → 這支開「更新上傳單」直接更新 B 那份（同一個檔），CheckCheck 總帳記一筆「新版本」
 *        對方那份在垃圾桶 → 不更新，帳本記一筆提醒
 *   刪除
 *     8. 在 CheckCheck 按刪除 → B 搬進「_已移除」→ 這支也把 A 那份搬進 A 的「_已移除」
 *     9. 有人在 A 刪掉 → B 那份還在 → 這支從 B 抄回來，帳本記一筆
 *    10. 有人登入 B 刪掉 → A 那份還在 → B 在垃圾桶的直接拿回來；真的不見了這支遞回給 B（接回原本那筆總帳），帳本記一筆
 *
 * ── 它「不會」做的事 ───────────────────────────────────────────
 *   不刪除、不丟垃圾桶、不清垃圾桶。整份程式碼沒有這些指令。
 *   （程式裡唯一有 delete 字樣的是 ScriptApp.deleteTrigger：換掉舊的「每 5 分鐘」排程，跟檔案無關。）
 *   只會做：建資料夾、抄檔案、建捷徑、搬檔案、改名、更新內容、寫帳本。
 *   遞給 B 失敗的（網路、CheckCheck 一時不通）記在「待重送」，下一輪再送（之後越等越久），不會漏掉；
 *   CheckCheck 明說不肯的（400／403／409）不重送，帳本記「要人工」。超過 45MB 的先看大小、不下載，記「太大、要人工」。
 *   蓋掉任何一邊的內容之前，先把「目前那一版」設成永久保留（版本紀錄滿了就照樣更新、帳本記一筆提醒）。換掉的舊東西一律搬進 A 的「_已移除」，不刪。
 *   只管「CC社區名」（跟 B 那邊同名，例如「CC台壽總圖」）這個資料夾裡面的東西，A 帳號裡其他檔案一律不碰。
 *
 * ── 帳本（A、B 帳號對照）─────────────────────────────────────
 *   A 帳號的「CC社區名」資料夾裡有一本試算表「CheckCheck 帳本_案場名」：
 *     「帳本」分頁：每一步做了什麼、幾點做的
 *     「A、B 帳號對照」分頁：每個檔在 A 的編號、在 B 的編號（捷徑另記指向 A 的哪一份）
 *
 * ── 怎麼裝（三步）───────────────────────────────────────────────
 *   1. 用 A 帳號打開 https://script.google.com → 新增專案 → 把這整份貼上 → 存檔
 *   2. 把下面 PASSCODE 換成 CheckCheck「設定總表 → Drive 分頁」給你的通關碼 → 存檔
 *   3. 上方下拉選 setup → 按「執行」→ 允許權限（權限是給你自己的 A 帳號，不是給 CheckCheck）
 *   之後每 5 分鐘自動跑一次。想看它做了什麼：打開帳本，或左邊「執行項目」。
 *
 * ── 怎麼換新版 ─────────────────────────────────────────────────
 *   打開原本的專案 → 整份換成新版 → 存檔。通關碼裝過一次就記住了，新版的 PASSCODE 不用再貼。
 *   （從 A5 換上來的第一次例外：A5 沒有記通關碼，要把舊版 PASSCODE 那串貼進新版的 PASSCODE。）
 *   存好後上方選 setup → 按「執行」一次（馬上跑一輪；不按也行，5 分鐘內排程會用新版跑）。
 *
 * ── 想停掉 ─────────────────────────────────────────────────────
 *   上方下拉選 stopSync → 執行。已經抄好的東西都留著。
 */

const CHECKCHECK_URL = 'https://checkcheck-now.vercel.app';
const PASSCODE = '請貼上CheckCheck設定頁給你的通關碼';

const VERSION = 'A7-20260928';
/** Google 每次最多給 6 分鐘，留 1 分半收尾 */
const BUDGET_MS = 4.5 * 60 * 1000;
/** 遞給 B 的單檔上限（Google 小程式一次最多送 50MB） */
const MAX_GIVE_BYTES = 45 * 1024 * 1024;
/** 每天做一次全面檢查：兩邊逐一點名 */
const FULL_CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
/** 保險絲：B 一次少掉超過這個比例，先停手、不跟 */
const FUSE_RATIO = 0.3;

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const RETIRED_NAME = '_已移除';
const LEDGER_SHEET = '帳本';
const MAP_SHEET = 'A、B 帳號對照';
const LEDGER_HEADER = ['時間', '動作', '名稱', '說明', 'A 編號', 'B 編號'];
const MAP_HEADER = ['種類', 'B 編號', 'A 編號', '名稱', 'B 所在資料夾編號', '最後更新', '捷徑指向（A 編號）', 'B 內容版本', 'A 內容版本', 'A 放在哪（B 資料夾編號）'];
/** 對照表「種類」：B 的捷徑在 A 是指向 A 自己那份的捷徑／B 的捷徑指到案場外的檔，A 放的是那個檔的真檔 */
const KIND_SHORTCUT = '捷徑';
const KIND_SHORTCUT_REAL = '捷徑真檔';
/** B 的捷徑那一格＝A 的真檔就放在這裡（A 不另放捷徑）；A 編號空著 */
const KIND_PRIMARY = '捷徑（真檔在這）';
/** 「捷徑指向」欄的特殊值：捷徑真檔／人丟進 A、剛遞給 B、還沒排進 A 原檔庫 */
const TARGET_REAL = '(真檔)';
const TARGET_GIVEN = '(A 遞來)';
const TARGET_GONE = '(指的檔不在了)';
/** 待重送最多試幾次（退避：下一輪、5 分、10 分…最多 6 小時一次；約 1 週）；超過就記「要人工」 */
const RETRY_MAX = 30;
const RETRY_MAX_WAIT_MIN = 360;

// ═══════════════════════════ 安裝／停止 ═══════════════════════════

function setup() {
  passcode_(); // 沒有通關碼就先停
  DriveApp.getRootFolder(); // 讓 Google 跳出雲端硬碟權限
  const props = PropertiesService.getScriptProperties();
  const reg = callCheckCheck_('register', { aEmail: Session.getEffectiveUser().getEmail(), version: VERSION });

  let aRootId = props.getProperty('aRootId');
  if (!aRootId || !isAlive_(aRootId)) {
    const folder = DriveApp.createFolder(reg.bRootName || ('CC' + reg.siteName));
    folder.setDescription('CheckCheck 兩份互保：這裡是 A 帳號這一份，資料夾排法跟 B 一樣。');
    aRootId = folder.getId();
  }

  let ledgerId = props.getProperty('ledgerId');
  if (!ledgerId || !isAlive_(ledgerId)) {
    const ss = SpreadsheetApp.create('CheckCheck 帳本_' + reg.siteName);
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(aRootId));
    const ledger = ss.getSheets()[0];
    ledger.setName(LEDGER_SHEET);
    ledger.getRange('B:F').setNumberFormat('@'); // 純文字：名稱像「2026-09」不會被當成日期
    ledger.appendRow(LEDGER_HEADER);
    ledger.setFrozenRows(1);
    const map = ss.insertSheet(MAP_SHEET);
    map.getRange('A:E').setNumberFormat('@');
    map.getRange('G:J').setNumberFormat('@');
    map.appendRow(MAP_HEADER);
    map.setFrozenRows(1);
    ledgerId = ss.getId();
  }

  props.setProperties({ aRootId: aRootId, ledgerId: ledgerId, bRootId: reg.bRootId, siteName: reg.siteName });
  props.setProperty('needFull', '1'); // 裝好（或換新版）的第一輪就全面檢查：舊版照抄的捷徑當場換掉
  if (!props.getProperty('aCursor')) {
    props.setProperty('aCursor', drive_('get', 'changes/startPageToken', { fields: 'startPageToken' }).startPageToken);
  }

  const state = load_();
  if (!state.byB[reg.bRootId]) {
    putRow_(state, { kind: '資料夾', bId: reg.bRootId, aId: aRootId, name: reg.siteName, bParent: '', aTarget: '' });
  }
  log_(state, '安裝好了', (reg.bRootName || ('CC' + reg.siteName)), 'A 帳號小程式 ' + VERSION + ' 開始工作。B 帳號＝' + (reg.bEmail || '（未知）'), aRootId, reg.bRootId);
  save_(state);

  // 換掉舊的排程（這是排程，不是檔案）
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncOnce') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncOnce').timeBased().everyMinutes(5).create();

  syncOnce();
  Logger.log('裝好了。之後每 5 分鐘自動跑一次。帳本在 A 帳號「' + (reg.bRootName || ('CC' + reg.siteName)) + '」資料夾裡。');
}

function stopSync() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncOnce') ScriptApp.deleteTrigger(t);
  });
  Logger.log('停了。已經抄好的東西都留著。要重新開始就再執行 setup。');
}

/** 通關碼：最上面有貼就用它（順便記住）；沒貼（換新版時）就用上次記住的 */
function passcode_() {
  const typed = String(PASSCODE || '').trim();
  const props = PropertiesService.getScriptProperties();
  if (typed && typed.indexOf('請貼上') !== 0) {
    if (props.getProperty('passcode') !== typed) props.setProperty('passcode', typed);
    return typed;
  }
  const saved = props.getProperty('passcode');
  if (saved) return saved;
  throw new Error('先把最上面 PASSCODE 換成 CheckCheck 設定頁給你的通關碼，存檔後再執行');
}

// ═══════════════════════════ 每一輪 ═══════════════════════════

function syncOnce() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // 上一輪還在跑
  let state = null;
  try {
    state = load_();
    if (state.props.getProperty('scriptVersion') !== VERSION) {
      state.props.setProperty('needFull', '1');
      state.props.setProperty('scriptVersion', VERSION);
    }
    stepA_(state); // 先看人在 A 做了什麼
    if (!timeUp_(state)) stepB_(state); // 再照 B 的樣子把 A 排好
  } catch (e) {
    if (!state) throw e;
    state.errors.push(msg_(e));
    log_(state, '出錯', '', msg_(e));
  } finally {
    if (state) {
      try { save_(state); } catch (e2) { state.errors.push('帳本寫不進去：' + msg_(e2)); }
      try {
        callCheckCheck_('heartbeat', {
          version: VERSION,
          report: {
            stats: state.stats,
            rows: state.rows.filter(function (r) { return !r.dropped; }).length,
            errors: state.errors.slice(0, 5),
            aEmail: Session.getEffectiveUser().getEmail(),
            at: new Date().toISOString(),
          },
        });
      } catch (e3) { /* 回報失敗不影響下一輪 */ }
    }
    lock.releaseLock();
  }
}

// ─────────────── 第一段：人在 A 做了什麼（A 自己的變動紀錄）───────────────

function stepA_(state) {
  retryAll_(state); // 上一輪沒成的（遞檔、請 B 跟著搬、推新內容），到時間的先再做一次
  let token = state.props.getProperty('aCursor');
  if (!token) {
    state.newACursor = drive_('get', 'changes/startPageToken', { fields: 'startPageToken' }).startPageToken;
    return;
  }
  while (token && !timeUp_(state)) {
    const page = drive_('get', 'changes', {
      pageToken: token,
      pageSize: 500,
      includeRemoved: true,
      spaces: 'drive',
      fields: 'nextPageToken,newStartPageToken,changes(fileId,removed,file(id,name,mimeType,parents,trashed,size,md5Checksum,properties,ownedByMe,shortcutDetails))',
    });
    const changes = page.changes || [];
    for (let i = 0; i < changes.length; i++) {
      if (timeUp_(state)) return; // 沒做完：這頁下一輪重看（每一步都可以重做，不會重複）
      try { handleAChange_(state, changes[i]); } catch (e) { state.errors.push(msg_(e)); }
    }
    if (page.nextPageToken) {
      token = page.nextPageToken;
      state.newACursor = token;
    } else {
      state.newACursor = page.newStartPageToken;
      return;
    }
  }
}

/** 這支自己在 A 建、只屬於 A 的東西（A 的 _已移除、原位置留的捷徑、換下來的舊東西）：身上有案場記號、沒有 B 編號 */
function isLocal_(state, f) {
  const p = (f && f.properties) || {};
  return p.checkcheck_site === state.bRootId && !p.checkcheck_b;
}

function handleAChange_(state, ch) {
  const id = ch.fileId;
  if (!id || id === state.ledgerId) return;
  const f = ch.file || {};
  const gone = ch.removed || f.trashed;
  if (id === state.aRootId) {
    if (gone) {
      state.errors.push('A 的 CheckCheck 資料夾整個不見了');
      log_(state, 'A 的 CheckCheck 資料夾整個不見了', f.name || '', '請到 A 帳號的垃圾桶把「CC社區名」救回來；B 那份都還在', id, state.bRootId);
    }
    return;
  }
  let row = state.byA[id];
  if (!row && isLocal_(state, f)) return; // 只屬於 A 的，不遞、不回報
  if (!row && f.ownedByMe === false) return; // 別人分享給 A 的（例如 B 那份），不是 A 自己的，不管

  // 這支自己抄過去的檔（身上有記號）但對照表沒記到 → 補記，不要當成新檔再遞一次
  if (!row && !gone && f.properties && f.properties.checkcheck_site === state.bRootId && f.properties.checkcheck_b) {
    row = state.byB[f.properties.checkcheck_b];
    if (row && !row.aId) setA_(state, row, id);
    else if (!row) {
      const sc = f.mimeType === SHORTCUT_MIME;
      row = putRow_(state, {
        kind: f.mimeType === FOLDER_MIME ? '資料夾' : (sc ? KIND_SHORTCUT : '檔案'),
        bId: f.properties.checkcheck_b, aId: id, name: f.name, bParent: '',
        aTarget: sc ? ((f.shortcutDetails || {}).targetId || '') : '',
      });
    }
    return; // 位置交給第二段對齊
  }

  if (row) {
    if (gone) return onAMissing_(state, row);
    if (state.retry[id]) return; // 在待重送裡：到時間由重送處理（這裡不再做一次）
    // 人在 A 改了內容 → 更新 B 同一個檔（不新增檔）；這次沒成（已記待重送）→ 其他的也等重送一起做
    if (isRealFileRow_(row) && f.md5Checksum && row.aVer && f.md5Checksum !== row.aVer) {
      if (!pushContentToB_(state, row, id, { name: f.name, mimeType: f.mimeType, md5: f.md5Checksum, size: Number(f.size || 0) })) return;
    }
    const parent = (f.parents || [])[0];
    const bParentRow = state.byB[row.aPlace || row.bParent]; // A 的真檔放在事件資料夾（不是 B 原檔庫那個位置）
    const nameChanged = f.name !== row.name;
    const parentChanged = !bParentRow || parent !== bParentRow.aId;
    if (!nameChanged && !parentChanged) return; // 跟 B 一樣（多半是這支自己剛動的）

    let newParentRow = bParentRow;
    if (parentChanged) {
      newParentRow = ensureAFolder_(state, parent);
      if (!newParentRow) {
        log_(state, 'A 搬出 CheckCheck 資料夾', f.name, '你搬出去的那份留著；CheckCheck 資料夾裡會從 B 再抄一份', id, row.bId);
        setA_(state, row, '');
        return;
      }
    }
    try {
      callCheckCheck_('arrange', {
        id: row.bId,
        name: nameChanged ? f.name : null,
        parentId: parentChanged ? newParentRow.bId : null,
      });
      const what = (parentChanged ? '搬到「' + newParentRow.name + '」' : '') + (nameChanged ? (parentChanged ? '、' : '') + '改名（原本叫「' + row.name + '」）' : '');
      if (nameChanged) row.name = f.name;
      if (parentChanged) { row.bParent = newParentRow.bId; row.aPlace = ''; }
      state.dirty = true;
      state.stats.reportedToB++;
      log_(state, 'A 動了，B 跟著', f.name, what, id, row.bId);
    } catch (e) {
      state.errors.push(msg_(e));
      if (refused_(e)) {
        // B 真的不肯（400／403／409，例如原檔庫的真檔不准搬、不准改名）→ A 排回原樣，兩邊才一樣
        const back = putBackA_(state, row, id, f, parentChanged, nameChanged);
        log_(state, back ? '請 B 跟著失敗，A 排回原樣' : '請 B 跟著失敗（下一輪 A 再照 B 排回去）', f.name, msg_(e), id, row.bId);
      } else {
        // CheckCheck 一時不通、Google 忙、網路斷、通關碼不對 → 不動你在 A 做的搬移／改名，記待重送
        addRetry_(state, id, null, 'arrange');
        log_(state, '請 B 跟著搬／改名沒成功（下一輪再試）', f.name, msg_(e) + '（你在 A 的搬移／改名留著）', id, row.bId);
      }
    }
    return;
  }

  if (gone) return;
  if (state.tried[id] || state.retry[id]) return; // 這一輪已經重送過、或還在等重送時間
  const parent = (f.parents || [])[0];
  if (!parent) return;
  state.mirrorFailed = false;
  const parentRow = ensureAFolder_(state, parent);
  if (!parentRow) {
    if (state.mirrorFailed) addRetry_(state, id, null); // 上層資料夾在 B 建不起來：這個檔下一輪再送
    return; // 不在 CheckCheck 資料夾裡，不管
  }

  if (f.mimeType === FOLDER_MIME) {
    mirrorAFolder_(state, id, f.name, parentRow, null);
  } else {
    giveToB_(state, { id: id, name: f.name, mimeType: f.mimeType, size: Number(f.size || 0), md5: f.md5Checksum || '' }, parentRow, null);
  }
}

/** 這一列在 A、B 都是真檔（不是資料夾、不是捷徑）：才比內容 */
function isRealFileRow_(row) {
  return row.kind === '檔案';
}

// ─────────────── 遞給 B 失敗 → 下一輪再送（不會被跳過）───────────────

/** CheckCheck 明說不肯（400／403／409）＝重送也不會好；其他（500、502、503、401、網路斷）＝之後再試 */
function refused_(e) {
  return !!e && (e.status === 400 || e.status === 403 || e.status === 409);
}

/**
 * 記進「待重送」（A 的編號 → 第幾次、下次什麼時候）。linkB＝檔已經送進 B、只差回報（下一輪只補回報，不再送一份）。
 * 第 1 次下一輪就再試，之後 5 分、10 分、20 分…最多 6 小時一次；超過 RETRY_MAX 次記「要人工」、不再試。
 */
function addRetry_(state, aId, linkB, why) {
  const prev = state.retry[aId] || { n: state.retryPrev[aId] || 0 };
  const n = (prev.n || 0) + 1;
  if (n > RETRY_MAX) {
    log_(state, '重送太多次、要人工', '', '試了 ' + RETRY_MAX + ' 次都沒成功（' + (why || prev.why || '') + '），請聯絡 CheckCheck', aId, linkB || prev.link || '');
    state.errors.push('重送太多次：' + aId);
    return;
  }
  const waitMin = n <= 1 ? 0 : Math.min(RETRY_MAX_WAIT_MIN, 5 * Math.pow(2, n - 2));
  state.retry[aId] = { n: n, next: Date.now() + waitMin * 60 * 1000, link: linkB || prev.link || '', why: why || prev.why || '' };
  state.retryDirty = true;
}

/** 從「待重送」拿掉一筆（送成功或不用送了；失敗會再記回去） */
function takeRetry_(state, aId) {
  const next = {};
  Object.keys(state.retry).forEach(function (k) { if (k !== aId) next[k] = state.retry[k]; });
  state.retry = next;
  state.retryDirty = true;
}

function retryAll_(state) {
  const ids = Object.keys(state.retry);
  for (let i = 0; i < ids.length; i++) {
    if (timeUp_(state)) return;
    const id = ids[i];
    const entry = state.retry[id];
    if (entry.next && entry.next > Date.now()) continue; // 還沒到時間
    takeRetry_(state, id);
    state.tried[id] = true;
    state.retryPrev[id] = entry.n || 0;
    let f = null;
    try { f = drive_('get', 'files/' + id, { fields: 'id,name,mimeType,parents,trashed,size,md5Checksum,properties,ownedByMe,shortcutDetails' }); } catch (e) { f = null; }
    if (!f || f.trashed) {
      if (state.byA[id]) { onAMissing_(state, state.byA[id]); continue; }
      log_(state, '不用再送了', (f && f.name) || '', '這個檔在 A 已經不在（或在垃圾桶）', id, entry.link || '');
      continue;
    }
    if (!state.byA[id] && entry.link && finishLink_(state, id, f, entry.link)) continue;
    try {
      state.tried[id] = false;
      handleAChange_(state, { fileId: id, file: f });
    } catch (e) {
      state.errors.push(msg_(e));
      addRetry_(state, id, null);
    } finally {
      state.tried[id] = true;
    }
  }
}

/** 檔已經在 B、只差回報：補回報就好（不再送一份）。B 那份不見了（404）→ 回 false，整個重送 */
function finishLink_(state, aId, f, bId) {
  const parentRow = state.byA[(f.parents || [])[0]];
  try {
    callCheckCheck_('link', { fileId: bId, aId: aId });
  } catch (e) {
    if (e.status === 404) return false;
    state.errors.push(msg_(e));
    if (refused_(e)) log_(state, '回報給 B 被擋、要人工', f.name, msg_(e), aId, bId);
    else addRetry_(state, aId, bId, 'link');
    return true;
  }
  const row = putRow_(state, { kind: '檔案', bId: bId, aId: '', name: f.name, bParent: parentRow ? parentRow.bId : '', aTarget: '', aPlace: parentRow ? parentRow.bId : '' });
  setA_(state, row, aId);
  row.aVer = f.md5Checksum || '';
  markA_(state, aId, bId);
  state.stats.givenToB++;
  log_(state, 'A 有新檔，補回報給 B', f.name, '上一輪檔已經送到、回報沒成功；這輪補上（沒有多送一份）', aId, bId);
  return true;
}

/** 請 B 跟著搬／改名失敗 → A 搬回 B 那個位置、名字改回來 */
function putBackA_(state, row, aId, f, parentChanged, nameChanged) {
  const query = { fields: 'id' };
  const body = {};
  if (nameChanged) body.name = row.name;
  if (parentChanged) {
    const bParentRow = state.byB[row.aPlace || row.bParent];
    if (!bParentRow || !bParentRow.aId) return false;
    query.addParents = bParentRow.aId;
    const old = (f.parents || []).filter(function (p) { return p !== bParentRow.aId; });
    if (old.length) query.removeParents = old.join(',');
  }
  try {
    drive_('patch', 'files/' + aId, query, body);
    state.stats.movedA++;
    return true;
  } catch (e) {
    state.errors.push(msg_(e));
    return false;
  }
}

function onAMissing_(state, row) {
  if (row.kind === '資料夾') {
    const all = subtree_(state, row);
    all.forEach(function (r) { setA_(state, r, ''); });
    state.props.setProperty('needFull', '1');
    log_(state, 'A 的資料夾不見了', row.name, '裡面 ' + (all.length - 1) + ' 個東西會從 B 整包補回來', '', row.bId);
  } else {
    log_(state, 'A 的檔案不見了', row.name, '會從 B 抄一份補回來', row.aId, row.bId);
    setA_(state, row, '');
  }
}

/** A 裡某個資料夾：往上找到 CheckCheck 資料夾裡已對照的那一層；中間人自己建的資料夾，B 建一樣的 */
function ensureAFolder_(state, folderId) {
  if (state.byA[folderId]) return state.byA[folderId];
  if (state.outside[folderId]) return null;
  const chain = [];
  let cur = folderId;
  for (let hop = 0; hop < 30 && cur && !state.byA[cur]; hop++) {
    let meta;
    try { meta = drive_('get', 'files/' + cur, { fields: 'id,name,mimeType,parents,trashed,properties' }); } catch (e) { meta = null; }
    // 只屬於 A 的資料夾（例如 A 的 _已移除）也當成外面：裡面的東西不遞給 B
    if (!meta || meta.trashed || meta.mimeType !== FOLDER_MIME || isLocal_(state, meta)) { chain.forEach(function (m) { state.outside[m.id] = true; }); state.outside[folderId] = true; return null; }
    chain.unshift(meta);
    cur = (meta.parents || [])[0];
  }
  if (!cur || !state.byA[cur]) { chain.forEach(function (m) { state.outside[m.id] = true; }); state.outside[folderId] = true; return null; }
  let parentRow = state.byA[cur];
  for (let i = 0; i < chain.length; i++) {
    parentRow = mirrorAFolder_(state, chain[i].id, chain[i].name, parentRow, null);
    if (!parentRow) return null;
  }
  return parentRow;
}

/** A 有、B 沒有的資料夾 → 請 CheckCheck 在 B 建一個一樣的 */
function mirrorAFolder_(state, aId, name, parentRow, existingRow) {
  try {
    const r = callCheckCheck_('folder', { parentId: parentRow.bId, name: name, aId: aId });
    let row = existingRow;
    if (row) setB_(state, row, r.id);
    else row = putRow_(state, { kind: '資料夾', bId: r.id, aId: '', name: name, bParent: parentRow.bId, aTarget: '' });
    setA_(state, row, aId);
    row.name = name;
    row.bParent = parentRow.bId;
    markA_(state, aId, r.id);
    state.stats[existingRow ? 'restored' : 'givenToB']++;
    log_(state, existingRow ? 'B 的資料夾不見了，從 A 補回' : (r.frameNodeId ? 'A 的事件資料夾開了子資料夾，腦圖長一個框' : 'A 有新資料夾，B 建一樣的'), name,
      '放在「' + parentRow.name + '」裡' + (!existingRow && !r.frameNodeId && !r.caseId ? '（不在事件資料夾裡：不會變成事件）' : ''), aId, r.id);
    return row;
  } catch (e) {
    state.errors.push(msg_(e));
    state.mirrorFailed = !refused_(e);
    if (existingRow) log_(state, 'B 建資料夾失敗', name, msg_(e), aId, '');
    else if (refused_(e)) log_(state, 'B 建資料夾失敗、要人工', name, msg_(e), aId, '');
    else { addRetry_(state, aId, null, 'folder'); log_(state, 'B 建資料夾失敗（下一輪再試）', name, msg_(e), aId, ''); }
    return null;
  }
}

/**
 * A 有、B 沒有的檔 → CheckCheck 開上傳單，這支把檔直接送進 B。
 *   新檔（人丟進 A 的）：送進 B 的「原檔庫/當月」，CheckCheck 記帳、放進 A 原本那個位置的事件；A 那份先原地留著，
 *     下一段（照 B 排）把它排進 A 的原檔庫，原位置留一支捷徑
 *   遞回（existingRow：B 那份不見了）：B 那份在垃圾桶 → CheckCheck 直接拿回來；真的不見 → 送回原本那個夾、接回原本那筆總帳
 */
function giveToB_(state, file, parentRow, existingRow) {
  if (file.mimeType === SHORTCUT_MIME) {
    state.stats.skipped++;
    log_(state, '先不遞', file.name, '捷徑遞不過去；要放進 CheckCheck，請放原本那個檔', file.id, '');
    return null;
  }
  if (file.mimeType && file.mimeType.indexOf('application/vnd.google-apps.') === 0) {
    state.stats.skipped++;
    log_(state, '先不遞', file.name, 'Google 文件／試算表這種格式遞不過去；要放進 CheckCheck，請下載成檔案再放', file.id, '');
    return null;
  }
  if (Number(file.size || 0) > MAX_GIVE_BYTES) {
    state.stats.skipped++;
    log_(state, '太大、要人工', file.name, '檔案超過 45MB，小程式送不動（沒有下載）；請從 CheckCheck 上傳', file.id, existingRow ? existingRow.bId : '');
    return null;
  }
  let sentB = '';
  try {
    const bytes = DriveApp.getFileById(file.id).getBlob().getBytes();
    if (bytes.length > MAX_GIVE_BYTES) {
      state.stats.skipped++;
      log_(state, '太大、要人工', file.name, '檔案超過 45MB，小程式送不動；請從 CheckCheck 上傳', file.id, '');
      return null;
    }
    const mime = file.mimeType || 'application/octet-stream';
    const ask = { parentId: parentRow.bId, name: file.name, mimeType: mime, size: bytes.length, aId: file.id };
    if (existingRow) ask.replacesB = existingRow.bId;
    const up = callCheckCheck_('upload', ask);
    if (existingRow && up.restored) {
      state.stats.restored++;
      log_(state, 'B 的檔案在垃圾桶，拿回來了', file.name, '不用另遞一份', file.id, existingRow.bId);
      return existingRow;
    }
    if (existingRow && up.kept) {
      if (up.inSite) return existingRow; // B 那份其實還在（清單慢一步）
      log_(state, 'B 那份被搬出案場資料夾', file.name, 'B 那份還在（CheckCheck 不搬回）；A 這份留著，不再對照', file.id, existingRow.bId);
      unmarkA_(state, file.id, existingRow.bId);
      dropRow_(state, existingRow);
      return null;
    }
    const res = UrlFetchApp.fetch(up.uploadUrl, { method: 'put', contentType: mime, payload: bytes, muteHttpExceptions: true });
    if (res.getResponseCode() >= 300) throw new Error('送進 B 失敗（' + res.getResponseCode() + '）');
    const made = JSON.parse(res.getContentText());
    sentB = made.id;
    callCheckCheck_('link', { fileId: made.id, aId: file.id });

    let row = existingRow;
    if (row) setB_(state, row, made.id);
    else row = putRow_(state, { kind: '檔案', bId: made.id, aId: '', name: file.name, bParent: up.parentId || parentRow.bId, aTarget: '', aPlace: parentRow.bId });
    setA_(state, row, file.id);
    row.name = file.name;
    if (existingRow) row.bParent = up.parentId || parentRow.bId;
    markA_(state, file.id, made.id);
    if (!existingRow) row.aVer = file.md5 || '';
    state.stats[existingRow ? 'restored' : 'givenToB']++;
    log_(state, existingRow ? 'B 的檔案不見了，從 A 遞回' : 'A 有新檔，遞一份給 B', file.name, existingRow ? '放回「' + parentRow.name + '」' : '放進 B 的原檔庫；A 原本放在「' + parentRow.name + '」', file.id, made.id);
    return row;
  } catch (e) {
    state.errors.push(msg_(e));
    if (!existingRow && refused_(e) && !sentB) {
      log_(state, '遞給 B 失敗、要人工', file.name, msg_(e), file.id, '');
    } else if (!existingRow) {
      addRetry_(state, file.id, sentB, 'give');
      log_(state, '遞給 B 失敗（下一輪再送）', file.name, msg_(e) + '（第 ' + ((state.retryPrev[file.id] || 0) + 1) + ' 次）', file.id, sentB);
    } else {
      log_(state, '遞給 B 失敗', file.name, msg_(e), file.id, '');
    }
    return null;
  }
}

// ─────────────── 第二段：照 B 的樣子把 A 排好 ───────────────

function stepB_(state) {
  const needFull = state.props.getProperty('needFull') === '1';
  const fullDue = Date.now() - Number(state.props.getProperty('lastFullAt') || 0) > FULL_CHECK_EVERY_MS;
  const full = needFull || fullDue;
  const pending = state.rows.some(function (r) { return !r.dropped && !r.aId && r.kind !== KIND_PRIMARY && r.aTarget !== TARGET_GONE; });
  const lastEtag = state.props.getProperty('bEtag');

  const listing = callCheckCheck_('listing', { etag: full || pending ? null : lastEtag });
  followRootName_(state, listing.rootName);
  if (listing.unchanged) return;
  const items = listing.items || [];
  const seenB = {};
  seenB[state.bRootId] = true;
  state.bItems = {};
  items.forEach(function (it) { seenB[it.id] = true; state.bItems[it.id] = it; });
  // 每個真檔在哪幾格（B 的捷徑）：A 的真檔放第一格、其他格放捷徑（清單已經照淺到深、名字排好＝每輪同一個順序）
  state.scByTarget = {};
  state.primary = {};
  state.retiredMemo = {};
  items.forEach(function (it) {
    if (it.kind === 'shortcut' && it.targetId && state.bItems[it.targetId]) (state.scByTarget[it.targetId] = state.scByTarget[it.targetId] || []).push(it);
  });

  // 保險絲：B 一下子少掉一大片（授權壞了、資料夾被搬走），先停手，不跟著亂
  const mapped = state.rows.filter(function (r) { return !r.dropped && r.bId !== state.bRootId; });
  const missingB = mapped.filter(function (r) { return !seenB[r.bId]; });
  if (mapped.length >= 20 && missingB.length / mapped.length > FUSE_RATIO) {
    state.errors.push('保險絲：B 少了 ' + missingB.length + '／' + mapped.length);
    log_(state, '保險絲跳了', '', 'B 那邊一次少了 ' + missingB.length + ' 個（共 ' + mapped.length + ' 個），可能是授權或資料夾出狀況。這一輪先不動，請聯絡 CheckCheck', '', '');
    return;
  }

  // A 實際的樣子（名字、位置、捷徑指向）：比對用它，不只看對照表；點不完就退回看對照表
  const aliveA = listAliveA_(state);
  state.aActual = aliveA;
  state.aByB = {};
  if (aliveA) Object.keys(aliveA).forEach(function (id) { if (aliveA[id].b) state.aByB[aliveA[id].b] = id; });

  // 全面檢查：A 還活著的點名一次，不見的標起來等一下補
  if (full && aliveA) {
    state.rows.forEach(function (r) {
      if (!r.dropped && r.aId && r.aId !== state.aRootId && !aliveA[r.aId]) {
        log_(state, 'A 那份不見了', r.name, '會從 B 抄一份補回來', r.aId, r.bId);
        setA_(state, r, '');
      }
    });
  }

  // 一、B 有的 → A 要有、位置名字要一樣（清單已經照「資料夾 → 真檔 → 捷徑」由淺到深排好）
  for (let i = 0; i < items.length; i++) {
    if (timeUp_(state)) return; // 沒做完：不記指紋，下一輪整份再對一次
    try { followB_(state, items[i]); } catch (e) { state.errors.push(msg_(e)); state.keepListing = true; } // 這輪沒做成的：不記指紋，下一輪再對
  }

  // 二、B 沒有、A 還有 → 遞回給 B（先資料夾、由淺到深）
  missingB.sort(function (a, b) {
    if (a.kind !== b.kind) return a.kind === '資料夾' ? -1 : 1;
    return depth_(state, a) - depth_(state, b);
  });
  for (let j = 0; j < missingB.length; j++) {
    if (timeUp_(state)) return;
    const r = missingB[j];
    if (r.dropped) continue;
    if (r.kind === KIND_PRIMARY) { dropRow_(state, r); continue; } // 那一格沒了：A 的真檔照「下一格」或原地
    if (!r.aId) {
      log_(state, '兩邊都不見了', r.name, 'A、B 都找不到。去兩個帳號的垃圾桶找（Google 留 30 天）', '', r.bId);
      dropRow_(state, r);
      continue;
    }
    // B 的捷徑沒了（CheckCheck 會自己重建新的）→ A 這支搬進 A 的 _已移除，對照表拿掉；不遞
    if (r.kind === KIND_SHORTCUT || r.kind === KIND_SHORTCUT_REAL) {
      retireA_(state, r.aId, r.bId, 'B 的捷徑沒了');
      dropRow_(state, r);
      continue;
    }
    const parentRow = state.byB[r.bParent];
    if (!parentRow || !seenB[parentRow.bId]) continue; // 上層也還沒補好，下一輪再來
    let restored = null;
    if (r.kind === '資料夾') {
      restored = mirrorAFolder_(state, r.aId, r.name, parentRow, r);
    } else {
      let meta = null;
      try { meta = drive_('get', 'files/' + r.aId, { fields: 'id,name,mimeType,size,trashed' }); } catch (e) { meta = null; }
      if (meta && !meta.trashed && meta.mimeType === SHORTCUT_MIME) {
        // 舊版照抄的捷徑（指回 B）：B 那支沒了 → 搬進 A 的 _已移除，不遞
        retireA_(state, r.aId, r.bId, 'B 的捷徑沒了');
        dropRow_(state, r);
        continue;
      }
      if (meta && !meta.trashed) restored = giveToB_(state, meta, parentRow, r);
    }
    if (restored) seenB[restored.bId] = true;
  }

  if (!timeUp_(state) && !state.keepListing) { // 內容沒拉成的：不記指紋，下一輪整份再對一次
    state.props.setProperty('bEtag', listing.etag || '');
    if (full) {
      state.props.setProperty('lastFullAt', String(Date.now()));
      state.props.setProperty('needFull', '0');
    }
  }
}

/** B 的案場資料夾改名（例如「CC台壽總圖」）→ A 的也改成一樣 */
function followRootName_(state, rootName) {
  if (!rootName) return;
  const rootRow = state.byB[state.bRootId];
  if (rootRow && rootRow.name === rootName && state.props.getProperty('aRootName') === rootName) return;
  try {
    const cur = drive_('get', 'files/' + state.aRootId, { fields: 'name' });
    if (cur.name !== rootName) {
      drive_('patch', 'files/' + state.aRootId, { fields: 'id' }, { name: rootName });
      log_(state, 'B 的案場資料夾改名，A 跟著', rootName, '原本叫「' + cur.name + '」', state.aRootId, state.bRootId);
      state.stats.movedA++;
    }
    if (rootRow && rootRow.name !== rootName) { rootRow.name = rootName; state.dirty = true; }
    state.props.setProperty('aRootName', rootName);
  } catch (e) {
    state.errors.push(msg_(e));
  }
}

function followB_(state, it) {
  const parentRow = state.byB[it.parentId];
  if (!parentRow || !parentRow.aId) return; // 上層在 A 還沒好（下一輪再來）
  let row = state.byB[it.id];
  if (!row) row = putRow_(state, { kind: it.kind === 'folder' ? '資料夾' : (it.kind === 'shortcut' ? KIND_SHORTCUT : '檔案'), bId: it.id, aId: '', name: it.name, bParent: it.parentId, aTarget: '' });

  if (row.aId && state.retry[row.aId]) return; // 你在 A 做的還在等 B 跟上：先不照 B 排回去
  if (it.kind === 'shortcut') return followShortcut_(state, it, row, parentRow);

  if (!row.aId) {
    const marked = markedA_(state, it.id);
    if (marked) {
      // 上一輪建好了、對照表還沒存就被砍（第 6 分鐘）→ 認回那一個，不另建
      setA_(state, row, marked);
      if (it.kind === 'file' && it.md5) { row.bVer = it.md5; row.aVer = (state.aActual[marked] || {}).md5 || ''; }
      log_(state, '認回上一輪建的', it.name, '對照表上一輪沒存到；不另建一個', marked, it.id);
      return placeLikeB_(state, it, row, it.kind === 'file' ? placeRowFor_(state, it, row) : parentRow);
    }
    const wasKnown = !!row.everA;
    try {
      let made;
      if (it.kind === 'folder') {
        made = adoptLocalRetired_(state, it) || drive_('post', 'files', { fields: 'id' }, { name: it.name, mimeType: FOLDER_MIME, parents: [parentRow.aId], properties: marks_(state, it.id) });
      } else {
        // 真檔直接抄進 A 對應的事件／框資料夾（第一格）；沒有任何一格＝照 B 的位置
        const place = placeRowFor_(state, it, row);
        made = drive_('post', 'files/' + it.id + '/copy', { fields: 'id' }, { name: it.name, parents: [place.aId], properties: marks_(state, it.id) });
        row.aPlace = place.bId === it.parentId ? '' : place.bId;
        if (state.aActual) state.aActual[made.id] = { name: it.name, parent: place.aId, mime: it.mimeType || '', target: '', md5: it.md5 || '', size: it.size || 0, b: it.id };
      }
      setA_(state, row, made.id);
      row.name = it.name;
      row.bParent = it.parentId;
      if (it.kind === 'file' && it.md5) { row.bVer = it.md5; row.aVer = it.md5; } // 抄過去的內容一模一樣
      if (wasKnown) state.stats.restored++;
      else if (it.kind !== 'folder') state.stats.copiedToA++;
      log_(state, wasKnown ? 'A 那份補回來了' : (it.kind === 'folder' ? 'B 有新資料夾，A 建一樣的' : 'B 有新檔，A 抄一份'), it.name, '放在「' + parentRow.name + '」裡', made.id, it.id);
    } catch (e) {
      // 讀不到 B 的檔（還沒分享給 A）→ 請 CheckCheck 補分享（只能看），再抄一次
      if (it.kind !== 'folder' && !row.shareTried && /回 (403|404)/.test(msg_(e))) {
        row.shareTried = true;
        try {
          callCheckCheck_('share', { id: it.id });
          Utilities.sleep(1500);
          return followB_(state, it);
        } catch (e2) { state.errors.push(msg_(e2)); }
      }
      state.errors.push(msg_(e));
      log_(state, '抄到 A 失敗', it.name, msg_(e), '', it.id);
    }
    return;
  }

  if (it.kind === 'file') {
    syncContent_(state, it, row);
    return placeLikeB_(state, it, row, placeRowFor_(state, it, row));
  }
  placeLikeB_(state, it, row, parentRow);
}

// ─────────────── A 的真檔放哪一格（TWIN03／FOLDER01）───────────────

/** 這個 B 資料夾是不是在某個「_已移除」底下（B 收起來的東西） */
function inRetired_(state, bFolderId) {
  if (state.retiredMemo[bFolderId] !== undefined) return state.retiredMemo[bFolderId];
  let cur = bFolderId;
  let hit = false;
  for (let hop = 0; hop < 40 && cur && cur !== state.bRootId; hop++) {
    const it = state.bItems[cur];
    if (!it) break;
    if (it.name === RETIRED_NAME) { hit = true; break; }
    cur = it.parentId;
  }
  state.retiredMemo[bFolderId] = hit;
  return hit;
}

/**
 * 這個 B 真檔的「第一格」＝A 的真檔要放的那一格（B 的某一支捷徑；沒有＝null）。
 *   上層在 A 還沒建好的不算；不在「_已移除」裡的優先；A 的真檔現在就在其中一格 → 就是它（不換來換去）；
 *   都不是 → 清單順序第一個（每輪一樣）。
 */
function primaryOf_(state, targetBId) {
  if (state.primary[targetBId] !== undefined) return state.primary[targetBId];
  const list = (state.scByTarget[targetBId] || []).filter(function (s) { const pr = state.byB[s.parentId]; return !!(pr && pr.aId); });
  let pick = null;
  if (list.length) {
    const live = list.filter(function (s) { return !inRetired_(state, s.parentId); });
    const pool = live.length ? live : list;
    const t = state.byB[targetBId];
    const act = t && t.aId && state.aActual ? state.aActual[t.aId] : null;
    const cur = act ? act.parent : '';
    pick = pool.filter(function (s) { return state.byB[s.parentId].aId === cur; })[0] || pool[0];
  }
  state.primary[targetBId] = pick;
  return pick;
}

/** A 的真檔該在哪個資料夾（回 B 資料夾那一列）：第一格 → 上次放的地方（人丟進 A、B 還沒放好捷徑）→ B 自己的位置 */
function placeRowFor_(state, it, row) {
  const p = primaryOf_(state, it.id);
  if (p) return state.byB[p.parentId];
  const kept = row.aPlace ? state.byB[row.aPlace] : null;
  if (kept && kept.aId) return kept;
  return state.byB[it.parentId];
}

// ─────────────── 改內容：兩邊同一個檔換新內容（不新增檔）───────────────

/**
 * 比兩邊的內容版本（md5）跟對照表記的上次一樣不一樣：
 *   只有 B 改了（或兩邊都改了＝以 B 為準，A 原本那版留在 A 那份的版本紀錄）→ A 那份更新成 B 的內容
 *   只有 A 改了 → B 那份更新成 A 的內容（第一段沒接到的，這裡補）
 *   Google 文件格式（沒有 md5）不比；A 那份不在（例如在垃圾桶）→ 不更新、記一筆提醒
 */
function syncContent_(state, it, row) {
  if (!it.md5 || !state.aActual) return; // Google 文件格式、或這輪沒點名到 A：不比
  if (state.retry[row.aId]) return; // 推給 B 的還在等重送
  const act = state.aActual[row.aId];
  if (!act) {
    if (row.bVer && it.md5 !== row.bVer) {
      log_(state, '提醒：A 那份不在，這輪不更新內容', it.name, 'A 那份可能在垃圾桶；B 有新內容，A 那份回來後再更新', row.aId, it.id);
    }
    return;
  }
  if (!act.md5) return;
  if (!row.bVer || !row.aVer) {
    // 舊版留下來的對照（還沒記版本）：先記下兩邊現在的樣子，不動
    row.bVer = it.md5;
    row.aVer = act.md5;
    state.dirty = true;
    if (it.md5 !== act.md5) log_(state, '提醒：兩邊內容不一樣（換新版前就不一樣）', it.name, '先不動；之後哪邊再改就照那邊更新', row.aId, it.id);
    return;
  }
  const bChanged = it.md5 !== row.bVer;
  const aChanged = act.md5 !== row.aVer;
  if (!bChanged && !aChanged) return;
  if (aChanged && !bChanged) {
    pushContentToB_(state, row, row.aId, { name: act.name, mimeType: act.mime, md5: act.md5, size: act.size || 0 });
    return;
  }
  pullContentFromB_(state, it, row, aChanged);
}

/** 蓋掉 A 的內容之前：A 目前那一版設永久保留。成功 true；Google 不讓（永久版本滿了，約 200 版）→ false */
function keepHeadA_(aId) {
  try {
    const m = drive_('get', 'files/' + aId, { fields: 'headRevisionId' });
    if (!m.headRevisionId) return false;
    drive_('patch', 'files/' + aId + '/revisions/' + m.headRevisionId, { fields: 'id,keepForever' }, { keepForever: true });
    return true;
  } catch (e) {
    return false;
  }
}

/** B 的新內容蓋進 A 同一個檔（不改名、不搬；舊內容留在版本紀錄） */
function pullContentFromB_(state, it, row, bothChanged) {
  if (Number(it.size || 0) > MAX_GIVE_BYTES) {
    log_(state, '太大、要人工', it.name, 'B 改了內容，但檔案超過 45MB，小程式搬不動（沒有下載）；A 那份還是舊內容', row.aId, it.id);
    return;
  }
  try {
    const bytes = DriveApp.getFileById(it.id).getBlob().getBytes();
    if (bytes.length > MAX_GIVE_BYTES) {
      log_(state, '太大、要人工', it.name, 'B 改了內容，但檔案超過 45MB；A 那份還是舊內容', row.aId, it.id);
      return;
    }
    if (!keepHeadA_(row.aId)) {
      log_(state, '提醒：被蓋掉的那一版只留 30 天', it.name, 'A 那份的永久版本紀錄滿了（約 200 版）；照樣更新', row.aId, it.id);
    }
    const r = uploadMediaA_(row.aId, bytes, it.mimeType);
    row.bVer = it.md5;
    row.aVer = r.md5Checksum || it.md5;
    if (state.aActual && state.aActual[row.aId]) state.aActual[row.aId].md5 = row.aVer;
    state.dirty = true;
    state.stats.versionsToA++;
    log_(state, bothChanged ? 'A、B 都改了內容，以 B 為準' : 'B 改了內容，A 同一個檔更新', it.name,
      bothChanged ? 'A 原本那一版留在 A 那份的「版本紀錄」裡' : '沒有新增檔；舊內容留在版本紀錄', row.aId, it.id);
  } catch (e) {
    state.errors.push(msg_(e));
    state.keepListing = true;
    log_(state, 'A 更新內容失敗（下一輪再試）', it.name, msg_(e), row.aId, it.id);
  }
}

/**
 * A 的新內容蓋進 B 同一個檔：CheckCheck 開「更新上傳單」→ 送 → 回報（總帳記一筆新版本）。
 * 回 true＝處理完了（成功、以 B 為準拉回、或要人工）；false＝這次沒成、已記待重送。
 *   B 那份也改過（CheckCheck 回 b_changed）→ 不蓋 B，以 B 為準拉回 A（A 這一版永久留在 A 的版本紀錄）
 *   B 那份在垃圾桶 → 不更新、記提醒、待重送（B 拿回來後再推）
 */
function pushContentToB_(state, row, aId, info) {
  if (Number(info.size || 0) > MAX_GIVE_BYTES) {
    log_(state, '太大、要人工', info.name, 'A 改了內容，但檔案超過 45MB，小程式送不動（沒有下載）；B 那份還是舊內容，請從 CheckCheck 更新', aId, row.bId);
    row.aVer = info.md5 || row.aVer; // 記下這一版，不每輪重試
    state.dirty = true;
    return true;
  }
  const mime = info.mimeType || 'application/octet-stream';
  try {
    const bytes = DriveApp.getFileById(aId).getBlob().getBytes();
    if (bytes.length > MAX_GIVE_BYTES) {
      log_(state, '太大、要人工', info.name, 'A 改了內容，但檔案超過 45MB；B 那份還是舊內容，請從 CheckCheck 更新', aId, row.bId);
      row.aVer = info.md5 || row.aVer;
      state.dirty = true;
      return true;
    }
    let up;
    try {
      up = callCheckCheck_('update', { id: row.bId, aId: aId, size: bytes.length, mimeType: mime, prevMd5: row.bVer || '' });
    } catch (e) {
      const body = e.body || {};
      if (e.code === 'b_changed') {
        pullContentFromB_(state, { id: row.bId, md5: body.md5 || '', mimeType: body.mimeType || mime, size: body.size || 0, name: body.name || info.name }, row, true);
        return true;
      }
      if (e.code === 'b_trashed') {
        log_(state, '提醒：B 那份在垃圾桶，不更新內容', info.name, 'A 改的內容留在 A；B 那份拿回來後再更新', aId, row.bId);
        addRetry_(state, aId, null, 'push');
        return false;
      }
      if (refused_(e)) {
        log_(state, '更新 B 的內容被擋、要人工', info.name, msg_(e), aId, row.bId);
        row.aVer = info.md5 || row.aVer; // 不每輪重試；兩邊內容不一樣，帳本有記
        state.dirty = true;
        return true;
      }
      throw e;
    }
    if (up.md5 && row.bVer && up.md5 !== row.bVer) {
      // 保險：B 其實也改過（舊版 CheckCheck 沒擋）→ 不蓋，以 B 為準
      pullContentFromB_(state, { id: row.bId, md5: up.md5, mimeType: mime, size: 0, name: info.name }, row, true);
      return true;
    }
    const res = UrlFetchApp.fetch(up.uploadUrl, { method: 'put', contentType: mime, payload: bytes, muteHttpExceptions: true });
    if (res.getResponseCode() >= 300) {
      const err = new Error('送進 B 失敗（' + res.getResponseCode() + '）');
      err.status = res.getResponseCode();
      throw err;
    }
    const done = callCheckCheck_('updated', { id: row.bId, aId: aId, prevMd5: row.bVer || '' });
    row.bVer = done.md5 || '';
    row.aVer = info.md5 || '';
    state.dirty = true;
    state.stats.versionsToB++;
    if (up.keptPrevious === false) log_(state, '提醒：B 被蓋掉的那一版只留 30 天', info.name, 'B 那份的永久版本紀錄滿了（約 200 版）；照樣更新', aId, row.bId);
    log_(state, 'A 改了內容，B 同一個檔更新', info.name, '沒有新增檔；CheckCheck 總帳記一筆新版本', aId, row.bId);
    return true;
  } catch (e) {
    state.errors.push(msg_(e));
    addRetry_(state, aId, null, 'push');
    log_(state, 'B 更新內容失敗（下一輪再試）', info.name, msg_(e), aId, row.bId);
    return false;
  }
}

/** 更新 A 自己一個檔的內容（同一個檔；舊內容由呼叫端先設永久保留）。只改內容，不改名、不搬 */
function uploadMediaA_(aId, bytes, mimeType) {
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files/' + aId + '?uploadType=media&fields=id,md5Checksum', {
    method: 'patch',
    contentType: mimeType || 'application/octet-stream',
    payload: bytes,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
    muteHttpExceptions: true,
  });
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 300) throw new Error('雲端硬碟 更新內容 回 ' + code + '：' + text.slice(0, 200));
  return text ? JSON.parse(text) : {};
}

/**
 * A 那份的名字、位置要跟 B 一樣。比的是 A 實際的樣子（這一輪點名到的），點不到才看對照表。
 * 人丟進 A、剛遞給 B 的檔（捷徑指向欄＝(A 遞來)）這時會從原位置搬進 A 的原檔庫 → 原位置留一支指向它的捷徑。
 */
function placeLikeB_(state, it, row, parentRow) {
  const act = state.aActual ? state.aActual[row.aId] : null;
  const curName = act ? act.name : row.name;
  const curParent = act ? act.parent : ((state.byB[row.aPlace || row.bParent] || {}).aId || '');
  const wantPlace = parentRow.bId === it.parentId ? '' : parentRow.bId;
  if (curName === it.name && curParent === parentRow.aId) {
    if (row.name !== it.name || row.bParent !== it.parentId || row.aTarget === TARGET_GIVEN || (row.aPlace || '') !== wantPlace) {
      row.name = it.name;
      row.bParent = it.parentId;
      row.aPlace = wantPlace;
      if (row.aTarget === TARGET_GIVEN) row.aTarget = '';
      state.dirty = true;
    }
    return;
  }
  const query = { fields: 'id' };
  const body = {};
  if (curName !== it.name) body.name = it.name;
  let oldParents = [];
  if (curParent !== parentRow.aId) {
    const cur = drive_('get', 'files/' + row.aId, { fields: 'parents' });
    oldParents = (cur.parents || []).filter(function (p) { return p !== parentRow.aId; });
    query.addParents = parentRow.aId;
    if (oldParents.length) query.removeParents = oldParents.join(',');
  }
  drive_('patch', 'files/' + row.aId, query, body);
  if (state.aActual) state.aActual[row.aId] = { name: it.name, parent: parentRow.aId, mime: act ? act.mime : '', target: act ? act.target : '', md5: act ? act.md5 : '', size: act ? act.size : 0, b: act ? act.b : '' };
  if (row.aTarget === TARGET_GIVEN) row.aTarget = '';
  row.aPlace = wantPlace;
  const moved = !!query.addParents;
  const what = (moved ? '搬到「' + parentRow.name + '」' : '') + (body.name ? (moved ? '、' : '') + '改名（原本叫「' + curName + '」）' : '');
  row.name = it.name;
  row.bParent = it.parentId;
  state.dirty = true;
  state.stats.movedA++;
  log_(state, 'B 動了，A 跟著', it.name, what, row.aId, it.id);
}

/**
 * B 的捷徑 → A 同一個位置（TWIN02／TWIN03）：
 *   這一格是那個檔的「第一格」→ A 的真檔就放在這裡（placeRowFor_），A 不另放捷徑；這格以前有東西（A6 的捷徑）→ 搬 A 的 _已移除
 *   其他格 → 一支「指向 A 自己那份」的捷徑。
 *   目標在案場裡：A 那份還沒抄好 → 這輪先不建（下一輪）；舊版照抄的、指回 B 的、或 A 那份換過編號 → 新建一支，舊的搬進 A 的 _已移除
 *   目標不在案場（客戶從雲端硬碟挑進來的）：請 B 分享那個檔，把真檔抄到 A 這個位置
 */
function followShortcut_(state, it, row, parentRow) {
  if (!it.targetId) return; // Google 沒給指向：不亂建
  const inSite = !!state.bItems[it.targetId];
  if (inSite) {
    const t = state.byB[it.targetId];
    if (!t || !t.aId) { state.stats.waiting++; return; } // A 那份還沒抄好，下一輪再建
    const prim = primaryOf_(state, it.targetId);
    if (prim && prim.id === it.id) {
      const leftover = row.aId || markedA_(state, it.id);
      if (leftover && leftover !== t.aId) {
        if (stillInA_(state, leftover)) retireA_(state, leftover, it.id, '真檔放在這一格了，舊捷徑收起來');
        state.stats.fixedA++;
      }
      if (row.aId) setA_(state, row, '');
      if (row.kind !== KIND_PRIMARY || row.aTarget !== it.targetId || row.name !== it.name || row.bParent !== it.parentId) {
        row.kind = KIND_PRIMARY;
        row.aTarget = it.targetId;
        row.name = it.name;
        row.bParent = it.parentId;
        state.dirty = true;
      }
      return;
    }
    if (row.kind === KIND_PRIMARY) { row.kind = KIND_SHORTCUT; row.aTarget = ''; state.dirty = true; }
    if (!row.aId) {
      const marked = markedA_(state, it.id);
      if (marked) { setA_(state, row, marked); row.kind = KIND_SHORTCUT; } // 上一輪建了、對照表沒存到：先認它，下面再看指向對不對
    }
    if (row.aId && row.kind === KIND_SHORTCUT) {
      const act = state.aActual ? state.aActual[row.aId] : null;
      const pointsTo = act ? (act.mime === SHORTCUT_MIME ? act.target : '') : row.aTarget;
      if (pointsTo === t.aId) {
        if (row.aTarget !== t.aId) { row.aTarget = t.aId; state.dirty = true; }
        return placeLikeB_(state, it, row, parentRow);
      }
    }
    const old = row.aId;
    const made = (!old && adoptLocalShortcut_(state, it, t, parentRow)) || drive_('post', 'files', { fields: 'id' }, {
      name: it.name,
      mimeType: SHORTCUT_MIME,
      parents: [parentRow.aId],
      shortcutDetails: { targetId: t.aId },
      properties: marks_(state, it.id),
    });
    setA_(state, row, made.id);
    row.kind = KIND_SHORTCUT;
    row.aTarget = t.aId;
    row.name = it.name;
    row.bParent = it.parentId;
    if (old) {
      if (stillInA_(state, old)) retireA_(state, old, it.id, '換成指向 A 自己那份的捷徑');
      state.stats.fixedA++;
    } else {
      state.stats.shortcutsA++;
    }
    log_(state, old ? '捷徑換成指向 A 自己那份' : 'B 有新捷徑，A 建一支指向 A 那份', it.name, '放在「' + parentRow.name + '」裡', made.id, it.id);
    return;
  }

  // 目標不在案場資料夾裡：
  //   A 這支已經好好的（真檔、或指向 A 那份的捷徑——例如 B 的原檔不見、這支捷徑被收進 _已移除）→ 只跟著排位置
  if (row.aId && (row.kind === KIND_SHORTCUT_REAL || row.kind === KIND_SHORTCUT)) return placeLikeB_(state, it, row, parentRow);
  if (!row.aId && row.aTarget === TARGET_GONE) return; // 指的檔 B 也找不到了：不再每輪重試
  //   客戶挑進來的舊檔 → 請 B 分享那個檔，A 放一份真檔
  let made;
  try {
    made = drive_('post', 'files/' + it.targetId + '/copy', { fields: 'id' }, { name: it.name, parents: [parentRow.aId], properties: marks_(state, it.id) });
  } catch (e) {
    if (row.shareTried || !/回 (403|404)/.test(msg_(e))) {
      state.errors.push(msg_(e));
      log_(state, '抄到 A 失敗', it.name, msg_(e), '', it.id);
      return;
    }
    row.shareTried = true;
    try {
      callCheckCheck_('share', { id: it.targetId });
      Utilities.sleep(1500);
      made = drive_('post', 'files/' + it.targetId + '/copy', { fields: 'id' }, { name: it.name, parents: [parentRow.aId], properties: marks_(state, it.id) });
    } catch (e2) {
      if (/（404）/.test(msg_(e2)) && !row.aId) {
        row.aTarget = TARGET_GONE;
        state.dirty = true;
        log_(state, '捷徑指的檔不在了', it.name, 'B 也找不到這個檔，A 先不放（它回來了會再抄）', '', it.id);
        return;
      }
      state.errors.push(msg_(e2));
      log_(state, '抄到 A 失敗', it.name, msg_(e2), '', it.id);
      return;
    }
  }
  const old = row.aId;
  setA_(state, row, made.id);
  row.kind = KIND_SHORTCUT_REAL;
  row.aTarget = TARGET_REAL;
  row.name = it.name;
  row.bParent = it.parentId;
  if (old && stillInA_(state, old)) retireA_(state, old, it.id, '換成真檔');
  state.stats.copiedToA++;
  log_(state, 'B 的捷徑指到案場外的檔，A 放一份真檔', it.name, '放在「' + parentRow.name + '」裡', made.id, it.id);
}

/** 人丟進 A 時在原位置留的那支捷徑：B 的事件夾捷徑出現了 → 認它（搬到該在的位置、掛上 B 編號），不另建 */
function adoptLocalShortcut_(state, it, t, parentRow) {
  let found = null;
  try {
    const r = drive_('get', 'files', {
      q: "properties has { key='checkcheck_local_sc' and value='" + it.targetId + "' } and trashed = false",
      fields: 'files(id,name,parents,shortcutDetails)',
      pageSize: 10,
      spaces: 'drive',
    });
    found = (r.files || []).filter(function (f) { return !state.byA[f.id]; })[0] || null;
  } catch (e) { return null; }
  if (!found) return null;
  if (((found.shortcutDetails || {}).targetId || '') !== t.aId) {
    retireA_(state, found.id, it.id, 'A 那份換過編號，舊捷徑不用了');
    return null;
  }
  const query = { fields: 'id' };
  const cur = found.parents || [];
  if (cur.indexOf(parentRow.aId) < 0) {
    query.addParents = parentRow.aId;
    if (cur.length) query.removeParents = cur.join(',');
  }
  const props = marks_(state, it.id);
  props.checkcheck_local_sc = null;
  drive_('patch', 'files/' + found.id, query, { name: it.name, properties: props });
  return { id: found.id };
}

/** B 根底下的「_已移除」第一次出現在清單：A 自己先建過一個（放換下來的舊東西）→ 認它，不另建一個同名的 */
function adoptLocalRetired_(state, it) {
  if (it.parentId !== state.bRootId || it.name !== RETIRED_NAME) return null;
  const local = state.props.getProperty('aRetiredId');
  if (!local || state.byA[local] || !isAlive_(local)) return null;
  const props = marks_(state, it.id);
  props.checkcheck_local = null;
  drive_('patch', 'files/' + local, { fields: 'id' }, { properties: props });
  return { id: local };
}

/** A 的「_已移除」：B 的已經抄過來就用那個；沒有就在 A 根底下建一個只屬於 A 的 */
function aRetiredFolder_(state) {
  if (state.aRetiredId) return state.aRetiredId;
  let id = state.props.getProperty('aRetiredId');
  if (!id || !isAlive_(id)) {
    const mirrored = state.rows.filter(function (r) {
      return !r.dropped && r.kind === '資料夾' && r.bParent === state.bRootId && r.name === RETIRED_NAME && r.aId;
    })[0];
    if (mirrored) {
      id = mirrored.aId;
    } else {
      id = drive_('post', 'files', { fields: 'id' }, {
        name: RETIRED_NAME,
        mimeType: FOLDER_MIME,
        parents: [state.aRootId],
        properties: { checkcheck_site: state.bRootId, checkcheck_local: '1' },
      }).id;
    }
    state.props.setProperty('aRetiredId', id);
  }
  state.aRetiredId = id;
  return id;
}

/** 換下來的舊東西搬進 A 的「_已移除」（不刪），拿掉 B 編號記號（之後當成只屬於 A 的，不遞、不對照） */
function retireA_(state, aId, bId, why) {
  try {
    const folder = aRetiredFolder_(state);
    const cur = drive_('get', 'files/' + aId, { fields: 'id,name,parents' });
    const query = { fields: 'id' };
    const old = (cur.parents || []).filter(function (p) { return p !== folder; });
    if ((cur.parents || []).indexOf(folder) < 0) query.addParents = folder;
    if (old.length && query.addParents) query.removeParents = old.join(',');
    drive_('patch', 'files/' + aId, query, { properties: { checkcheck_site: state.bRootId, checkcheck_b: null, checkcheck_retired: bId || '1' } });
    if (state.byA[aId] && state.byA[aId].aId === aId) state.byA[aId] = undefined;
    state.stats.retiredA++;
    log_(state, '舊的搬進 A 的「_已移除」', cur.name || '', (why || '') + '（沒有刪，要找回去那裡找）', aId, bId);
  } catch (e) {
    state.errors.push(msg_(e));
  }
}

/** 這個 B 編號在 A 已經有一個（身上有記號、還沒對照）→ 回它的 A 編號（上一輪建了、對照表沒存到） */
function markedA_(state, bId) {
  const id = state.aByB ? state.aByB[bId] : '';
  return id && !state.byA[id] ? id : '';
}

/** 舊的那份 A 還有沒有（這輪點名過就看點名；沒點名就當有，搬的時候找不到只會記一筆錯） */
function stillInA_(state, aId) {
  return !state.aActual || !!state.aActual[aId];
}

/** A 這份不再對照 B（B 那份被搬出案場）：拿掉 B 編號記號 */
function unmarkA_(state, aId, bId) {
  try { drive_('patch', 'files/' + aId, { fields: 'id' }, { properties: { checkcheck_site: state.bRootId, checkcheck_b: null, checkcheck_retired: bId || '1' } }); } catch (e) { /* 記號拿不掉：下次全面檢查再說 */ }
}

/** A 裡這支建的東西都帶記號；用記號一次點名全部還活著的（連名字、位置、捷徑指向一起拿）。點不完回 null */
function listAliveA_(state) {
  const alive = {};
  let pageToken = null;
  do {
    const r = drive_('get', 'files', {
      q: "properties has { key='checkcheck_site' and value='" + state.bRootId + "' } and trashed = false",
      fields: 'nextPageToken,files(id,name,parents,mimeType,md5Checksum,size,properties,shortcutDetails)',
      pageSize: 1000,
      spaces: 'drive',
      pageToken: pageToken,
    });
    (r.files || []).forEach(function (f) {
      alive[f.id] = {
        name: f.name, parent: (f.parents || [])[0] || '', mime: f.mimeType || '',
        target: (f.shortcutDetails || {}).targetId || '', md5: f.md5Checksum || '', size: Number(f.size || 0),
        b: (f.properties || {}).checkcheck_b || '',
      };
    });
    pageToken = r.nextPageToken || null;
  } while (pageToken && !timeUp_(state));
  return pageToken ? null : alive; // 沒點完就不下結論
}

// ═══════════════════════════ 對照表與帳本 ═══════════════════════════

function load_() {
  const props = PropertiesService.getScriptProperties();
  const ledgerId = props.getProperty('ledgerId');
  if (!ledgerId) throw new Error('還沒安裝：請先執行 setup');
  const ss = SpreadsheetApp.openById(ledgerId);
  const state = {
    props: props,
    ledgerSheet: ss.getSheetByName(LEDGER_SHEET),
    mapSheet: ss.getSheetByName(MAP_SHEET),
    ledgerId: ledgerId,
    aRootId: props.getProperty('aRootId'),
    bRootId: props.getProperty('bRootId'),
    rows: [], byA: {}, byB: {}, outside: {},
    bItems: {}, aActual: null, aRetiredId: null,
    retry: {}, retryDirty: false, retryPrev: {}, tried: {}, mirrorFailed: false, aByB: null, keepListing: false,
    scByTarget: {}, primary: {}, retiredMemo: {},
    dirty: false, logs: [], errors: [],
    stats: { copiedToA: 0, givenToB: 0, movedA: 0, reportedToB: 0, restored: 0, skipped: 0, shortcutsA: 0, fixedA: 0, retiredA: 0, waiting: 0, versionsToA: 0, versionsToB: 0, retryPending: 0 },
    started: Date.now(),
    newACursor: null,
  };
  const values = state.mapSheet.getDataRange().getDisplayValues(); // 用畫面上看到的字，避免被轉成日期
  for (let i = 1; i < values.length; i++) {
    const v = values[i];
    if (!v[1]) continue;
    const row = { kind: String(v[0]), bId: String(v[1]), aId: String(v[2] || ''), name: String(v[3]), bParent: String(v[4] || ''), aTarget: String(v[6] || ''), bVer: String(v[7] || ''), aVer: String(v[8] || ''), aPlace: String(v[9] || ''), everA: true };
    state.rows.push(row);
    state.byB[row.bId] = row;
    if (row.aId) state.byA[row.aId] = row;
  }
  try { state.retry = JSON.parse(props.getProperty('retryQ') || '{}') || {}; } catch (e) { state.retry = {}; }
  return state;
}

function save_(state) {
  if (state.dirty) {
    const now = new Date();
    const live = state.rows.filter(function (r) { return !r.dropped; });
    const data = [MAP_HEADER].concat(live.map(function (r) { return [r.kind, r.bId, r.aId, r.name, r.bParent, now, r.aTarget || '', r.bVer || '', r.aVer || '', r.aPlace || '']; }));
    state.mapSheet.getRange('A:E').setNumberFormat('@'); // 純文字：名稱像「2026-09」不會被當成日期
    state.mapSheet.getRange('G:J').setNumberFormat('@');
    state.mapSheet.clearContents();
    state.mapSheet.getRange(1, 1, data.length, MAP_HEADER.length).setValues(data);
    state.dirty = false;
  }
  if (state.logs.length) {
    state.ledgerSheet.getRange('B:F').setNumberFormat('@');
    state.ledgerSheet.getRange(state.ledgerSheet.getLastRow() + 1, 1, state.logs.length, LEDGER_HEADER.length).setValues(state.logs);
    state.logs = [];
  }
  if (state.retryDirty) {
    state.props.setProperty('retryQ', JSON.stringify(state.retry));
    state.retryDirty = false;
  }
  state.stats.retryPending = Object.keys(state.retry).length;
  // 對照表存好了，才往前推「A 看到哪」
  if (state.newACursor) {
    state.props.setProperty('aCursor', state.newACursor);
    state.newACursor = null;
  }
}

function putRow_(state, row) {
  if (row.aTarget === undefined) row.aTarget = '';
  if (row.bVer === undefined) row.bVer = '';
  if (row.aVer === undefined) row.aVer = '';
  if (row.aPlace === undefined) row.aPlace = '';
  state.rows.push(row);
  state.byB[row.bId] = row;
  if (row.aId) { state.byA[row.aId] = row; row.everA = true; }
  state.dirty = true;
  return row;
}

function setA_(state, row, aId) {
  if (row.aId && state.byA[row.aId] === row) state.byA[row.aId] = undefined;
  row.aId = aId || '';
  if (aId) { state.byA[aId] = row; row.everA = true; }
  state.dirty = true;
}

function setB_(state, row, bId) {
  const old = row.bId;
  if (state.byB[old] === row) state.byB[old] = undefined;
  row.bId = bId;
  state.byB[bId] = row;
  state.rows.forEach(function (r) { if (r.bParent === old) r.bParent = bId; });
  state.dirty = true;
}

function dropRow_(state, row) {
  row.dropped = true;
  if (state.byB[row.bId] === row) state.byB[row.bId] = undefined;
  if (row.aId && state.byA[row.aId] === row) state.byA[row.aId] = undefined;
  state.dirty = true;
}

function subtree_(state, root) {
  const out = [root];
  for (let i = 0; i < out.length; i++) {
    const id = out[i].bId;
    state.rows.forEach(function (r) { if (!r.dropped && (r.bParent === id || r.aPlace === id) && out.indexOf(r) < 0) out.push(r); });
  }
  return out;
}

function depth_(state, row) {
  let d = 0;
  let cur = row;
  while (cur && cur.bParent && d < 40) { cur = state.byB[cur.bParent]; d++; }
  return d;
}

function marks_(state, bId) {
  return { checkcheck_site: state.bRootId, checkcheck_b: bId };
}

/** 人丟進 A 的檔、資料夾，遞給 B 之後也掛上記號（這支只改 A 自己的檔） */
function markA_(state, aId, bId) {
  try { drive_('patch', 'files/' + aId, { fields: 'id' }, { properties: marks_(state, bId) }); } catch (e) { /* 記號掛不上，全面檢查時會再補 */ }
}

function log_(state, action, name, note, aId, bId) {
  state.logs.push([new Date(), action, name || '', note || '', aId || '', bId || '']);
}

function timeUp_(state) {
  return Date.now() - state.started > BUDGET_MS;
}

function isAlive_(id) {
  try { return !drive_('get', 'files/' + id, { fields: 'trashed' }).trashed; } catch (e) { return false; }
}

function msg_(e) {
  return String((e && e.message) || e).slice(0, 300);
}

// ═══════════════════════════ 連線 ═══════════════════════════

/** A 自己的雲端硬碟（用 A 的權限）。只有 get／post／patch，沒有刪除。 */
function drive_(method, path, query, body) {
  const q = query
    ? '?' + Object.keys(query)
        .filter(function (k) { return query[k] !== undefined && query[k] !== null; })
        .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]); })
        .join('&')
    : '';
  const opt = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body !== undefined) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const res = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/' + path + q, opt);
  const code = res.getResponseCode();
  const text = res.getContentText();
  if (code >= 300) throw new Error('雲端硬碟 ' + path + ' 回 ' + code + '：' + text.slice(0, 200));
  return text ? JSON.parse(text) : {};
}

/** 跟 CheckCheck 講話（帶通關碼）。CheckCheck 只能動 B。 */
function callCheckCheck_(action, payload) {
  const res = UrlFetchApp.fetch(CHECKCHECK_URL + '/api/drive-twin', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + passcode_() },
    payload: JSON.stringify(Object.assign({ action: action }, payload || {})),
    muteHttpExceptions: true,
  });
  let json = {};
  try { json = JSON.parse(res.getContentText() || '{}'); } catch (e) { json = {}; }
  if (res.getResponseCode() >= 300 || !json.ok) {
    const err = new Error('CheckCheck ' + action + ' 沒成功（' + res.getResponseCode() + '）：' + (json.error || res.getContentText().slice(0, 200)));
    err.status = res.getResponseCode(); // 400／403／409＝不肯；其他＝之後再試（refused_）
    err.code = json.code || '';
    err.body = json;
    throw err;
  }
  return json;
}
