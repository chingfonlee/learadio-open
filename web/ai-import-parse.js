/* AI 匯入：貼回文字的寬容解析器（純函式，不依賴 DOM 與 app.js）。
   瀏覽器：全域 LRAI；Node：module.exports。格式版本見 docs/AI-PROMPT-IMPORT-DESIGN.md 第五節。
   不 eval、不解讀任何文字中的指令。 */
(function (g) {
  'use strict';
  const NAME_MAX = 80, GROUP_MAX = 40, LINE_SHOW_MAX = 200;
  const URL_MAX = 2048, LINE_MAX = 8000, INPUT_MAX_CHARS = 200000, INPUT_MAX_LINES = 5000, NOTE_NAME_MAX = 40;
  const PRIVATE_SUFFIX = /\.(?:lan|home\.arpa|localdomain|intranet|corp|home|private)$/;

  /* 內網／本機／純 IP 主機（回傳 true 表示應擋） */
  function isPrivateHost(hostname) {
    let h = String(hostname == null ? '' : hostname).trim().toLowerCase();
    if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
    h = h.replace(/\.+$/, '');
    if (!h) return true;
    if (h.indexOf(':') >= 0) return true;                       // IPv6（含 ::1）一律視為純 IP
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return true;         // IPv4 純 IP（含 127.x、10.x、172.16-31.x、192.168.x、169.254.x、0.0.0.0）
    if (/^(0x[0-9a-f]+|\d+)$/.test(h)) return true;             // 十進位／十六進位單一數字寫法的 IP
    if (h === 'localhost' || h.endsWith('.localhost')) return true;
    if (h.endsWith('.local') || h.endsWith('.internal')) return true;
    if (h === 'home.arpa' || PRIVATE_SUFFIX.test(h)) return true;   // 常見內網網域；只擋字面名稱，不解析 DNS（見設計文件第八節）
    if (h.indexOf('.') < 0) return true;                        // 無點的單一標籤主機名（內網常見）
    return false;
  }

  function defaultValidateUrl(raw) {
    let u; try { u = new URL(raw); } catch (e) { return { label: '網址格式不正確', msg: '網址格式不正確' }; }
    if (u.protocol !== 'https:') return { label: '網址不是 https://', msg: '只支援 https:// 網址' };
    return null;
  }

  const stripCtl = s => s.replace(/[\x00-\x1f\x7f]/g, ' ');
  const clip = (s, n) => Array.from(s).slice(0, n).join('');
  const showLine = s => clip(s, LINE_SHOW_MAX);

  function normUrl(raw) {
    const s = String(raw || '').replace(/[\x00-\x20\x7f]/g, '');
    try { return new URL(s).href; } catch (e) { return s; }
  }

  /* 去掉網址結尾的標點與不成對的括號：括號數量只算一次，從尾端單趟掃描（線性） */
  const TRAIL = new Set(Array.from('.,;:!?\'"*`>、。，；：！？」』）】》'));
  function trimUrl(u) {
    let o = 0, c = 0, so = 0, sc = 0, co = 0, cc = 0;
    for (let i = 0; i < u.length; i++) {
      const ch = u.charCodeAt(i);
      if (ch === 40) o++; else if (ch === 41) c++; else if (ch === 91) so++; else if (ch === 93) sc++; else if (ch === 123) co++; else if (ch === 125) cc++;
    }
    let end = u.length;
    while (end > 0) {
      const ch = u[end - 1];
      if (TRAIL.has(ch)) { end--; continue; }
      if (ch === ')' && c > o) { c--; end--; continue; }
      if (ch === ']' && sc > so) { sc--; end--; continue; }
      if (ch === '}' && cc > co) { cc--; end--; continue; }
      break;
    }
    return u.slice(0, end);
  }

  /* 名稱清理：去粗體星號、引號、反引號、頭尾分隔符號 */
  function cleanName(s) {
    s = stripCtl(s).replace(/\*+/g, '').replace(/`/g, '');
    s = s.replace(/^[\s"'“”‘’「」『』]+|[\s"'“”‘’「」『』]+$/g, '');
    s = s.replace(/^[\s\-–—:：|｜]+|[\s\-–—:：|｜,，]+$/g, '');
    s = s.replace(/^[\s"'“”‘’「」『』]+|[\s"'“”‘’「」『』]+$/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  const CAT_RE = /^#+\s*(?:分類|分类|category|group)\s*[:：]\s*(.*)$/i;
  /* 來源／說明行（不匯入、歸入「說明文字已略過」）：行首標籤 + 分隔符，可有項目符號、編號與粗體星號。
     (1) 標籤後接 : ： | ｜ 即成立；(2) 標籤後接破折號時，來源類標籤要求後面像網址或網域（避免誤傷 `Source – Radio One | https://…`），說明類標籤不限；
     (3) Data from／Retrieved from／Via 等片語，後面必須直接是網址或網域（避免誤傷 `Data From Jazz | …`、`Via Radio | …`）。 */
  const SRC_LBL = String.raw`(?:(?:data\s+)?sources?(?:\s+(?:urls?|links?|used|list))?|references?|refs?|[资資]料[来來]源|[来來]源(?:[網网]址|[連链][結接])?|參考(?:[资資]料|[来來]源|[網网]址)?|参考(?:资料|来源|网址)?)`;
  const NOTE_LBL = String.raw`(?:notes?|disclaimers?|warnings?|caution|備註|备注|注意|說明|说明|免責聲明|免责声明|警告)`;
  /* v164 其他說明標籤：致謝、官網、更多電台、小提醒等（行首標籤＋分隔符才成立） */
  const EXTRA_LBL = String.raw`(?:credits?|web\s?site|home\s?page|tips?|see\s+also|further\s+reading|官網|官网|官方網站|官方网站|更多[電电]台|更多[電电]臺)`;
  const PHRASE_LBL = String.raw`(?:data\s+from|retrieved\s+from|sourced\s+from|found\s+via|via|compiled\s+from|taken\s+from|thanks\s+to|visit|more\s+at|powered\s+by|found\s+at|data\s+courtesy\s+of|see\s+also)`;
  const URLISH = String.raw`(?=(?:https?:\/\/|www\.|[\w-]+(?:\.[\w-]+)+(?:[\/\s:)]|$)))`;
  const PAREN = String.raw`(?:[\s*_]*[(（][^)）]{0,40}[)）])?`;      // `Sources (verified):` 標籤後的括號註記
  const ANY_LBL = SRC_LBL + '|' + NOTE_LBL + '|' + EXTRA_LBL;
  /* v165：只接 `:`／`：` 的說明標籤（不接 `|`，避免誤傷名稱剛好叫 Updated 的電台）；其中 links／resources／reference list／learn more 也可獨立成行開啟說明區段 */
  const SECTION_LBL = String.raw`links?|resources?|reference\s+list|learn\s+more`;
  const MORE_LBL = SECTION_LBL + String.raw`|last\s+(?:checked|updated|verified)|updated`;
  const PHRASE2 = String.raw`(?:please\s+(?:verify|check|see|visit)(?:\s+(?:at|on|here))?|(?:information|info)\s+from|for\s+more\s+(?:radio\s+)?(?:stations|info(?:rmation)?|details)\s*[,，]?\s+(?:visit|see|go\s+to)|stream\s+list\s+courtesy\s+of|full\s+list\s+at)`;
  const SRC_RES = [
    new RegExp(String.raw`^[\s*_]*(?:` + ANY_LBL + ')' + PAREN + String.raw`[\s*_]*[:：|｜]`, 'i'),
    new RegExp(String.raw`^[\s*_]*(?:` + SRC_LBL + '|' + EXTRA_LBL + ')' + PAREN + String.raw`[\s*_]*[–—-]+\s*` + URLISH, 'i'),
    new RegExp(String.raw`^[\s*_]*` + NOTE_LBL + String.raw`[\s*_]*[–—-]+`, 'i'),
    new RegExp(String.raw`^[\s*_]*` + PHRASE_LBL + String.raw`(?:[\s*_]*[:：|｜]\s*|\s+)` + URLISH, 'i'),
    new RegExp(String.raw`^[\s*_]*(?:詳見|详见)(?:[\s*_]*[:：]\s*|\s*)` + URLISH, 'i'),
    new RegExp(String.raw`^[\s*_]*(?:data\s+)?courtesy\s+of\b(?![^|｜]*[|｜])`, 'i'),             // `Courtesy of Someone`；有 | 者（`Courtesy of Jazz | url`）是電台
    new RegExp(String.raw`^[\s*_]*\[\s*(?:` + ANY_LBL + String.raw`)\s*\]\(`, 'i'),   // [Source](https://…)
    /* v165 */
    new RegExp(String.raw`^[\s*_]*(?:` + MORE_LBL + ')' + PAREN + String.raw`[\s*_]*[:：]`, 'i'),                       // Links: ／Resources: ／Last checked: ／Updated: ／Learn more:
    new RegExp(String.raw`^[\s*_]*` + PHRASE2 + String.raw`(?:[\s*_]*[:：|｜]\s*|\s+)` + URLISH, 'i'),                   // Please verify at <url>、Information from <url>、For more stations, visit <url>
    new RegExp(String.raw`^[\s*_]*(?:please\s+)?check\s+(?=(?:https?:\/\/|www\.)[^\s|｜]*\s+for\b)`, 'i'),                // Check <url> for updates
    new RegExp(String.raw`^[\s*_]*(?:last\s+)?(?:verified|checked|updated|retrieved|accessed|confirmed)\s+(?:on|at)\b[^|｜]{0,60}?\b(?:via|from|at|using|by|on)\s+` + URLISH, 'i'),   // Verified on … via <url>
    new RegExp(String.raw`^[\s*_]*(?:last\s+)?(?:updated|checked|verified)\s+(?:on\s+)?[\d./-]{6,10}[\s*_]*[:：]`, 'i'),   // Updated 2025-03-01: …
    new RegExp(String.raw`^[\s*_]*以上[^|｜]{0,8}?(?:來自|来自|取自|整理自|參考自|参考自)[\s*_]*[:：]?\s*` + URLISH),   // 以上資料來自 <url>
    new RegExp(String.raw`^[\s*_]*(?:please\s+)?notes?\s+that\b(?![^|｜]*[|｜])`, 'i'),                                     // Note that …（句子型；有 | 者是電台）
    new RegExp(String.raw`^[\s*_]*[(（][\s*_]*(?:` + ANY_LBL + '|' + MORE_LBL + ')' + PAREN + String.raw`[\s*_]*[:：|｜].*[)）][\s*_]*$`, 'i'),   // (Source: <url>) 整行括號包住的來源
  ];
  /* 獨立一行只有標籤（可有 # 標題、粗體、冒號）：進入「說明區段」 */
  const STANDALONE_RE = new RegExp(String.raw`^[\s*_]*(?:` + ANY_LBL + '|' + SECTION_LBL + ')' + PAREN + String.raw`[\s*_]*[:：]?[\s*_]*$`, 'i');
  const LEAD_RE = /^(?:[\s>#]|\p{Extended_Pictographic}|[️‍⃣])+/u;   // 行首引用符號、# 標題、emoji
  const isSourceLine = l => SRC_RES.some(re => re.test(l));
  /* 判斷標籤用的版本：反覆剝掉行首的引用符號、#、emoji 與項目符號（不影響名稱本身的解析） */
  function labelProbe(l) { for (let i = 0; i < 3; i++) l = l.replace(LEAD_RE, '').replace(BULLET_RE, ''); return l; }
  const SRC_REASON = '來源說明', NOTE_REASON = '說明文字';
  const DUP_REASON = '網址重複（同批已出現）', EXIST_REASON = '網址重複（已在清單中）';
  const GENERIC_LINK = /^(?:listen|play|stream|link|website|here|click here|收聽|試聽|連結|點此)$/i;   // Markdown 連結文字是泛用字時，改用連結前的文字當名稱
  const SENTENCE_RE = /[。？！?!，]|\.(?:\s|$)/;
  const BULLET_RE = /^(?:[-*•・]\s+|\d{1,3}\s*[.)、]\s+)/;
  const URL_RE = /https?:\/\/[^\s<>"'`|｜「」『』（）]+/i;
  const MD_RE = /\[([^\]]{0,120})\]\(\s*<?(https?:\/\/[^\s)>]+)/i;

  function parseAiList(text, opts) {
    opts = opts || {};
    const validateUrl = typeof opts.validateUrl === 'function' ? opts.validateUrl : defaultValidateUrl;
    const max = Number.isInteger(opts.max) && opts.max > 0 ? opts.max : 30;
    const seen = new Set(), existing = new Set(), free = new Set();
    for (const u of (opts.existingUrls || [])) existing.add(normUrl(u));          // 與現有清單相同：略過（EXIST_REASON）
    for (const u of (opts.freeUrls || [])) free.add(normUrl(u));                  // v165：現有電台網址不占 max 額度（上限只計新電台）
    let fresh = 0;
    const out = { stations: [], skipped: [], truncated: false };
    if (typeof text !== 'string' || !text.trim()) return out;
    out.inputTruncated = false; out.processedLines = 0;

    /* 輸入上限：超過 200KB 或 5000 行的部分不處理（並標示），每行最多看 5000 字，避免貼入超大內容時卡住 */
    if (text.length > INPUT_MAX_CHARS) {
      text = text.slice(0, INPUT_MAX_CHARS); out.inputTruncated = true;
      const nl = text.lastIndexOf('\n'); if (nl > 0) text = text.slice(0, nl);   // 截斷處的半行不處理
    }
    let lines = text.replace(/\r\n?/g, '\n').split('\n');
    if (lines.length > INPUT_MAX_LINES) { lines = lines.slice(0, INPUT_MAX_LINES); out.inputTruncated = true; }
    out.processedLines = lines.length;

    let group = '', inNotes = false;   // inNotes：目前在「Sources／參考／來源」等說明區段內
    const skip = (line, reason, code, params) => out.skipped.push({ line: showLine(line), reason, code, params });

    for (const rawLine of lines) {
      let line = stripCtl(rawLine.length > LINE_MAX ? rawLine.slice(0, LINE_MAX) : rawLine).trim();
      if (!line) continue;
      if (/^(```|~~~)/.test(line)) continue;                    // 程式碼區塊標記本身
      const cat = line.match(CAT_RE);
      if (cat) { group = clip(cleanName(cat[1]), GROUP_MAX); inNotes = false; continue; }
      const original = line;
      line = line.replace(BULLET_RE, '').trim();
      if (/^[|｜]/.test(line)) { line = line.replace(/^[|｜]\s*/, '');if (/[|｜]$/.test(line)) line = line.slice(0, -1).trimEnd(); }   // Markdown 表格列：去掉行首行尾的 |
      const probe = labelProbe(line);
      if (original[0] === '#') inNotes = STANDALONE_RE.test(probe) || isSourceLine(probe);   // 標題行：來源類標題進入說明區段，其他標題離開
      else if (STANDALONE_RE.test(probe)) inNotes = true;                                    // 獨立一行 `Sources:`／`參考`／`See also`
      if (isSourceLine(line) || isSourceLine(probe)) { skip(original, SRC_REASON, 'source'); continue; }   // 來源說明：不匯入

      let name = '', url = '', hasSep = true;
      const md = line.indexOf('](') >= 0 ? line.match(MD_RE) : null;   // 沒有 `](` 就不可能是連結，省下對大量 [ 的掃描
      if (md) {
        url = md[2];
        name = /^https?:\/\//i.test(md[1].trim()) ? '' : md[1];
        if (!name.trim() || GENERIC_LINK.test(cleanName(name))) { const pre = line.slice(0, md.index); if (!name.trim() || cleanName(pre)) name = pre; }   // [網址](網址)、[Listen](網址) 的情況，改取連結前文字
      } else {
        const m = line.match(URL_RE);
        if (!m) { skip(original, '找不到 https:// 網址', 'noUrl'); continue; }
        url = m[0];
        const before = line.slice(0, m.index);
        const sep = before.search(/[|｜]/);
        hasSep = sep >= 0;
        name = hasSep ? before.slice(0, sep) : before;
      }
      if (url.length > URL_MAX) { skip(original, '網址太長', 'urlTooLong'); continue; }
      url = trimUrl(url);
      name = cleanName(name.length > 1000 ? name.slice(0, 1000) : name);   // 名稱最後只留 80 字，先截短可避免超長空白或符號串造成的正規式退化
      if (inNotes) {   // 說明區段：沒有名稱的網址（純網址、項目符號網址、名稱只是網域的連結）與無 | 的行都是說明；遇到有名稱的電台行即離開區段
        const bare = !name || (md && /^[\w-]+(?:\.[\w-]+)+(?:\/\S*)?$/.test(name));
        if (bare || (!md && !hasSep)) { skip(original, SRC_REASON, 'source'); continue; }
        inNotes = false;
      }
      if (!md && !hasSep && (Array.from(name).length > NOTE_NAME_MAX || SENTENCE_RE.test(name))) { skip(original, NOTE_REASON, 'note'); continue; }   // 無分隔符的長句或含句號：當說明文字

      const bad = validateUrl(url);
      if (bad) { skip(original, (bad.label || bad.msg || '網址不合規'), 'url', { label: bad.label || bad.msg || '網址不合規' }); continue; }
      let host = '', U;
      try { U = new URL(url); host = U.hostname; } catch (e) { skip(original, '網址格式不正確', 'urlFormat'); continue; }
      if (U.username || U.password) { skip(original, '網址含帳號密碼', 'urlCredentials'); continue; }
      if (isPrivateHost(host)) { skip(original, '內網、本機或純 IP 位址不接受', 'urlPrivate'); continue; }
      const key = normUrl(url);
      if (existing.has(key)) { skip(original, EXIST_REASON, 'dupExisting'); continue; }
      if (seen.has(key)) { skip(original, DUP_REASON, 'dupBatch'); continue; }
      const isFree = free.has(key);
      if (!isFree && fresh >= max) { out.truncated = true; skip(original, '超過單次上限 ' + max + ' 筆', 'overLimit', { max }); continue; }
      seen.add(key); if (!isFree) fresh++;

      const st = { name: clip(name, NAME_MAX), url };
      if (!st.name) { st.name = host; st.noName = true; }
      if (group) st.group = group;
      out.stations.push(st);
    }
    return out;
  }

  const LRAI = g.LRAI || {};
  LRAI.parseAiList = parseAiList;
  LRAI.SOURCE_REASON = SRC_REASON;
  LRAI.NOTE_REASON = NOTE_REASON;
  LRAI.DUP_REASON = DUP_REASON;
  LRAI.EXIST_REASON = EXIST_REASON;
  LRAI.LIMITS = { urlMax: URL_MAX, lineMax: LINE_MAX, inputMaxChars: INPUT_MAX_CHARS, inputMaxLines: INPUT_MAX_LINES };
  LRAI.isPrivateHost = isPrivateHost;
  g.LRAI = LRAI;
  if (typeof module !== 'undefined' && module.exports) module.exports = LRAI;
})(typeof window !== 'undefined' ? window : globalThis);
