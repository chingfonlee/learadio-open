// 系統暫停時的主播放鍵：node tools/tests/behavior/play-button.test.mjs
import { setup, st, STATIONS, playing, btn } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('播放鍵');
const PLAY = ['播放', 'play'], STOP = ['停止', 'stop'];
const settle = p => p.waitForTimeout(250);
const loads = p => p.evaluate(() => window.__loads);
const status = p => p.textContent('#nowStatus');
async function start(p) {
  await p.evaluate(() => { window.__loads = 0; audio.addEventListener('loadstart', () => window.__loads++); selectStation('s1'); });
  await playing(p); await settle(p);
}
const systemPause = async p => { await p.evaluate(() => audio.pause()); await settle(p); };
const isPlaying = p => playing(p).then(() => true, () => false);

await scenario('1a 系統暫停後點一下重新連線', {}, async p => {
  await start(p);
  eq(await btn(p), STOP, '播放中顯示停止');
  await systemPause(p);
  eq(await btn(p), PLAY, '系統暫停後顯示播放');
  eq(await status(p), '已暫停，輕觸播放繼續', '狀態列為已暫停');
  ok(await p.evaluate(() => !document.body.classList.contains('playing')), '播放中樣式移除');
  const n = await loads(p);
  await p.waitForTimeout(2600);
  eq([await loads(p), await p.evaluate(() => audio.paused)], [n, true], '系統暫停後不自動重連');
  await p.click('#btnPlay');
  ok(await isPlaying(p), '點一下後恢復播放'); await settle(p);
  ok(await loads(p) > n, '是重新連線（有新的載入）');
  eq(await btn(p), STOP, '恢復後顯示停止');
});

await scenario('1b 系統自行恢復、手動停止', {}, async p => {
  await start(p);
  await systemPause(p);
  await p.evaluate(() => audio.play()); await settle(p);
  eq(await btn(p), STOP, '系統恢復播放後顯示停止');
  await p.click('#btnPlay'); await settle(p);
  eq([await btn(p), await p.evaluate(() => [wantPlay, audio.paused])], [PLAY, [false, true]], '播放中按一下就手動停止');
  await p.click('#btnPlay'); await playing(p); await systemPause(p);
  await p.evaluate(() => userPause()); await settle(p);
  eq(await btn(p), PLAY, '系統暫停中再手動停止（鎖屏停止）仍顯示播放');
  await p.click('#btnPlay');
  ok(await isPlaying(p), '之後按一下可再播放'); await settle(p);
  eq(await btn(p), STOP, '顯示停止');
});

await scenario('1c 回前景自動重連', {}, async p => {
  await start(p); await p.waitForTimeout(1600);
  await systemPause(p);
  const n = await loads(p);
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  ok(await isPlaying(p), '回前景後自動恢復'); await settle(p);
  eq([await loads(p) > n, await btn(p)], [true, STOP], '有重新連線且顯示停止');
});

await scenario('1d 網路恢復自動重連', {}, async p => {
  await start(p); await p.waitForTimeout(1600);
  await systemPause(p);
  eq(await btn(p), PLAY, '系統暫停後顯示播放');
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  ok(await isPlaying(p), '網路恢復後自動恢復'); await settle(p);
  eq(await btn(p), STOP, '顯示停止');
});

await scenario('1e 重試中', { stations: [...STATIONS, st('bad', 'g_a', 'e404')] }, async p => {
  await start(p);
  await systemPause(p);
  const r = await p.evaluate(() => {
    scheduleRetry('test');
    const b = document.getElementById('btnPlay');
    return [retryPending, b.getAttribute('aria-label')];
  });
  eq(r, [true, '停止'], '系統暫停後進入重試排程：顯示停止');
  ok(await isPlaying(p), '重試後恢復播放');
  await p.evaluate(() => selectStation('bad'));
  await p.waitForFunction(() => retryPending);
  eq(await btn(p), STOP, '連線失敗重試中顯示停止');
  await p.click('#btnPlay'); await settle(p);
  eq([await btn(p), await p.evaluate(() => [wantPlay, retryPending])], [PLAY, [false, false]], '重試中按一下即停止重試');
});

await scenario('1f 換台換源不誤判', {}, async p => {
  await start(p);
  await p.evaluate(() => {
    window.__seen = [];
    const b = document.getElementById('btnPlay');
    new MutationObserver(() => window.__seen.push(b.getAttribute('aria-label'))).observe(b, { attributes: true, attributeFilter: ['aria-label'] });
  });
  for (let i = 0; i < 3; i++) { await p.click('#btnNext'); await playing(p); await settle(p); }
  await p.evaluate(() => { step(1); step(1); step(-1); });
  await playing(p); await settle(p);
  await p.evaluate(() => { cur().url = 'https://stream.test/changed.wav'; connectAndPlay('換源'); });
  await playing(p); await settle(p);
  await p.evaluate(() => { const s = document.getElementById('selEngine'); s.value = 'hlsjs'; s.onchange({ target: s }); });
  await playing(p); await settle(p);
  eq(await p.evaluate(() => window.__seen.filter(x => x !== '停止')), [], '換台、換源、切換引擎期間按鈕不曾變成播放');
  eq(await btn(p), STOP, '最後顯示停止');
  eq(await status(p), '播放中', '狀態列為播放中');
});

await scenario('1g 系統暫停中換台', {}, async p => {
  await start(p); await systemPause(p);
  eq(await btn(p), PLAY, '系統暫停後顯示播放');
  await p.click('#btnNext');
  ok(await isPlaying(p), '換台後播放'); await settle(p);
  eq(await btn(p), STOP, '換台後顯示停止');
});

await scenario('1i 剛連線 1 秒內就被系統暫停', {}, async p => {
  await start(p); await systemPause(p);
  await p.evaluate(() => { lastConnect.at = Date.now(); document.getElementById('btnPlay').click(); });   // 固定成「連線後 1 秒內點擊」
  await p.waitForTimeout(600);
  eq([await p.evaluate(() => audio.paused), await btn(p)], [false, STOP], '點一下就恢復播放（不被防連點略過）');
});

await scenario('1h 英文介面',{ lang: 'en' }, async p => {
  await start(p); await systemPause(p);
  eq(await btn(p), ['Play', 'play'], '系統暫停後顯示 Play');
});

await done();
