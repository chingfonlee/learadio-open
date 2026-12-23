// 定時停止與匯入預覽試聽：node tools/tests/behavior/sleep-preview.test.mjs
// 用 playwright 假時鐘（page.clock）快轉到定時到點，不真等。
import { setup, playing, btn, openAiPreview } from './lib.mjs';

const { ok, eq, scenario, done } = await setup('定時與試聽');
const AI = '試聽一 | https://stream.test/pv1.wav\n試聽二 | https://stream.test/pv2.wav';
const o = { clock: true };
const arm = async p => { await p.click('#btnSleep'); await p.click('#sleepPop [data-min="30"]'); return p.evaluate(() => sleepEnd); };
const play = async p => { await p.evaluate(() => selectStation('s1')); await playing(p); };
const pvBtn = p => p.locator('#impList li .pvbtn').first();
const preview = async p => {
  await openAiPreview(p, AI); await pvBtn(p).click();
  await p.waitForFunction(() => { const a = document.getElementById('pvAudio'); return !a.paused && a.currentTime > 0; });
};
const state = p => p.evaluate(() => {
  const a = document.getElementById('pvAudio');
  return { main: wantPlay || !audio.paused, pv: !a.paused || a.getAttribute('src') !== null, sleep: sleepEnd > 0 };
});
const armed = p => p.evaluate(() => document.getElementById('btnSleep').classList.contains('armed'));

await scenario('7a 主播放中按試聽，定時保留，到點全停', o, async p => {
  await play(p);
  const end = await arm(p);
  await preview(p);
  eq(await state(p), { main: false, pv: true, sleep: true }, '主播放器停、試聽中、定時保留');
  eq([await p.evaluate(() => sleepEnd), await armed(p)], [end, true], '結束時間不變、定時鈕仍標示');
  await p.clock.fastForward('29:00');
  eq(await state(p), { main: false, pv: true, sleep: true }, '到點前試聽照常');
  await p.clock.fastForward('01:05');
  await p.waitForTimeout(150);
  eq(await state(p), { main: false, pv: false, sleep: false }, '到點：主播放器與試聽都停、定時清除');
  eq([await pvBtn(p).textContent(), await p.textContent('#nowStatus'), await armed(p)], ['▶', '定時停止，已停止播放', false], '畫面狀態復位');
});

await scenario('7b 沒有主播放時，試聽到點也停', o, async p => {
  await arm(p);
  await preview(p);
  eq(await state(p), { main: false, pv: true, sleep: true }, '只有試聽中');
  await p.clock.fastForward('30:05');
  await p.waitForTimeout(150);
  eq(await state(p), { main: false, pv: false, sleep: false }, '到點：試聽停止');
  eq([await pvBtn(p).textContent(), await p.textContent('#nowStatus')], ['▶', '定時停止，已停止播放'], '按鈕與狀態列復位');
});

await scenario('7c 定時中主播放與試聽同時不在：先停試聽再到點', o, async p => {
  await play(p);
  await arm(p);
  await preview(p);
  await pvBtn(p).click();
  eq(await state(p), { main: false, pv: false, sleep: true }, '手動停試聽後定時仍在、主播放器不自動恢復');
  await p.clock.fastForward('30:05');
  eq(await state(p), { main: false, pv: false, sleep: false }, '到點清除定時');
});

await scenario('7d 試聽後再播主播放器，到點停主播放器', o, async p => {
  await play(p);
  const end = await arm(p);
  await preview(p);
  await p.evaluate(() => { document.getElementById('dlgImport').close(); document.getElementById('dlgAI').close(); });
  await p.click('#btnPlay'); await playing(p);
  eq(await p.evaluate(() => sleepEnd), end, '原定時仍有效');
  await p.clock.fastForward('30:05');
  await p.waitForTimeout(150);
  eq([await state(p), await btn(p)], [{ main: false, pv: false, sleep: false }, ['播放', 'play']], '到點停主播放器');
});

await scenario('7e 一般手動停止仍取消定時', o, async p => {
  await play(p); await arm(p);
  await p.click('#btnPlay');
  eq([await state(p), await armed(p)], [{ main: false, pv: false, sleep: false }, false], '主播放鍵停止：定時取消');
  await play(p); await arm(p);
  await p.evaluate(() => userPause(true));
  ok(!(await state(p)).sleep, '鎖屏暫停：定時取消');
});

await done();
