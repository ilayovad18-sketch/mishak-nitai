// מערכת משא ומתן דו-עמודית ל-4 סוגי עסקאות + אנימציית Walkout.
import { escapeHtml, clamp, pick, money, rint } from './util.js';
import { openModal, toast } from './ui-kit.js';
import { portraitHtml } from './art.js';
import { NATIONS, POS_HE, cardTier, rankClubs, playerValue } from './data.js';
import { completeTransfer, squadOf, transferWindowOpen } from './career.js';
import { sfx, speak } from './audio.js';

const ROLES = ['קריטי', 'חשוב', 'רוטציה', 'מחליף', 'עתידי'];
const BONUS = ['ללא', 'שערים', 'הופעות', 'תארים'];
const CLAUSES = ['מעבר מיידי', 'מעבר עתידי', 'השאלה חזרה', 'החלפת שחקנים', 'תשלום בתשלומים', 'בונוס הישגים', 'רכישה חוזרת', 'זכות סירוב ראשונה', 'סעיף מכירה חוזרת', 'תפקיד בסגל', 'עמלת סוכן מופחתת', 'התאמת שכר אוטומטית'];
const TITLES = { buy: 'רכישת שחקן', free: 'החתמת שחקן חופשי', sell: 'מכירת שחקן', move: 'מעבר מועדון' };

function expectedRole(p, club) {
  const sorted = club.players.slice().sort((a, b) => b.ovr - a.ovr);
  const rank = sorted.filter((q) => q.ovr > p.ovr).length;
  if (rank < 4) return 0; if (rank < 11) return 1; if (rank < 15) return 2; if (p.age <= 20) return 4; return 3;
}

