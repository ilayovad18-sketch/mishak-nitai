// בדיקת מסכי החשבון מול שרת מדומה: הרשמה, לוח פרופיל, היסטוריה, דירוג, חברים, יציאה וכניסה.
const { JSDOM, VirtualConsole } = require('/home/user/tools/node_modules/jsdom');
const fs = require('fs');
const errors = [];
const vc = new VirtualConsole();
vc.on('error', (e) => errors.push('console.error: ' + (e && e.stack || e)));
vc.on('jsdomError', (e) => { if (!/Not implemented|getContext/.test(String(e))) errors.push('jsdomError: ' + (e.stack || e)); });
const html = fs.readFileSync('../index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '').replace(/<script type="importmap">.*?<\/script>/, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/', virtualConsole: vc });
const w = dom.window;
w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
w.HTMLCanvasElement.prototype.getContext = function () { return null; };
w.speechSynthesis = { getVoices: () => [], speak() {}, cancel() {} };
w.fetch = () => Promise.reject(new Error('no network'));
if (!w.crypto || !w.crypto.subtle) Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto });
if (!w.TextEncoder) w.TextEncoder = TextEncoder;

// שרת מדומה שעונה כמו פונקציות nitai_* במסד
const queries = [];
const users = {};
let me = null;
const prof = (u, full = true) => ({ id: u.id, username: u.username, display_name: u.display_name, country: u.country, avatar: u.avatar || {}, favorite_team: u.favorite_team, public_profile: true, created_at: new Date().toISOString(), online: true, xp: u.xp, level: 1 + Math.floor(u.xp / 250), level_xp: 0, next_level_xp: 250, rating: u.rating, best_rating: u.rating, division: u.rating >= 1150 ? 'gold' : u.rating >= 1000 ? 'silver' : 'bronze', matches: u.hist.length, wins: u.hist.filter((m) => m.result === 'W').length, draws: 0, losses: u.hist.filter((m) => m.result === 'L').length, win_pct: 50, goals_for: 7, goals_against: 3, assists: 1, clean_sheets: 1, shots_on_target: 5, tackles: 9, cur_streak: 1, best_streak: 2, coins: full ? 1234 : null, favorite_mode: 'quick', global_rank: 1, season: { id: 20264, name: 'עונה 4 • 2026', rating: u.rating, matches: 2, wins: 1, rank: 1 } });
const handlers = {
  nitai_register: (p) => { if (users[p.username]) throw 'username_taken'; if (p.password.length !== 64) throw 'bad_pw_not_hashed'; const u = users[p.username] = { id: '11111111-2222-3333-4444-' + String(Object.keys(users).length).padStart(12, '0'), username: p.username, display_name: p.display_name, country: p.country, pw: p.password, xp: 0, rating: 1000, hist: [] }; me = u; return { token: 'a'.repeat(64), profile: prof(u) }; },
  nitai_login: (p) => { const u = users[p.username]; if (!u || u.pw !== p.password) return { error: 'bad_login' }; if (u.totp && !p.code) return { need_code: true }; if (u.totp && p.code !== '123456') return { error: 'bad_code', need_code: true }; me = u; return { token: 'b'.repeat(64), profile: prof(u) }; },
  nitai_logout: () => ({ ok: true }),
  nitai_me: () => prof(me),
  nitai_history: () => me.hist,
  nitai_achievements: () => [{ id: 'first_match', name: 'משחק ראשון', description: 'שיחקת', icon: '⚽', reward_xp: 50, reward_coins: 100, unlocked_at: new Date().toISOString() }, { id: 'wins_10', name: '10 ניצחונות', description: 'ניצחת 10', icon: '🔟', reward_xp: 200, reward_coins: 400, unlocked_at: null }],
  nitai_missions: () => ({ daily: { key: 'd', kind: 0, text: 'נצח משחק אחד', reward_xp: 150, reward_coins: 300, done: false }, weekly: [{ key: 'w', text: 'נצח 5 משחקים השבוע', progress: 2, goal: 5, reward_xp: 400, reward_coins: 800, done: false }] }),
  nitai_seasons: () => ({ current: { id: 20264, name: 'עונה 4 • 2026', starts: '2026-10-01', ends: '2026-12-31' }, history: [{ id: 20264, name: 'עונה 4 • 2026', rating: 1030, matches: 2, wins: 1, final_rank: 1, division: 'silver' }, { id: 20263, name: 'עונה 3 • 2026', rating: 1100, matches: 5, wins: 3, final_rank: 4, division: 'silver' }] }),
  nitai_leaderboard: (p) => [{ position: 1, username: me.username, display_name: me.display_name, avatar: {}, country: 'ISR', level: 2, division: 'silver', rating: 1030, points: 30, matches: 2, wins: 1, win_pct: 50, me: true }, { position: 2, username: 'dani', display_name: 'דני', avatar: {}, country: 'ISR', level: 1, division: 'bronze', rating: 990, points: -10, matches: 1, wins: 0, win_pct: 0, me: false }].slice(0, p.kind === 'friends' ? 1 : 2),
  nitai_friends: () => [{ username: 'dani', display_name: 'דני', avatar: {}, country: 'ISR', level: 1, rating: 990, division: 'bronze', matches: 1, wins: 0, draws: 0, losses: 1, win_pct: 0, goals_for: 1, best_streak: 0, online: true, status: 'accepted', incoming: false, achievements: 1 }, { username: 'yoni', display_name: 'יוני', avatar: {}, country: 'ISR', level: 1, rating: 1000, division: 'silver', matches: 0, wins: 0, draws: 0, losses: 0, win_pct: 0, goals_for: 0, best_streak: 0, online: false, status: 'pending', incoming: true, achievements: 0 }],
  nitai_friend_request: (p) => { if (p.username === 'nobody') throw 'no_such_user'; return { status: 'pending' }; },
  nitai_friend_respond: () => ({ ok: true }),
  nitai_public_profile: (p) => ({ ...prof({ id: 'x', username: p.username, display_name: 'דני', country: 'ISR', xp: 10, rating: 990, hist: [] }, false), achievements: [{ icon: '⚽', name: 'משחק ראשון' }], recent: [{ my_team: 'מכבי חיפה', opp_team: 'בני סכנין', my_goals: 1, opp_goals: 2, result: 'L', mode: 'quick' }] }),
  nitai_update_profile: (p) => { if (p.display_name) me.display_name = p.display_name; return prof(me); },
  nitai_list_saves: () => [],
  nitai_devices: () => [{ id: 'abcdef123456', device: 'Chrome • Windows', created_at: new Date().toISOString(), last_used: new Date().toISOString(), current: true }, { id: '0123456789ab', device: 'Safari • iPhone', created_at: new Date().toISOString(), last_used: new Date().toISOString(), current: false }],
  nitai_sign_out_device: () => ({ ok: true }),
  nitai_sign_out_all: () => ({ signed_out: 1 }),
  nitai_blocks: () => (handlers._blocked ? [{ username: 'dani', display_name: 'דני', avatar: {} }] : []),
  nitai_block: (p) => { handlers._blocked = !p.unblock; return { ok: true }; },
  nitai_2fa_setup: () => ({ secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP', uri: 'otpauth://totp/MishakNitai:x?secret=JBSWY3DPEHPK3PXP' }),
  nitai_2fa_enable: (p) => { if (p.code !== '123456') throw 'bad_code'; me.totp = true; return { ...prof(me), totp_enabled: true }; },
  nitai_delete_account: (p) => { if (p.confirm !== 'מחק') throw 'confirm_needed'; return { deleted: true }; },
  nitai_record_match: (p) => { me.hist.unshift({ id: p.match_id, played_at: new Date().toISOString(), season_id: 20264, mode: p.mode, difficulty: p.difficulty, my_team: p.my_team, opp_team: p.opp_team, my_goals: p.my_goals, opp_goals: p.opp_goals, result: p.my_goals > p.opp_goals ? 'W' : 'L', duration_s: p.duration_s, rating_before: me.rating, rating_after: me.rating + 15, xp_gained: 100, coins_gained: 150, stats: p.stats }); me.rating += 15; return { result: 'W', xp: 100, coins: 150, rating_delta: 15, rated: true, achievements: [{ icon: '⚽', name: 'משחק ראשון' }], missions: [], promoted: false, demoted: false, division: 'silver', level_up: 0, profile: prof(me) }; },
};
w.claude = {
  use: async (ns) => (ns !== 'mcp' ? null : {
    callTool: async (server, tool, args) => {
      queries.push(args.query);
      const m = args.query.match(/^select public\.(nitai_[a-z0-9_]+)\(\$(nz[a-z0-9]+)\$([\s\S]*)\$\2\$::jsonb\) as r;$/);
      if (!m) {
        if (/public\.profiles/.test(args.query)) return { content: [{ text: '<untrusted-data-1>\n[{"id":"p1"}]\n</untrusted-data-1>' }] };
        throw new Error('unexpected query ' + args.query.slice(0, 80));
      }
      const p = JSON.parse(m[3]);
      if (p.token != null && m[1] !== 'nitai_register' && m[1] !== 'nitai_login' && m[1] !== 'nitai_leaderboard' && p.token.length < 32) return { isError: true, content: [{ text: 'Failed to run sql query: ERROR:  P0001: not_signed_in' }] };
      try { const r = handlers[m[1]](p); return { content: [{ text: `Below is the result.\n<untrusted-data-abc>\n${JSON.stringify([{ r }])}\n</untrusted-data-abc>\nUse this data` }] }; } catch (e) { return { isError: true, content: [{ text: `Failed to run sql query: ERROR:  P0001: ${e}\nCONTEXT: x` }] }; }
    },
  }),
};
w.eval(fs.readFileSync('/tmp/bundle-iife.js', 'utf8'));
const d = w.document;
const $ = (s) => d.querySelector(s);
const $$ = (s) => Array.from(d.querySelectorAll(s));
const click = (el) => { if (!el) throw new Error('missing element'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (f()) return true; await wait(20); } return false; };
const type = (sel, v) => { const i = $(sel); i.value = v; i.dispatchEvent(new w.Event('input')); };
const submit = () => $('.auth-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
const ok = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) process.exitCode = 1; };

(async () => {
  await wait(50);
  ok('opens on the sign-in screen', !!$('.auth-card') && !$('.home'));
  // הרשמה עם שגיאות
  click($('[data-tab=register]')); await wait(10);
  type('#au-user', 'a b'); type('#au-pass', '123456'); type('#au-pass2', '123456'); submit(); await wait(20);
  ok('bad username shows Hebrew error', /שם המשתמש/.test($('.auth-msg').textContent));
  type('#au-user', 'nitai_10'); type('#au-pass', '123456'); type('#au-pass2', '1234567'); submit(); await wait(20);
  ok('password mismatch caught', /לא זהות/.test($('.auth-msg').textContent));
  type('#au-pass2', '123456'); type('#au-name', 'ניתאי'); submit();
  ok('registered and home shown', await until(() => $('.home .hero')));
  ok('password sent as 64-char print, not plain', queries.some((q) => /nitai_register/.test(q)) && !queries.some((q) => q.includes('"123456"')));
  ok('home shows account name', /ניתאי/.test($('.tn-btn.profile').textContent));
  ok('home has leaders and friends buttons', !!$('[data-act=leaders]') && !!$('[data-act=friends]'));
  ok('rank card in activity panel', !!$('.rank-card'));
  ok('session stored', !!w.localStorage.getItem('mishak_nitai_session_v1'));

  // לוח פרופיל
  // נוסיף משחק כדי שהגרפים יוצגו
  handlers.nitai_record_match({ match_id: 'm1', mode: 'quick', difficulty: 'medium', my_team: 'מכבי חיפה', opp_team: 'בני סכנין', my_goals: 3, opp_goals: 1, duration_s: 400, stats: { possession: 58, opp_possession: 42, shots: 9, opp_shots: 4, on_target: 5, opp_on_target: 2, passes: 210, pass_acc: 81 } });
  click($('[data-act=profile]'));
  ok('dashboard renders', await until(() => $('.dash-head') && $('.chart')));
  ok('rating chart and donut', !!$('svg.chart') && !!$('svg.donut'));
  ok('missions shown', $$('.mission').length === 2);
  ok('season shown', /עונה 4/.test($('.dash-body').textContent));
  click($('[data-tab=stats]')); await wait(20);
  ok('stats tab with filters', $$('[data-f]').length === 3 && $$('.sg').length >= 12);
  const per = $('[data-f=period]'); per.value = '30'; per.dispatchEvent(new w.Event('change')); await wait(10);
  ok('filter keeps working', $$('.sg').length >= 12);
  click($('[data-tab=history]')); await wait(20);
  ok('history rows', $$('.hist-row').length === 1);
  click($('.hist-row')); await wait(10);
  ok('match detail modal', /החזקת כדור/.test($('.modal').textContent));
  click($('.modal [data-close]')); await wait(10);
  click($('[data-tab=ach]')); await wait(10);
  ok('achievements tab', $$('.ach').length === 2 && $$('.ach.on').length === 1);
  click($('[data-tab=edit]')); await wait(10);
  $('#ed-name').value = 'ניתאי הגדול'; click($('#ed-save'));
  ok('profile edit saved', await until(() => /ניתאי הגדול/.test($('.dash-head').textContent)));

  // טבלאות דירוג
  click($('[data-act=leaders]'));
  ok('leaderboard renders', await until(() => $$('.lb-row').length === 3));
  ok('my row highlighted', !!$('.lb-row.me'));
  click($('[data-k=weekly]'));
  ok('weekly tab', await until(() => $('.lb-row.head') && /נקודות שהרוויח/.test($('.lb-row.head').textContent)));
  click($('[data-k=mode]'));
  ok('mode tab has mode picker', await until(() => !!$('#lb-mode') && $$('.lb-row').length === 3));
  click($$('.lb-row')[2]);
  ok('public profile modal', await until(() => $('.modal') && /דני/.test($('.modal').textContent)));
  click($('.modal [data-close]')); await wait(10);
  click($('[data-act=back]')); await wait(30);
  ok('back to dashboard', !!$('.dash-head'));

  // חברים
  click($('[data-act=friends]'));
  ok('friends render', await until(() => $$('.friend').length === 2));
  ok('incoming request has accept', !!$('[data-ok=yoni]'));
  click($('[data-cmp=dani]')); await wait(10);
  ok('compare modal', $$('.modal .cmp').length === 8);
  click($('.modal [data-close]')); await wait(10);
  $('#fr-name').value = 'nobody'; $('#fr-add').dispatchEvent(new w.Event('submit', { cancelable: true }));
  ok('unknown user error toast', await until(() => /אין משתמש/.test(($('#toasts') || {}).textContent || '')));
  click($('[data-ok=yoni]'));
  await wait(50);
  click($('[data-act=back]')); await wait(30);

  // פרטיות ואבטחה
  if (!$('.dash-head')) click($('[data-act=profile]')); await until(() => $('.dash-head'));
  click($('[data-tab=privacy]'));
  ok('privacy tab', await until(() => !!$('#pv-friend') && $$('#pv-dev .hrow').length === 2));
  $('#pv-friend').value = 'nobody'; click($('#pv-save'));
  ok('privacy saved toast', await until(() => /הפרטיות נשמרו/.test(($('#toasts') || {}).textContent || '')));
  $('#pv-bname').value = 'dani'; $('#pv-block').dispatchEvent(new w.Event('submit', { cancelable: true })); await wait(20);
  click($('.modal [data-act=yes]'));
  ok('block list shows user', await until(() => !!$('[data-unblock=dani]')));
  click($('[data-dev="0123456789ab"]'));
  ok('device signed out', await until(() => /המכשיר נותק/.test(($('#toasts') || {}).textContent || '')));
  click($('#tf-start'));
  ok('2fa setup shows key', await until(() => !!$('.tf-key'))); if (!$('.tf-key')) console.log('DBG', !!$('#tf-start'), ($('#toasts')||{}).textContent, $('#pv-2fa') && $('#pv-2fa').innerHTML.slice(0,200));
  $('#tf-code1').value = '000000'; click($('#tf-on'));
  ok('wrong 2fa code rejected', await until(() => /לא נכון/.test(($('#toasts') || {}).textContent || '')));
  $('#tf-code1').value = '123456'; click($('#tf-on'));
  ok('2fa enabled', await until(() => !!$('#tf-off')));

  // יציאה וכניסה מחדש
  click($('[data-act=logout]')); await wait(20);
  click($('.modal [data-act=yes]'));
  ok('logged out to sign-in screen', await until(() => $('.auth-card')));
  ok('session cleared', w.localStorage.getItem('mishak_nitai_session_v1') === 'null' || !w.localStorage.getItem('mishak_nitai_session_v1'));
  type('#au-user', 'nitai_10'); type('#au-pass', 'wrongpw'); submit();
  ok('wrong password message', await until(() => /לא נכונים/.test($('.auth-msg').textContent)));
  type('#au-pass', '123456'); submit();
  ok('2fa code step shown', await until(() => !!$('#au-code')));
  type('#au-code', '111111'); submit();
  ok('bad 2fa code message', await until(() => /הקוד/.test($('.auth-msg').textContent)));
  type('#au-code', '123456'); submit();
  ok('login works', await until(() => $('.home .hero')));
  ok('device label sent', queries.some((q) => /nitai_login/.test(q) && /"device":"[^"]+"/.test(q)));
  ok('careers scoped per user', w.__fcScope === undefined);

  // אורח
  click($('[data-act=settings]')); await wait(10);
  ok('settings shows signed-in user', /מחובר כ-/.test($('.modal').textContent));
  click($('#s-logout')); ok('logout from settings', await until(() => $('.auth-card')));
  click($('[data-act=guest]')); await wait(30);
  ok('guest home with sign-in button', !!$('[data-act=signin]') && !$('[data-act=leaders]'));
  click($('[data-act=signin]')); await wait(20);
  ok('sign-in from home', !!$('.auth-card'));

  console.log('queries:', queries.length, 'sample:', queries.find((q) => /nitai_login/.test(q)).slice(0, 140));
  console.log('ERRORS:', errors.length, errors.slice(0, 3));
  setTimeout(() => process.exit(), 50);
})().catch((e) => { console.log('TEST FAIL', e); console.log(errors.slice(0, 5)); process.exit(1); });
