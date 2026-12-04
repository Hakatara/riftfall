import { LEVELS } from './levels.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.panels = ['menu', 'pausePanel', 'resultPanel', 'overPanel', 'winPanel', 'settingsPanel', 'helpPanel'].reduce((a, k) => { a[k] = $(k); return a; }, {});
    this.scoreShown = 0;
    this.buildCards();
    this.buildRealmList();
    this.bind();
  }

  buildRealmList() {
    const host = $('realmList');
    host.innerHTML = '';
    for (const lv of LEVELS) {
      const li = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = `${lv.name}.`;
      li.append(name, ` ${lv.hazardInfo}`);
      host.appendChild(li);
    }
  }

  buildCards() {
    const host = $('cards');
    host.innerHTML = '';
    this.cards = LEVELS.map((lv, i) => {
      const b = document.createElement('button');
      b.className = `card card-${lv.key}`;
      b.innerHTML = `
        <span class="card-num">${lv.boss ? 'BOSS' : `REALM ${lv.id}`}</span>
        <span class="card-name">${lv.name}</span>
        <span class="card-diff">${lv.difficulty}</span>
        <span class="card-goal">${lv.boss ? `${lv.hp.toLocaleString('en-US')} HP` : `${lv.goal} lines`}</span>
        <span class="card-best" id="best${i}"></span>
        <span class="card-lock" aria-hidden="true"></span>`;
      b.addEventListener('click', () => this.h.onSelectLevel(i));
      b.addEventListener('pointerenter', () => this.h.onHoverLevel(i));
      b.addEventListener('focus', () => this.h.onHoverLevel(i));
      host.appendChild(b);
      return b;
    });
  }

  refreshCards(save) {
    this.cards.forEach((c, i) => {
      const locked = i > save.unlocked;
      c.classList.toggle('locked', locked);
      c.disabled = locked;
      $(`best${i}`).textContent = save.best[i] ? `Best ${fmt(save.best[i])}` : '';
    });
    $('btnPlay').textContent = save.unlocked > 0 && save.unlocked < LEVELS.length ? `Continue: Realm ${save.unlocked + 1}` : 'Start the journey';
  }

  bind() {
    const on = (id, fn) => $(id).addEventListener('click', () => { this.h.onClick(); fn(); });
    on('btnPlay', () => this.h.onPlay());
    on('btnHelp', () => this.show('helpPanel'));
    on('btnSettings', () => this.show('settingsPanel'));
    on('btnHelpBack', () => this.hide('helpPanel'));
    on('btnSettingsBack', () => this.hide('settingsPanel'));
    on('btnResume', () => this.h.onResume());
    on('btnRestart', () => this.h.onRestart());
    on('btnQuit', () => this.h.onQuit());
    on('btnPauseSettings', () => this.show('settingsPanel'));
    on('btnNext', () => this.h.onNext());
    on('btnReplay', () => this.h.onRestart());
    on('btnResultQuit', () => this.h.onQuit());
    on('btnRetry', () => this.h.onRestart());
    on('btnOverQuit', () => this.h.onQuit());
    on('btnWinAgain', () => this.h.onPlayAgain());
    on('btnWinQuit', () => this.h.onQuit());
    on('btnUnlock', () => this.h.onUnlockAll());
    on('btnMute', () => this.h.onToggleMute());
    $('musicVol').addEventListener('input', (e) => this.h.onMusicVol(e.target.value / 100));
    $('sfxVol').addEventListener('input', (e) => this.h.onSfxVol(e.target.value / 100));
    $('reduceMotion').addEventListener('change', (e) => this.h.onReduceMotion(e.target.checked));
    $('lowQuality').addEventListener('change', (e) => this.h.onLowQuality(e.target.checked));
  }

  loadSettings(s) {
    $('musicVol').value = Math.round(s.music * 100);
    $('sfxVol').value = Math.round(s.sfx * 100);
    $('reduceMotion').checked = !!s.reduceMotion;
    $('lowQuality').checked = !!s.lowQuality;
  }

  setMuteLabel(muted) { $('btnMute').textContent = muted ? 'Unmute' : 'Mute'; }

  show(name) { this.panels[name].classList.add('open'); }
  hide(name) { this.panels[name].classList.remove('open'); }
  hideAll() { for (const k of Object.keys(this.panels)) this.hide(k); }

  setHud(visible) { $('hud').classList.toggle('open', visible); $('touch').classList.toggle('open', visible); }

  setupHud(level, index, total) {
    $('hudRealm').textContent = level.boss ? 'FINAL REALM' : `REALM ${index + 1} OF ${total}`;
    $('hudName').textContent = level.name;
    $('hudHazard').textContent = level.hazardName;
    $('hudHazardInfo').textContent = level.hazardInfo;
    $('hudGoalLabel').textContent = level.boss ? 'WARDEN' : 'LINES';
    $('hudCombo').textContent = '';
    this.scoreShown = 0;
    $('bossBar').classList.toggle('open', !!level.boss);
    document.body.dataset.theme = level.key;
    this.clearWarn();
    this.setBadge('');
  }

  updateHud(game, level, director, dt) {
    this.scoreShown += (game.score - this.scoreShown) * (1 - Math.exp(-dt * 12));
    if (game.score - this.scoreShown < 1) this.scoreShown = game.score;
    $('hudScore').textContent = fmt(this.scoreShown);
    if (level.boss) {
      const pct = Math.ceil((director.boss.hp / director.boss.maxHp) * 100);
      $('hudGoal').textContent = `${pct}%`;
    } else $('hudGoal').textContent = `${Math.min(game.lines, level.goal)} / ${level.goal}`;
    $('hudTime').textContent = clock(game.time);
    const combo = Math.max(0, game.combo);
    $('hudCombo').textContent = combo > 0 ? `COMBO x${combo + 1}` : '';
    if (this.warnTotal) {
      this.warnLeft -= dt;
      $('warnFill').style.transform = `scaleX(${Math.max(0, this.warnLeft / this.warnTotal)})`;
      if (this.warnLeft <= 0) this.clearWarn();
    }
  }

  warn(title, hint, time, cls = '') {
    const w = $('warn');
    $('warnTitle').textContent = title;
    $('warnHint').textContent = hint;
    w.className = `open ${cls}`;
    this.warnTotal = time;
    this.warnLeft = time;
    $('warnFill').style.transform = 'scaleX(1)';
  }

  clearWarn() {
    $('warn').className = '';
    this.warnTotal = 0;
  }

  setBadge(text) {
    const b = $('badge');
    b.textContent = text;
    b.classList.toggle('open', !!text);
  }

  callout(text, px, py, cls = '') {
    const el = document.createElement('div');
    el.className = `callout ${cls}`;
    el.textContent = text;
    el.style.left = `${px}px`;
    el.style.top = `${py}px`;
    $('callouts').appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }

  bossHp(hp, maxHp) {
    const f = Math.max(0, hp / maxHp);
    $('bossFill').style.transform = `scaleX(${f})`;
    setTimeout(() => { $('bossGhost').style.transform = `scaleX(${f})`; }, 380);
    $('bossBar').classList.remove('hit');
    void $('bossBar').offsetWidth;
    $('bossBar').classList.add('hit');
  }

  bossPhase(p) { $('bossBar').dataset.phase = p; }

  taunt(text) {
    const el = $('taunt');
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  intro(level, index) {
    const el = $('intro');
    $('introNum').textContent = level.boss ? 'FINAL REALM' : `REALM ${index + 1}`;
    $('introName').textContent = level.name;
    $('introTag').textContent = level.tagline;
    $('introHazard').textContent = level.hazard || level.boss ? level.hazardInfo : level.hazardInfo;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  hideIntro() { $('intro').classList.remove('show'); }

  count(text) {
    const el = $('countdown');
    el.textContent = text;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }

  results(level, s, hasNext) {
    $('resTitle').textContent = 'Realm restored';
    $('resName').textContent = level.name;
    $('resScore').textContent = fmt(s.score);
    $('resBonus').textContent = `+${fmt(s.bonus)}`;
    $('resLines').textContent = s.lines;
    $('resTime').textContent = clock(s.time);
    $('resCombo').textContent = `x${s.combo + 1}`;
    $('resBig').textContent = s.quads;
    $('resBest').textContent = s.isBest ? 'New best for this realm' : `Best ${fmt(s.best)}`;
    $('btnNext').style.display = hasNext ? '' : 'none';
    this.show('resultPanel');
    $('btnNext').focus();
  }

  gameOver(level, s) {
    $('overName').textContent = level.name;
    $('overScore').textContent = fmt(s.score);
    $('overStat').textContent = level.boss
      ? `The Warden had ${Math.ceil(s.bossFrac * 100)}% of its health left.`
      : `You cleared ${s.lines} of ${level.goal} lines.`;
    this.show('overPanel');
    $('btnRetry').focus();
  }

  victory(s) {
    $('winScore').textContent = fmt(s.score);
    $('winTime').textContent = clock(s.time);
    $('winParry').textContent = s.parries;
    $('winBest').textContent = s.isBest ? 'New best run' : `Best ${fmt(s.best)}`;
    this.show('winPanel');
    $('btnWinAgain').focus();
  }

  setFatal(msg) {
    $('fatal').textContent = msg;
    $('fatal').classList.add('open');
  }
}