export function openNegotiation(career, { kind, player, fromClub = null, offer = null, onDone }) {
  const isMove = kind === 'move';
  const my = squadOf(career);
  if ((kind === 'buy' || kind === 'sell') && !transferWindowOpen(career.day)) { toast('חלון ההעברות סגור כרגע', 'err'); return; }
  if (kind === 'sell' && my.players.length <= 11) { toast('אי אפשר למכור: חייבים להישאר לפחות 11 שחקנים בסגל', 'err'); return; }

  const value = player.valueM || playerValue(player.ovr, player.age);
  const destClub = isMove ? career.clubs[offer.club] : null;
  const buyer = kind === 'sell' ? pick(rankClubs(career.clubs).filter((n) => n !== career.club && career.clubs[n].budgetM > value * 0.9).slice(0, 14)) || rankClubs(career.clubs).find((n) => n !== career.club) : null;
  const counterpart = kind === 'buy' ? (fromClub && career.clubs[fromClub] ? career.clubs[fromClub].coach : 'סוכן השחקן') : kind === 'free' ? 'הסוכן של ' + player.name : kind === 'sell' ? career.clubs[buyer].coach : destClub.coach;
  const counterClub = kind === 'buy' ? fromClub : kind === 'sell' ? buyer : isMove ? offer.club : 'שחקן חופשי';
  const releaseClause = kind === 'buy' && fromClub !== 'סקאוטינג' ? Math.round(value * 2.2 * 10) / 10 : null;

  // ערכי פתיחה
  const st = {
    price: kind === 'buy' ? Math.round(value * 0.9 * 2) / 2 : kind === 'sell' ? Math.round(value * 1.15 * 2) / 2 : 0,
    salary: isMove ? offer.salaryM : kind === 'sell' ? player.salaryM : Math.round((player.salaryM || 1) * 10) / 10,
    years: isMove ? offer.years : 3,
    signing: kind === 'free' ? Math.round(player.salaryM * 0.5 * 2) / 2 : kind === 'buy' ? 0.5 : 0,
    agent: kind === 'buy' || kind === 'free' ? Math.round(Math.max(0.5, value * 0.05) * 2) / 2 : 0,
    role: isMove ? 1 : kind === 'sell' ? 1 : expectedRole(player, my),
    bonus: 0,
    clauses: new Set(),
    loan: false,
    refusals: 0,
    closed: false,
    log: [],
  };
  // דרישת הצד השני (נסתרת)
  const r = Math.random;
  const ask = {
    price: kind === 'buy' ? value * (1.05 + r() * 0.3) : kind === 'sell' ? value * (0.95 + r() * 0.25) : 0,
    salary: kind === 'free' ? player.salaryM * (1.0 + r() * 0.3) : kind === 'buy' ? player.salaryM * (1.05 + r() * 0.2) : isMove ? offer.salaryM * (1.1 + r() * 0.3) : 0,
    role: kind === 'sell' ? 4 : expectedRole(player, kind === 'move' ? destClub : my),
  };

  const priceLabel = kind === 'buy' ? 'מחיר העסקה (€M)' : kind === 'sell' ? 'מחיר מבוקש (€M)' : 'שכר שנתי (€M)';
  const step = (v) => (v >= 20 ? 1 : 0.5);

  const greet = kind === 'buy' ? `אנחנו מעריכים את ${player.name} מאוד. תגיש הצעה רצינית.` : kind === 'free' ? `${player.name} פתוח להצעות. הוא מחפש חוזה הוגן ותפקיד ברור.` : kind === 'sell' ? `שמענו ש${player.name} זמין. אנחנו מוכנים לשמוע את המחיר שלך.` : offer.message;
  st.log.push({ s: 'npc', a: counterpart, t: greet });

  const md = openModal('', { cls: 'nego', dismissable: false });
  const m = md.m;

  function flex() { return Math.min(4, st.clauses.size * 0.8); }
  function calc() {
    const instal = st.clauses.has('תשלום בתשלומים');
    let upfrontPrice = 0;
    if (kind === 'buy') upfrontPrice = st.loan ? st.price * 0.15 : instal ? st.price * 0.5 : st.price;
    const immediate = (kind === 'sell' ? -st.price * (instal ? 0.5 : 1) : upfrontPrice) + st.signing + st.agent;
    const potential = (st.bonus ? 2 : 0) + (kind === 'buy' && instal && !st.loan ? st.price * 0.5 : 0) + (st.loan ? st.price * 0.9 : 0);
    const salaryYear = kind === 'buy' ? ask.salary : st.salary;
    const weeklyK = (salaryYear / 52) * 1000;
    const remain = career.mode === 'manager' ? career.budgetM - immediate : null;
    return { immediate, potential, weeklyK, remain, upfrontPrice };
  }

  function render() {
    const c = calc();
    const tier = cardTier(player);
    const tension = st.closed ? 3 : st.refusals;
    const tensionHe = ['נמוכה', 'בינונית', 'גבוהה', 'העסקה נסגרה'][tension];
    const lock = st.closed ? 'disabled' : '';
    const showSalary = kind !== 'sell';
    m.innerHTML = `
      <div class="row" style="margin-bottom:12px"><h2 style="margin:0">💼 ${TITLES[kind]}: ${escapeHtml(player.name)}</h2><span class="sp"></span><span class="chip b">${escapeHtml(counterClub || '')}</span></div>
      <div class="nego-cols">
        <div class="grid" style="gap:10px">
          ${kind !== 'free' && !isMove ? `
          <div class="nego-field nego-price"><span>${priceLabel}</span>
            <div class="stepper"><button class="step-btn" data-k="price" data-d="-1" ${lock}>−</button><div class="val">€${st.price.toFixed(1)}M</div><button class="step-btn" data-k="price" data-d="1" ${lock}>+</button>
            ${releaseClause ? `<span class="chip o">סעיף שחרור: <bdi class="num">€${releaseClause}M</bdi></span>` : ''}</div></div>` : ''}
          ${showSalary && kind !== 'buy' ? `
          <div class="nego-field nego-price"><span>שכר שנתי (€M)</span>
            <div class="stepper"><button class="step-btn" data-k="salary" data-d="-1" ${lock}>−</button><div class="val">€${st.salary.toFixed(1)}M</div><button class="step-btn" data-k="salary" data-d="1" ${lock}>+</button></div></div>` : ''}
          ${kind === 'buy' ? `<div class="nego-field"><span>סוג עסקה</span><div class="opt-row"><button class="opt ${!st.loan ? 'on' : ''}" data-loan="0" ${lock}>העברה קבועה</button><button class="opt ${st.loan ? 'on' : ''}" data-loan="1" ${lock}>השאלה עם אופציה לרכישה</button></div></div>` : ''}
          ${kind !== 'sell' ? `<div class="nego-field"><span>אורך חוזה</span><div class="opt-row">${[1, 2, 3, 4, 5].map((y) => `<button class="opt ${st.years === y ? 'on' : ''}" data-years="${y}" ${lock}><bdi class="num">${y}</bdi> ${y === 1 ? 'שנה' : 'שנים'}</button>`).join('')}</div></div>` : ''}
          ${kind === 'buy' || kind === 'free' ? `<div class="row" style="gap:10px">
            <div class="nego-field" style="flex:1"><span>מענק חתימה (€M)</span><div class="stepper"><button class="step-btn" data-k="signing" data-d="-1" ${lock}>−</button><div class="val" style="font-size:17px;min-width:60px">${st.signing.toFixed(1)}</div><button class="step-btn" data-k="signing" data-d="1" ${lock}>+</button></div></div>
            <div class="nego-field" style="flex:1"><span>עמלת סוכן (€M)</span><div class="stepper"><button class="step-btn" data-k="agent" data-d="-1" ${lock}>−</button><div class="val" style="font-size:17px;min-width:60px">${st.agent.toFixed(1)}</div><button class="step-btn" data-k="agent" data-d="1" ${lock}>+</button></div></div>
          </div>` : ''}
          ${kind !== 'sell' ? `<div class="nego-field"><span>מעמד בסגל</span><div class="opt-row">${ROLES.map((x, i) => `<button class="opt ${st.role === i ? 'on' : ''}" data-role="${i}" ${lock}>${x}</button>`).join('')}</div></div>
          <div class="nego-field"><span>בונוס ביצועים (תוספת פוטנציאלית של €2M)</span><div class="opt-row">${BONUS.map((x, i) => `<button class="opt ${st.bonus === i ? 'on' : ''}" data-bonus="${i}" ${lock}>${x}</button>`).join('')}</div></div>` : ''}
          <div class="nego-field"><span>סעיפים נוספים (כל סעיף נותן גמישות, עד €4M)</span><div class="clauses">${CLAUSES.map((x) => `<button class="clause ${st.clauses.has(x) ? 'on' : ''}" data-clause="${escapeHtml(x)}" ${lock}>${x}</button>`).join('')}</div></div>
          <div class="sum-box">
            <div>שכר שבועי<b>€${Math.round(c.weeklyK)}K</b></div>
            <div>תשלום מיידי<b>${money(Math.abs(c.immediate))}${c.immediate < 0 ? ' +' : ''}</b></div>
            <div>תוספות פוטנציאליות<b>${money(c.potential)}</b></div>
            ${c.remain != null ? `<div>תקציב שנותר<b class="${c.remain < 0 ? 'neg' : 'pos'}">${money(c.remain)}</b></div>` : `<div>גמישות סעיפים<b>${money(flex())}</b></div>`}
          </div>
          <div class="tension t${tension}"><div class="row"><b>מד מתיחות</b><span class="sp"></span><span class="chip ${tension === 0 ? 'g' : tension === 1 ? 'o' : 'r'}">${tensionHe} • <bdi class="num">${st.refusals}/3</bdi> סירובים</span></div><div class="bar"><i></i><i></i><i></i></div></div>
        </div>
        <div class="grid" style="gap:10px;align-content:start">
          <h3 style="font-size:15px;font-weight:900">${kind === 'buy' && fromClub === 'סקאוטינג' ? 'המלצת סקאוט' : 'פרטי שחקן'}</h3>
          <div class="agent-card"><div class="av">${portraitHtml({ skin: 'tan', hair: 'short', hairColor: '#57534e', name: '__agent__' }, '#334155')}</div><div><b>${escapeHtml(counterpart)}</b><div class="muted" style="font-size:12.5px">${kind === 'free' ? 'סוכן' : 'מאמן'} • ${escapeHtml(counterClub || '')}</div></div></div>
          <div class="row" style="gap:12px"><div class="ovr-badge ${tier}" style="width:56px;height:56px;font-size:22px">${player.ovr}</div><div class="av" style="width:56px;height:56px;border-radius:50%;overflow:hidden">${portraitHtml(player)}</div></div>
          <div class="pcard-data">
            <span>שם</span><b>${escapeHtml(player.name)}</b>
            <span>לאום</span><b>${escapeHtml(NATIONS[player.nation] || player.nation)}</b>
            <span>גיל</span><b><bdi class="num">${player.age}</bdi></b>
            <span>עמדה</span><b>${POS_HE[player.pos] || player.pos} <bdi class="num">(${player.pos})</bdi></b>
            <span>דירוג</span><b><bdi class="num">${player.ovr}</bdi> • פוטנציאל <bdi class="num">${player.pot}</bdi></b>
            <span>שווי</span><b><bdi class="num">${money(value)}</bdi></b>
            <span>שכר שבועי</span><b><bdi class="num">€${Math.round(((kind === 'buy' ? ask.salary : st.salary) / 52) * 1000)}K</bdi></b>
            <span>מתיחות</span><b>${tensionHe}</b>
          </div>
          <div class="nego-log">${st.log.map((x) => `<div class="msg ${x.s}"><span class="au">${escapeHtml(x.a)}</span>${escapeHtml(x.t)}</div>`).join('')}</div>
        </div>
      </div>
      <div class="foot">
        <button class="btn btn-danger" data-act="cancel">${st.closed ? 'סגור' : 'ביטול'}</button>
        ${st.closed ? '' : `<button class="btn-hold btn" data-act="hold" ${c.remain != null && c.remain < 0 ? 'disabled' : ''}><i class="hold-fill"></i><span>החזק לשליחת ההצעה</span></button>`}
      </div>`;
    const lg = m.querySelector('.nego-log'); if (lg) lg.scrollTop = 1e6;
    bind();
  }

  function bind() {
    m.querySelectorAll('.step-btn').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k, d = +b.dataset.d;
      const minmax = { price: [0.5, 400], salary: [0.2, 40], signing: [0, 20], agent: [0, 15] }[k];
      st[k] = clamp(Math.round((st[k] + d * step(st[k])) * 2) / 2, minmax[0], minmax[1]);
      sfx('click'); render();
    }));
    m.querySelectorAll('[data-years]').forEach((b) => b.addEventListener('click', () => { st.years = +b.dataset.years; render(); }));
    m.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', () => { st.role = +b.dataset.role; render(); }));
    m.querySelectorAll('[data-bonus]').forEach((b) => b.addEventListener('click', () => { st.bonus = +b.dataset.bonus; render(); }));
    m.querySelectorAll('[data-loan]').forEach((b) => b.addEventListener('click', () => { st.loan = b.dataset.loan === '1'; render(); }));
    m.querySelectorAll('[data-clause]').forEach((b) => b.addEventListener('click', () => { const x = b.dataset.clause; if (st.clauses.has(x)) st.clauses.delete(x); else st.clauses.add(x); sfx('click'); render(); }));
    m.querySelector('[data-act=cancel]').addEventListener('click', () => { md.close(); });
    const hold = m.querySelector('[data-act=hold]');
    if (hold) {
      let timer = null, pct = 0;
      const fill = hold.querySelector('.hold-fill');
      const start = (e) => {
        if (hold.disabled) return;
        e.preventDefault();
        if (timer) return;
        pct = 0;
        timer = setInterval(() => {
          pct += 6;
          fill.style.width = Math.min(100, pct) + '%';
          if (pct >= 100) { stop(); submit(); }
        }, 60);
      };
      const stop = () => { clearInterval(timer); timer = null; if (pct < 100) fill.style.width = '0%'; };
      hold.addEventListener('pointerdown', start);
      hold.addEventListener('pointerup', stop);
      hold.addEventListener('pointerleave', stop);
      hold.addEventListener('pointercancel', stop);
      hold.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') start(e); });
      hold.addEventListener('keyup', stop);
    }
  }

  function say(s, a, t) { st.log.push({ s, a, t }); }

  function evaluate() {
    const fx = flex();
    const roleGap = Math.max(0, ask.role - st.role) ; // הבטחת מעמד גבוה יותר עוזרת
    const roleBonus = (ask.role - st.role) * 0.35; // חיובי כשמבטיחים מעמד בכיר
    const bonusPts = st.bonus ? 0.6 : 0;
    const extras = st.signing * 0.9 + bonusPts + fx * 0.6 + roleBonus;
    if (kind === 'buy') {
      if (releaseClause && st.price >= releaseClause && !st.loan) return { ok: true, msg: 'סעיף השחרור הופעל. המועדון חייב לשחרר את השחקן.' };
      const eff = (st.loan ? st.price * 0.75 : st.price) + extras + st.agent * 0.4;
      if (eff >= ask.price) return { ok: true };
      return { ok: false, need: ask.price - eff };
    }
    if (kind === 'move') {
      const demand = st.salary + Math.max(0, ask.role - st.role) * 0.4 - fx * 0.35 - (st.bonus ? 0.25 : 0);
      if (demand <= ask.salary) return { ok: true };
      return { ok: false, need: demand - ask.salary, lower: true };
    }
    if (kind === 'free') {
      const eff = st.salary + extras * 0.5 + st.agent * 0.2 + (st.years >= 3 ? 0.2 : 0);
      if (eff >= ask.salary) return { ok: true };
      return { ok: false, need: ask.salary - eff };
    }
    if (kind === 'sell') {
      const eff = st.price - fx * 0.6;
      if (eff <= ask.price) return { ok: true };
      return { ok: false, need: eff - ask.price };
    }
    return { ok: false, need: roleGap };
  }

  function submit() {
    if (st.closed) return;
    const c = calc();
    if (c.remain != null && c.remain < 0) { toast('אין מספיק תקציב לעסקה הזאת', 'err'); return; }
    const userLine = kind === 'sell' ? `אני מבקש €${st.price}M.` : kind === 'buy' ? `אני מציע €${st.price}M${st.loan ? ' בהשאלה עם אופציה' : ''}, חוזה ל-${st.years} שנים.` : `אני מבקש שכר של €${st.salary}M בשנה ל-${st.years} שנים.`;
    say('user', career.name, userLine);
    const res = evaluate();
    if (res.ok) {
      sfx('coin');
      say('npc', counterpart, res.msg || pick(['סגרנו! ברוך הבא למשפחה.', 'יש עסקה! לחיצת יד.', 'מקובל עלינו. בהצלחה!']));
      render();
      const deal = { priceM: st.price, salaryM: kind === 'buy' ? Math.round(ask.salary * 10) / 10 : st.salary, years: st.years, role: ROLES[st.role], upfrontM: Math.max(0, kind === 'sell' ? -c.immediate : c.immediate), loan: st.loan, optionM: Math.round(st.price * 0.9 * 10) / 10, buyer, club: isMove ? offer.club : null };
      if (kind === 'sell') deal.upfrontM = st.price * (st.clauses.has('תשלום בתשלומים') ? 0.5 : 1);
      setTimeout(() => {
        md.close();
        completeTransfer(career, kind, player, fromClub, deal);
        if (onDone) onDone(true, deal);
        if (career.mode === 'manager' && (kind === 'buy' || kind === 'free')) walkout(player, squadOf(career));
        else toast(kind === 'sell' ? `${player.name} נמכר!` : 'העסקה נחתמה!', 'ok');
      }, 650);
      return;
    }
    st.refusals++;
    sfx('groan');
    if (st.refusals >= 3) {
      st.closed = true;
      say('npc', counterpart, 'זה לא רציני. סיימנו לדבר, העסקה נסגרה.');
      if (isMove) offer.declined = true;
    } else {
      const hint = res.lower ? `נוכל להתקדם אם תוריד את דרישת השכר בערך ב-€${Math.max(0.5, Math.round(res.need * 2) / 2)}M.` : kind === 'sell' ? `תוריד בערך €${Math.max(0.5, Math.round(res.need * 2) / 2)}M ונדבר.` : `חסר לנו בערך €${Math.max(0.5, Math.round(res.need * 2) / 2)}M${kind !== 'buy' ? ' בשכר' : ''}. סעיפים נוספים יכולים לעזור.`;
      say('npc', counterpart, pick(['לא, זה רחוק ממה שציפינו.', 'ההצעה הזאת לא מספיקה.', 'אנחנו לא שם עדיין.']) + ' ' + hint);
      ask.price *= kind === 'sell' ? 0.98 : 1.02;
    }
    render();
  }

  render();
}

