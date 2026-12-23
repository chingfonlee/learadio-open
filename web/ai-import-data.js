/* AI 匯入：選單資料與提示詞產生（無 DOM 相依）。
 * 瀏覽器：全域 LRAI；Node：module.exports。 */
(function (g) {
  'use strict';
  var LRAI = g.LRAI = g.LRAI || {};

  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }

  // 語言：[英文名稱, 各語言自己的名稱]
  var LANG_RAW = [
    ['Arabic', 'العربية'],
    ['Bengali', 'বাংলা'],
    ['Bulgarian', 'Български'],
    ['Cantonese', '廣東話'],
    ['Chinese Simplified', '简体中文'],
    ['Chinese Traditional', '繁體中文'],
    ['Croatian', 'Hrvatski'],
    ['Czech', 'Čeština'],
    ['Danish', 'Dansk'],
    ['Dutch', 'Nederlands'],
    ['English', 'English'],
    ['Filipino', 'Filipino'],
    ['Finnish', 'Suomi'],
    ['French', 'Français'],
    ['German', 'Deutsch'],
    ['Greek', 'Ελληνικά'],
    ['Hebrew', 'עברית'],
    ['Hindi', 'हिन्दी'],
    ['Hungarian', 'Magyar'],
    ['Indonesian', 'Bahasa Indonesia'],
    ['Italian', 'Italiano'],
    ['Japanese', '日本語'],
    ['Korean', '한국어'],
    ['Malay', 'Bahasa Melayu'],
    ['Norwegian', 'Norsk'],
    ['Persian', 'فارسی'],
    ['Polish', 'Polski'],
    ['Portuguese', 'Português'],
    ['Romanian', 'Română'],
    ['Russian', 'Русский'],
    ['Serbian', 'Српски'],
    ['Spanish', 'Español'],
    ['Swedish', 'Svenska'],
    ['Tamil', 'தமிழ்'],
    ['Thai', 'ไทย'],
    ['Turkish', 'Türkçe'],
    ['Ukrainian', 'Українська'],
    ['Urdu', 'اردو'],
    ['Vietnamese', 'Tiếng Việt'],
    ['Catalan', 'Català'],
    ['Estonian', 'Eesti'],
    ['Latvian', 'Latviešu'],
    ['Lithuanian', 'Lietuvių'],
    ['Slovak', 'Slovenčina'],
    ['Slovenian', 'Slovenščina']
  ];

  var REGION_RAW = ('Caribbean, Central America, Central Asia, East Asia, Eastern Africa, Eastern Europe, Middle East, North Africa, North America, Northern Europe, Oceania, South America, South Asia, Southeast Asia, Southern Africa, Southern Europe, West Africa, Western Europe').split(', ');

  var GENRE_RAW = ('Alternative, Ambient, Blues, Business, Chillout, Christian, Classic Rock, Classical, Comedy, Country, Dance, Electronic, Folk, Funk, Hip Hop, House, Indie, Instrumental, Jazz, Kids, Latin, Lo-fi, Metal, News, Oldies, Opera, Pop, Punk, R&B, Reggae, Rock, Soul, Soundtrack, Sports, Talk, Techno, Traffic and Weather, Trance, Variety, World').split(', ');

  // 以程式排序（依 code unit 字母序），確保清單順序一致
  var langs = LANG_RAW.map(function (p) { return { en: p[0], native: p[1] }; })
    .sort(function (a, b) { return cmp(a.en, b.en); });
  LRAI.LANGUAGES = [{ en: '', native: '不限' }].concat(langs);
  LRAI.REGIONS = ['Any'].concat(REGION_RAW.slice().sort(cmp));
  LRAI.GENRES = ['Any'].concat(GENRE_RAW.slice().sort(cmp));

  var CTRL_RE = new RegExp('[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]', 'g');
  var MAX_QUERY = 100;
  var MAX_STATIONS = 30;

  LRAI.sanitizeQuery = function (text) {
    if (text == null) return '';
    var s = String(text)
      .replace(CTRL_RE, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var chars = Array.from(s);
    if (chars.length > MAX_QUERY) s = chars.slice(0, MAX_QUERY).join('').trim();
    return s;
  };

  LRAI.PROMPT_VERSION = 'prompt-v3';

  function cond(v) {
    var s = LRAI.sanitizeQuery(v);
    return (s === '' || s === 'Any') ? '' : s;
  }

  LRAI.buildPrompt = function (opts) {
    opts = opts || {};
    var query = LRAI.sanitizeQuery(opts.query);
    if (!query) return '';
    var parts = [];
    var language = cond(opts.language), region = cond(opts.region), genre = cond(opts.genre);
    if (language) parts.push('language: ' + language);
    if (region) parts.push('region: ' + region);
    if (genre) parts.push('genre: ' + genre);
    var head = 'Please search for internet radio stations matching this request: "' + query + '"' +
      (parts.length ? ' (' + parts.join('; ') + ')' : '') + '.';
    return [
      head,
      '',
      'Rules:',
      '1. Only list stream URLs that you actually found on a station\'s official site or in an internet radio directory, that point directly to a stream (the Icecast / Shoutcast / MP3 / AAC / HLS stream itself), and that start with https://. You cannot test playback, so do not refuse or leave a URL out just because you could not play it; the user will test each one afterwards.',
      '2. Do not list station website pages, playlist files (.pls, .m3u, .asx, .xspf), http:// URLs, or URLs that require a login.',
      '3. Do not guess URLs from memory, do not build URLs by pattern, and do not invent stations. Only list URLs you saw in a source.',
      '4. List at most ' + MAX_STATIONS + ' stations.',
      '5. Output only the list, one station per line, in the format "Station name | https://stream-url". Do not add numbering, explanations, or code block markers.',
      '6. After the list, on a separate final line starting with "Source:", name the website(s) these URLs came from. Write only website names, not full URLs.',
      '7. If you found no stream URL at all, output only the line "Source: none" and nothing else.',
      '',
      '[' + LRAI.PROMPT_VERSION + ']'
    ].join('\n');
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = LRAI;
})(typeof window !== 'undefined' ? window : globalThis);