export function walkout(player, club = null) {
  const ov = document.createElement('div');
  ov.id = 'pack-walkout-overlay';
  ov.innerHTML = `<div class="rays"></div><div class="wo-card"><div class="wo-inner"><div class="wo-ovr num">${player.ovr}</div><div class="num" style="font-weight:900;letter-spacing:2px">${escapeHtml(player.pos)} • ${escapeHtml(player.nation)}</div><div class="wo-face">${portraitHtml(player)}</div><div class="wo-name">${escapeHtml(player.name)}</div></div></div><button class="btn btn-gold btn-lg wo-cta" style="opacity:0;transition:opacity .4s">המשך</button>`;
  document.body.appendChild(ov);
  sfx('reveal');
  setTimeout(() => {
    ov.classList.add('open');
    sfx('goal');
    speak(`איזו החתמה! ${player.name} מצטרף לקבוצה!`, true);
    ov.querySelector('.wo-cta').style.opacity = '1';
  }, 950);
  let stop3d = null;
  const close = () => { if (stop3d) stop3d(); ov.remove(); };
  ov.querySelector('.wo-cta').addEventListener('click', close);
  // השחקן עצמו עומד לפני הקלף ועושה את החגיגה שלו
  if (club) signingScene(ov, player, club).then((stop) => { if (!ov.isConnected) { if (stop) stop(); return; } stop3d = stop; }).catch(() => { /* בלי תלת-ממד נשאר רק הקלף */ });
}

const SIGN_CELEBS = ['cel_siu', 'cel_jump', 'cel_dance', 'cel_heart', 'cel_flex', 'cel_salute', 'cel_plane', 'cel_knee'];
async function signingScene(ov, player, club) {
  const THREE = await import('three');
  const { PlayerModel, beardFor } = await import('./match/player3d.js');
  const canvas = document.createElement('canvas');
  canvas.className = 'wo-3d';
  ov.appendChild(canvas);
  ov.classList.add('has3d');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch (e) { canvas.remove(); ov.classList.remove('has3d'); return null; }
  const W = Math.min(window.innerWidth, 520), H = Math.min(window.innerHeight * 0.78, 620);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  cam.position.set(0, 1.25, 5.2); cam.lookAt(0, 1.0, 0);
  scene.add(new THREE.HemisphereLight('#ffffff', '#1e293b', 1.4));
  const key = new THREE.DirectionalLight('#fff4d6', 2.4); key.position.set(2, 4, 4); scene.add(key);
  const rim = new THREE.DirectionalLight('#facc15', 1.6); rim.position.set(-3, 3, -3); scene.add(rim);
  const m = new PlayerModel({ shirt: club.homeColor, shorts: club.homeShorts, socks: club.homeColor, skin: player.skin, hair: player.hair, hairColor: player.hairColor, number: player.num || '', name: player.name, pos: player.pos, beard: beardFor(player.name, player.age), gloves: player.pos === 'GK' ? '#e2e8f0' : null });
  m.group.position.set(0, 0, 0.4);
  scene.add(m.group);
  let h = 0; for (const ch of String(player.name)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const cel = SIGN_CELEBS[Math.abs(h) % SIGN_CELEBS.length];
  let t = 0, last = performance.now(), raf = 0, stopped = false, next = 0.9;
  const loop = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    // נכנס למסך בריצה קלה, ואז חוגג את החתימה
    const enter = Math.min(1, t / 0.9);
    m.group.position.x = (1 - enter) * -2.2;
    m.group.rotation.y = enter < 1 ? 0.9 : Math.sin(t * 0.6) * 0.25;
    if (t > next && !m.busy) { m.play(cel, 2.2); next = t + 3.2; }
    m.update(dt, { speed: enter < 1 ? 3.2 : 0, t });
    renderer.render(scene, cam);
  };
  raf = requestAnimationFrame(loop);
  return () => { stopped = true; cancelAnimationFrame(raf); try { renderer.dispose(); } catch (e) { /* ignore */ } };
}
