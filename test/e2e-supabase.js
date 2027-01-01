// Webbversionen (supabase-shim.js + app.js) mot en fejkad Supabase-backend, tre separata webbläsare.
const { chromium } = require(process.env.PW);
const fs = require('fs');
const BASE = 'http://localhost:8879/';
const SB = 'https://nkdbfssulryhhuiihfff.supabase.co';
const FAKE = fs.readFileSync(__dirname + '/fake-supabase-client.js', 'utf8');
const errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TILE = require('child_process').execSync("python3 -c \"from PIL import Image,ImageDraw;import io,sys;im=Image.new('RGB',(256,256),'#f2efe9');d=ImageDraw.Draw(im);d.line((0,128,256,128),fill='white',width=14);d.line((128,0,128,256),fill='#fbd7a5',width=10);d.rectangle((20,20,100,100),fill='#d9e8c5');sys.stdout.buffer.write(b'') or im.save(sys.stdout.buffer,'PNG')\"", { maxBuffer: 1e6 });
fs.writeFileSync('/tmp/p.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'));
fs.writeFileSync('/tmp/cv.pdf', '%PDF-1.4 test');
(async () => {
  const b = await chromium.launch();
  const ctxOpts = { viewport: { width: 400, height: 860 }, permissions: ['geolocation'], geolocation: { latitude: 56.8777, longitude: 14.8091 } };
  const mkCtx = async (name, google = true, noRobot = false) => {
    const c = await b.newContext(ctxOpts);
    await c.route('**/cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ contentType: 'text/javascript', body: FAKE }));
    await c.route(SB + '/auth/v1/settings', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ external: { google, email: true } }) }));
    if (!noRobot) await c.route('https://challenges.cloudflare.com/**', r => r.fulfill({ contentType: 'text/javascript', body: "let n=0;const o={};window.turnstile={render(b,x){o.x=x;const i=++n;o[i]=x;setTimeout(()=>x.callback('t'+Date.now()+Math.random()),150);return i},reset(i){setTimeout(()=>o[i].callback('t'+Date.now()+Math.random()),150)}}" }));
    else await c.route('https://challenges.cloudflare.com/**', r => r.abort());
    await c.route('https://tile.openstreetmap.org/**', r => r.fulfill({ contentType: 'image/png', body: TILE }));
    await c.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
    const p = await c.newPage();
    p.on('console', m => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errors.push(name + ': ' + m.text()));
    p.on('pageerror', e => errors.push(name + ' PAGEERR: ' + e.message));
    return p;
  };
  const NEXT = '[data-act=nlsub][data-d="1"]', PUB = 'form[data-form=nl3] button:not([type=button])';
  const A = await mkCtx('kund'), B = await mkCtx('ryck'), C = await mkCtx('admin');
  let failed = 0;
  const step = async (name, fn) => { try { await fn(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, e.message.split('\n').slice(0, 3).join(' | ')); await A.screenshot({ path: '/tmp/s-fail-A.png' }); await B.screenshot({ path: '/tmp/s-fail-B.png' }); } };
  const signup = async (P, email, pw) => {
    await P.goto(BASE); await P.waitForSelector('#jx-auth'); await P.click('#jx-switch');
    await P.fill('#jx-auth [name=email]', email); await P.fill('#jx-auth [name=pw]', pw); await P.fill('#jx-auth [name=pw2]', pw); await P.click('#jx-auth button.pri');
    await P.waitForSelector('.st2-card.k'); await P.screenshot({ path: '/tmp/s-start.png' }); await P.click('.st2-card.k'); await P.waitForSelector('#app form[data-form=regKund]');
  };

  await step('robotskydd: blockerad kontroll ger tydligt fel', async () => {
    const P = await mkCtx('norobot', true, true); await P.goto(BASE); await P.waitForSelector('#jx-auth');
    await P.fill('#jx-auth [name=email]', 'x@x.se'); await P.fill('#jx-auth [name=pw]', 'abc12345'); await P.click('#jx-auth button.pri');
    await P.waitForSelector('#jx-auth .err >> text=Säkerhetskontrollen'); await P.context().close();
  });
  await step('inloggningssida med logga och Google-knapp', async () => {
    await A.goto(BASE); await A.waitForSelector('#jx-auth'); await A.screenshot({ path: '/tmp/s-01-login.png' });
    if (await A.isDisabled('#jx-google')) throw new Error('Google-knappen är avstängd fast Google är aktiverat');
    await A.click('#jx-google'); const o = await A.evaluate(() => window.__oauth);
    if (!o || o.provider !== 'google' || o.options.redirectTo !== BASE) throw new Error('fel OAuth-anrop ' + JSON.stringify(o));
  });
  await step('Google avstängd i Supabase → knappen är inaktiv med förklaring', async () => {
    const P = await mkCtx('nog', false); await P.goto(BASE); await P.waitForSelector('#jx-auth');
    if (!(await P.isDisabled('#jx-google'))) throw new Error('knappen borde vara inaktiv'); await P.waitForSelector('text=Google-inloggning är inte aktiverad ännu');
  });
  await step('glömt lösenord kräver bekräftelse (e-post två gånger + ja-steg)', async () => {
    const P = await mkCtx('forgot'); await P.goto(BASE); await P.waitForSelector('#jx-auth'); await P.click('#jx-forgot');
    await P.fill('#jx-auth [name=email]', 'a@x.se'); await P.fill('#jx-auth [name=email2]', 'b@x.se'); await P.click('#jx-auth button.pri');
    await P.waitForSelector('text=E-postadresserna matchar inte');
    await P.fill('#jx-auth [name=email2]', 'a@x.se'); await P.click('#jx-auth button.pri'); await P.waitForSelector('#jx-confirm');
    if (await P.evaluate(() => !!window.__reset)) throw new Error('länk skickades före bekräftelse');
    await P.click('#jx-no'); await P.waitForSelector('#jx-auth [name=email2]');
    await P.fill('#jx-auth [name=email]', 'a@x.se'); await P.fill('#jx-auth [name=email2]', 'a@x.se'); await P.click('#jx-auth button.pri'); await P.waitForSelector('#jx-confirm'); await P.screenshot({ path: '/tmp/s-forgot-confirm.png' });
    await P.click('#jx-yes'); await P.waitForSelector('#jx-sent >> text=har vi skickat en länk'); await P.screenshot({ path: '/tmp/s-forgot-sent.png' });
    await P.click('#jx-tologin'); await P.waitForSelector('#jx-auth'); await P.click('#jx-forgot'); await P.fill('#jx-auth [name=email]', 'a@x.se'); await P.fill('#jx-auth [name=email2]', 'a@x.se'); await P.click('#jx-auth button.pri'); await P.click('#jx-yes'); await P.waitForSelector('text=Vänta en minut');
  });
  await step('felaktig inloggning och för kort lösenord', async () => {
    await A.fill('#jx-auth [name=email]', 'nobody@x.se'); await A.fill('#jx-auth [name=pw]', 'fel12345'); await A.click('#jx-auth button.pri'); await A.waitForSelector('#jx-auth .err >> text=Fel e-post');
    await A.click('#jx-switch'); await A.fill('#jx-auth [name=email]', 'anna@x.se'); await A.fill('#jx-auth [name=pw]', 'kort'); await A.fill('#jx-auth [name=pw2]', 'kort'); await A.click('#jx-auth button.pri'); await A.waitForSelector('#jx-auth .err >> text=minst 8');
  });
  await step('kund skapar konto och registrerar sig', async () => {
    await signup(A, 'anna@x.se', 'hemligt12');
    if (!/\/kund$/.test(new URL(A.url()).pathname)) throw new Error('hamnade inte automatiskt på /kund: ' + A.url()); await A.waitForSelector('form[data-form=regKund]'); if (await A.locator('[name=pw]').count()) throw new Error('lösenordsfält visas');
    await A.fill('[name=firstName]', 'Anna'); await A.fill('[name=lastName]', 'Berg'); await A.selectOption('[name=ort]', 'Växjö'); await A.fill('[name=address]', 'Storgatan 5, 352 31 Växjö'); await A.fill('[name=phone]', '070-123 45 67'); await A.setInputFiles('form[data-form=regKund] [name=photo]', '/tmp/p.png'); await A.check('[name=terms]');
    await A.click('form[data-form=regKund] button.pri'); await A.waitForSelector('text=Hej Anna!');
    { const ln = await A.evaluate(async () => { const sel = b => fetch('/fake/select', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json()); const c = await sel({ parent: 'customers' }); const p = await sel({ parent: 'cprivate' }); return { pub: c.map(x => x.data.lastName), priv: p.map(x => x.data.lastName) }; });
      if (ln.pub.includes('Berg') || !ln.pub.includes('B') || !ln.priv.includes('Berg')) throw new Error('efternamnet ska vara privat: ' + JSON.stringify(ln)); } await A.screenshot({ path: '/tmp/s-02-khome.png', fullPage: true });
  });
  await step('kund utan profilbild får fylla i det på plats, inte blockeras', async () => {
    const setPhoto = v => A.evaluate(async v => { const c = await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'customers' }) }).then(r => r.json()); const me = c.find(x => x.data.firstName === 'Anna'); await fetch('/fake/upsert', { method: 'POST', body: JSON.stringify({ path: me.path, data: { ...me.data, photo: v } }) }); return me.data.photo; }, v);
    const old = await setPhoto(null); await A.waitForTimeout(800);
    await A.goto(BASE + 'kund'); await A.waitForSelector('.attn >> text=Gör klart din profil');
    await A.click('.cat[data-act=newcat] >> nth=0'); await A.waitForSelector('.sheet [data-act=svcpick]'); await A.click('.sheet [data-act=close]'); await A.waitForTimeout(400);
    await A.click('.attn [data-act=needgo]'); await A.waitForSelector('details.acc[open] >> text=Ladda upp profilbild'); await A.screenshot({ path: '/tmp/s-needs.png' });
    await setPhoto(old); await A.waitForTimeout(800); await A.goto(BASE + 'kund'); await A.waitForTimeout(500);
    if (await A.$('.attn >> text=Gör klart din profil')) throw new Error('kravet försvann inte när bilden fanns');
  });
  await step('kund lägger upp jobb (adress hamnar i privat dokument)', async () => {
    await A.click('[data-act=newcat][data-cat=tradgard]'); await A.waitForSelector('.sheet.full'); await A.waitForTimeout(500); await A.screenshot({ path: '/tmp/s-svc.png' }); await A.click('.cat[data-act=svcpick] >> text=Klippa gräs'); await A.waitForSelector('form[data-form=svcDesc]'); await A.waitForTimeout(500); await A.screenshot({ path: '/tmp/s-svcdesc.png' });
    await A.fill('form[data-form=svcDesc] [name=desc]', 'Gräsmattan behöver klippas.'); await A.click('form[data-form=svcDesc] button.pri'); await A.waitForSelector('form[data-form=nl3]');
    await A.click(NEXT); await A.click(NEXT);  await A.waitForSelector('form[data-form=nl3] .err:visible:has-text("bild på jobbet")');
    await A.setInputFiles('[data-change=nlimg]', '/tmp/p.png'); await A.waitForSelector('.imgpick img'); await A.click(NEXT);
    await A.click('[data-act=nlwhen][data-v=scheduled]'); await A.waitForSelector('.cal .wheel'); await A.screenshot({ path: '/tmp/s-new-cal.png', fullPage: true });
    await A.click(NEXT); await A.fill('[name=dur]', '120'); await A.click(NEXT);
    await A.click('[data-act=draftsave]'); await A.waitForSelector('.draft >> text=Klippa gräs'); await A.click('[data-act=draftopen]'); await A.waitForSelector('form[data-form=nl3] .imgpick img', { state: 'attached' });
    await A.click(NEXT); await A.click(NEXT); await A.click('[data-act=nlwhen][data-v=now]'); await A.click(NEXT); await A.click(NEXT); await A.click(PUB); await A.waitForSelector('.sheet >> text=Ingen har visat intresse');
    const chk = await A.evaluate(async () => { const sel = b => fetch('/fake/select', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
      const l = await sel({ parent: 'listings' }); const s = await sel({ parent: 'lsecret' }); return { l: l[0] && l[0].data, s: s[0] && s[0].data }; });
    if (!chk.l || 'address' in chk.l || 'instr' in chk.l) throw new Error('adress ligger kvar i annonsen ' + JSON.stringify(chk.l));
    if (!chk.s || !/Storgatan/.test(chk.s.address)) throw new Error('privat dokument saknar adress ' + JSON.stringify(chk.s));
    A.on('dialog', d => d.accept());
    await A.goto(BASE + 'kund'); await A.waitForSelector('[data-act=newcat][data-cat=stad]'); await A.click('[data-act=newcat][data-cat=stad]'); await A.waitForSelector('.sheet.full'); await A.locator('.cat[data-act=svcpick]').first().click(); await A.waitForSelector('form[data-form=svcDesc]');
    await A.fill('form[data-form=svcDesc] [name=desc]', 'Städa en lägenhet.'); await A.click('form[data-form=svcDesc] button.pri'); await A.waitForSelector('form[data-form=nl3]');
    await A.click(NEXT); await A.setInputFiles('[data-change=nlimg]', '/tmp/p.png'); await A.waitForSelector('.imgpick img'); await A.click(NEXT); await A.click(NEXT); await A.fill('[name=dur]', '120'); await A.click(NEXT); await A.click(PUB); await A.waitForSelector('.sheet >> text=Ingen har visat intresse');
    await A.goto(BASE + 'kund'); await A.waitForSelector('.lcard >> text=Dammsuga'); await A.click('.lcard >> text=Dammsuga'); await A.waitForSelector('[data-act=ov][data-type=cancel]'); await A.click('[data-act=ov][data-type=cancel]'); await A.waitForSelector('form[data-form=cancel]'); await A.click('form[data-form=cancel] button.bad'); await A.waitForFunction(() => !document.querySelector('.sheet'), null, { timeout: 10000 });
    const left = await A.evaluate(async () => { const r = await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'listings' }) }).then(r => r.json()); return r.map(x => x.data.desc); });
    if (left.some(d => /Städa en lägenhet/.test(d))) throw new Error('annonsen låg kvar efter borttagning: ' + JSON.stringify(left)); if (!left.some(d => /Gräsmattan/.test(d))) throw new Error('fel annons togs bort: ' + JSON.stringify(left));
  });
  await step('kunden redigerar annonsen innan någon visat intresse', async () => {
    await A.goto(BASE + 'kund'); await A.waitForSelector('.lcard >> text=Klippa'); await A.click('.lcard >> text=Klippa');
    await A.click('[data-act=ledit]'); await A.waitForSelector('text=Du redigerar en publicerad annons'); await A.waitForTimeout(400); await A.screenshot({ path: '/tmp/s-edit.png', fullPage: true }); if (await A.locator('text=Byt tjänst').count()) throw new Error('Byt tjänst syns när man redigerar');
    if (await A.locator('.bottomnav').isVisible()) throw new Error('menyn ska vara dold medan annonsen fylls i'); await A.click('[data-act=leditcancel]'); await A.waitForSelector('.sheet'); await A.click('.sheet [data-act=close]'); await A.waitForTimeout(300); await A.click('.bottomnav a[data-act=plusnew]'); await A.waitForSelector('text=Vad behöver du hjälp med?'); if (await A.locator('text=Du redigerar').count()) throw new Error('plusknappen öppnade redigeringen i stället för en ny annons');
    await A.goto(BASE + 'kund'); await A.waitForSelector('.lcard.pending'); await A.click('.lcard.pending'); await A.click('[data-act=ledit]'); await A.waitForSelector('text=Du redigerar en publicerad annons');
    await A.fill('form[data-form=nl3] [name=desc]', 'Gräsmattan behöver klippas, både fram och bak.'); for (let i = 0; i < 4; i++) await A.click(NEXT); await A.click(PUB);
    await A.waitForSelector('.sheet >> text=både fram och bak', { timeout: 10000 }); await A.click('.sheet [data-act=close], .sheet .x, .sheet button[aria-label=Stäng]').catch(() => A.keyboard.press('Escape'));
    await A.goto(BASE + 'kund'); await A.waitForSelector('.lcard.pending'); await A.waitForTimeout(600); await A.screenshot({ path: '/tmp/s-pending.png' });
  });
  await step('joxare skapar konto med foto och CV (uppladdning)', async () => {
    await signup(B, 'elias@x.se', 'joxare22');
    await B.click('a[data-r=joxare] >> text=Bli joxare'); await B.waitForSelector('form[data-form=regJoxare]'); if (new URL(B.url()).pathname !== '/joxare') throw new Error('fel adress ' + B.url());
    await B.fill('[name=firstName]', 'Elias'); await B.fill('[name=lastName]', 'Nord'); await B.fill('[name=pnr]', '19811218-9876'); await B.click('.segopt >> text=Universitetsstudent'); await B.waitForSelector('[name=school_uni]', { state: 'visible' }); if (await B.isVisible('[name=school_gy]')) throw new Error('gymnasielistan syns för universitetsstudent'); await B.waitForTimeout(900); await B.screenshot({ path: '/tmp/s-reg-uni.png' }); await B.click('.segopt >> text=Gymnasieelev'); await B.selectOption('[name=school_gy]', 'Katedralskolan'); await B.selectOption('[name=ort]', 'Växjö'); await B.fill('[name=phone]', '0701112233');
    await B.setInputFiles('[name=photo]', '/tmp/p.png'); await B.setInputFiles('[name=cv]', '/tmp/cv.pdf'); await B.check('[name=terms]');
    await B.click('form[data-form=regJoxare] button.pri'); await B.waitForSelector('text=Hej Elias');
    const up = await B.evaluate(async () => { const w = await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'workers' }) }).then(r => r.json());
      const ph = w[0] && w[0].data.photo; if (!ph) return 'inget foto-id';
      if (!/^private:[0-9a-f-]+\/cv\//.test(w[0].data.cv || '')) return 'CV ligger inte privat: ' + w[0].data.cv; const r = await fetch('/fake/file/' + encodeURIComponent(ph), { method: 'POST' }); return r.ok ? 'ok' : 'filen saknas ' + ph; });
    if (up !== 'ok') throw new Error('uppladdning: ' + up);
    await B.goto(BASE + 'joxare/profile'); await B.reload(); await B.waitForSelector('details.editbox'); if (!(await B.$('details.editbox[open]'))) await B.click('details.editbox > summary'); await B.waitForSelector('a.hint >> text=Visa nuvarande');
    await B.waitForFunction(() => /signed=1/.test(document.querySelector('a.hint').getAttribute('href')), null, { timeout: 5000 });
  });
  await step('joxaren skickar in ID-bilder', async () => {
    await B.goto(BASE + 'joxare/profile'); await B.waitForSelector('[data-k=idFront]', { state: 'attached' });
    if (await B.locator('details[open]').count()) throw new Error('bildflödet ska vara hopfällt tills Didit inte går att starta');
    await B.click('[data-act=diditgo]'); await B.waitForSelector('details[open]');
    await B.setInputFiles('[data-k=idFront]', '/tmp/p.png'); await B.waitForSelector('.idsteps li.done');
    await B.setInputFiles('[data-k=idSelfie]', '/tmp/p.png'); await B.waitForSelector('[data-act=idsend]:not([disabled])');
    await B.screenshot({ path: '/tmp/s-id.png', fullPage: true });
    await B.click('[data-act=idsend]'); await B.waitForSelector('text=Vi granskar ditt ID');
  });
  await step('overifierad joxare kan inte börja jobba', async () => {
    await B.goto(BASE + 'joxare'); await B.waitForSelector('.vgate'); if (await B.$('.radar')) throw new Error('radarn syns trots att joxaren inte är verifierad');
    if (await B.$(".schedcard")) throw new Error("schemakortet syns trots att schemat är arkiverat");
    await signup(C, 'admin@joxat.test', 'admin1234'); await C.goto(BASE + 'admin'); await C.waitForSelector('[data-act=atab][data-v=pay]');
    await C.click('[data-act=atab][data-v=verif]'); await C.click('[data-act=averif][data-f=schoolVerified]'); await B.waitForTimeout(800);
    if (await B.$('.radar')) throw new Error('radarn syns med bara skolan verifierad');
    await C.click('[data-act=apnr]'); await C.waitForSelector('.idreview img'); await C.click('[data-act=aidok]');
    await B.waitForSelector('.radar', { timeout: 15000 });
  });
  await step('joxaren ser jobbet i realtid men inte adressen', async () => {
    await B.goto(BASE + 'joxare'); await B.waitForSelector('.radar'); await B.screenshot({ path: '/tmp/s-radar-off.png' }); await B.click('.radar'); await B.waitForSelector('.radarbox.on');
    await B.click('[data-act=rmode][data-v=list]').catch(() => {});
    await B.waitForSelector('.jobad >> text=Klippa gräs', { timeout: 15000 }); await B.waitForTimeout(700); await B.screenshot({ path: '/tmp/s-radar-on.png' });
    await B.click('.jobad >> text=Klippa gräs'); if (await B.isVisible('text=Storgatan')) throw new Error('adressen läckte');
    await B.click('[data-act=interest]'); await B.waitForSelector('text=Du har visat intresse');
  });
  await step('kunden väljer joxaren', async () => {
    await A.goto(BASE + 'kund'); await A.click('.card.tap >> text=Klippa gräs', { timeout: 15000 }); await A.waitForSelector('.waitcard'); await A.waitForTimeout(400); await A.screenshot({ path: '/tmp/s-jobsheet.png' }); await A.click('.sheet >> text=Välj joxare'); await A.waitForSelector('.swcard[data-swipe=pick]', { timeout: 15000 }); await A.click('.round.yes'); await A.waitForSelector('.sheet >> text=Din bokning');
  });
  await step('bokad joxare ser adressen, på väg och framme', async () => {
    await B.goto(BASE + 'joxare/schema'); await B.reload(); await B.click('.card.tap >> text=Klippa gräs', { timeout: 15000 }); await B.waitForSelector('text=Storgatan', { timeout: 10000 }); await B.waitForSelector('.bookcard'); await (await B.$('.bookcard')).scrollIntoViewIfNeeded(); await B.screenshot({ path: '/tmp/s-bookcard.png' });
    await B.click('[data-act=onway]'); await B.waitForSelector('[data-act=arrived]'); await B.click('[data-act=arrived]'); await B.waitForSelector('form[data-form=code]'); await A.goto(BASE + 'kund'); await A.waitForSelector('.lcard .stepper'); await A.screenshot({ path: '/tmp/s-stepper.png' });
  });
  await step('säkerhetskoder kontrolleras på servern', async () => {
    await A.goto(BASE + 'kund'); await A.reload(); await A.click('.card.tap >> text=Klippa gräs'); await A.waitForSelector('.codebox'); const kcode = (await A.textContent('.codebox')).trim();
    const hashVisible = await A.evaluate(() => JSON.stringify((window.S || {}).listings || '').includes('codeHash') && /[0-9a-f]{64}/.test(JSON.stringify(window.S && window.S.listings)));
    if (hashVisible) throw new Error('kodhash synlig i klienten');
    const wrong = kcode === '0000' ? '1111' : '0000';
    const sneak = await B.evaluate(async () => { const l = await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'listings' }) }).then(r => r.json()); const x = l.find(y => y.data.status === 'arrived');
      return (await fetch('/fake/rpc/joxat_update', { method: 'POST', headers: { 'x-fake-uid': x.data.workerId, 'x-fake-email': 'joxare@x.se' }, body: JSON.stringify({ p: x.path, patch: { status: 'verified' } }) })).status; });
    if (sneak !== 403) throw new Error('joxaren kunde verifiera jobbet utan kod: ' + sneak);
    await B.fill('input.code', wrong); await B.click('form[data-form=code] button'); await B.waitForSelector('#toast >> text=Fel kod');
    await B.fill('input.code', kcode); await B.click('form[data-form=code] button');
    await A.waitForSelector('text=Vem tar bilder på jobbet?', { timeout: 10000 }); await A.screenshot({ path: '/tmp/s-03-verified.png', fullPage: true }); await A.click('[data-act=setphoto][data-v=both]'); await A.waitForSelector('text=Välj bildregler', { state: 'hidden', timeout: 10000 });
  });
  await step('admin får adminpanelen', async () => {
    await C.goto(BASE + 'admin'); await C.waitForSelector('[data-act=atab][data-v=pay]');
  });
  await step('admin godkänner joxarens ID', async () => {
    await B.goto(BASE + 'joxare/profile'); await B.waitForSelector('.pill.ok:text-matches("ID klart|Verifierad")', { timeout: 30000 });
  });
  await step('admin lägger till och tar bort testkonton', async () => {
    await C.click('[data-act=atab][data-v=cfg]'); await C.waitForSelector('#tst-h');
    await C.fill('form[data-form=testerAdd] [name=email]', 'tester@x.se'); await C.click('form[data-form=testerAdd] button.pri');
    await C.waitForSelector('text=tester@x.se'); await C.waitForSelector('text=Inte registrerad än');
    if (await C.inputValue('form[data-form=testerAdd] [name=email]')) throw new Error('fältet töms inte'); await C.fill('form[data-form=testerAdd] [name=email]', 'elias@x.se'); await C.click('form[data-form=testerAdd] button.pri'); await C.waitForSelector('li >> text=elias@x.se');
    await C.waitForSelector('li:has-text("elias@x.se") >> text=Konto skapat');
    C.once('dialog', d => d.accept()); await C.click('[data-act=testerdel][data-email="tester@x.se"]'); await C.waitForSelector('li:has-text("tester@x.se")', { state: 'detached' });
    await C.screenshot({ path: '/tmp/s-testers.png', fullPage: true });
    await B.reload(); await B.waitForFunction(() => window.JOXAT_HOSTED && window.JOXAT_HOSTED.tester === true, null, { timeout: 10000 });
    await A.reload(); await A.waitForFunction(() => window.JOXAT_HOSTED && window.JOXAT_HOSTED.tester === false, null, { timeout: 10000 });
  });
  await step('startsida för nya, en profil går direkt rätt och djuplänkar fungerar', async () => {
    await B.goto(BASE); await B.waitForFunction(() => location.pathname === '/joxare', null, { timeout: 10000 });
    await A.goto(BASE); await A.waitForFunction(() => location.pathname === '/kund', null, { timeout: 10000 });
    if (await A.locator('.door').count()) throw new Error('startsidan visas fortfarande');
    const F = await mkCtx('nav'); await signup(F, 'nav@x.se', 'hemligt56');
    await F.fill('[name=firstName]', 'Nora'); await F.fill('[name=lastName]', 'Ek'); await F.selectOption('[name=ort]', 'Växjö'); await F.fill('[name=address]', 'Lillgatan 2, Växjö'); await F.fill('[name=phone]', '0702223344'); await F.setInputFiles('form[data-form=regKund] [name=photo]', '/tmp/p.png'); await F.check('[name=terms]');
    await F.click('form[data-form=regKund] button.pri'); await F.waitForSelector('text=Hej Nora!');
    await F.goto(BASE + 'kund/settings'); await F.waitForSelector('h1 >> text=Inställningar');
    if (new URL(F.url()).pathname !== '/kund/settings') throw new Error('djuplänken ändrades: ' + F.url());
    const href = await F.getAttribute('.bottomnav a[data-r=kund-schema]', 'href'); if (href !== '/kund/schema') throw new Error('länken har ingen riktig adress: ' + href);
    await F.click('.bottomnav a[data-r=kund-schema]'); await F.waitForFunction(() => location.pathname === '/kund/schema');
    await F.goBack(); await F.waitForFunction(() => location.pathname === '/kund/settings'); await F.waitForSelector('h1 >> text=Inställningar');
    await A.goto(BASE + '#kund-schema'); await A.waitForFunction(() => location.pathname === '/kund/schema', null, { timeout: 10000 });
  });
  await step('admin.joxat.se öppnar adminpanelen direkt', async () => {
    const P = await mkCtx('adminhost');
    await P.goto('http://admin.localhost:8879/'); await P.waitForSelector('#jx-auth');
    await P.fill('#jx-auth [name=email]', 'admin@joxat.test'); await P.fill('#jx-auth [name=pw]', 'admin1234'); await P.click('#jx-auth button.pri');
    await P.waitForSelector('[data-act=atab][data-v=pay]', { timeout: 15000 }); if (new URL(P.url()).pathname !== '/') throw new Error('adress ' + P.url());
  });
  await step('inloggningen finns kvar efter omladdning', async () => {
    await A.reload(); await A.waitForFunction(() => !document.getElementById('jx-auth') && /Joxat|Hej/.test(document.getElementById('app').textContent) && !document.querySelector('#app .boot'), null, { timeout: 10000 });
  });
  await step('kunden måste swisha när jobbet är klart', async () => {
    const r = await A.evaluate(async () => { const sel = b => fetch('/fake/select', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
      const up = (path, data) => fetch('/fake/upsert', { method: 'POST', body: JSON.stringify({ path, data }) });
      const cfg = (await sel({ path: 'config/app' }))[0]; await up('config/app', { ...(cfg ? cfg.data : {}), swishNumber: '123 456 78 90', swishName: 'Joxat Sweden' });
      const l = (await sel({ parent: 'listings' }))[0]; await up(l.path, { ...l.data, status: 'done', doneAt: Date.now() }); return l.id; });
    await A.goto(BASE + 'kund'); await A.waitForSelector('.sheet >> text=Dags att betala', { timeout: 15000 }); await A.waitForTimeout(700); await A.screenshot({ path: '/tmp/s-pay.png' });
    const href = await A.getAttribute('.sheet a.swishbtn', 'href'); if (href !== 'swish://') throw new Error('fel Swish-länk ' + href);
    const rows = await A.innerText('.sheet .swcard-pay'); if (!/123 456 78 90/.test(rows) || !/180 kr/.test(rows) || !/Joxat \(Elias N\.\) 180 kr JX/.test(rows)) throw new Error('fel Swish-uppgifter ' + rows.replace(/\s+/g, ' '));
    await A.screenshot({ path: '/tmp/s-pay.png' });
    await A.click('.sheet [data-act=payrep]'); await A.waitForSelector('text=Dags att betala', { state: 'detached', timeout: 15000 });
  });
  await step('team: exempelteam och exempeljoxare syns men går inte att skicka förfrågan till', async () => {
    await A.goto(BASE + 'kund-workers'); await A.waitForSelector('[data-act=wtab]');
    await A.click('[data-act=wtab][data-v=joxare]'); await A.waitForSelector('text=Elin A.');
    await A.click('[data-act=wtab][data-v=team]'); await A.waitForSelector('text=Växjö Städteam'); await A.screenshot({ path: '/tmp/s-teams.png' });
    await A.fill('[data-tsearch]', 'flytt'); const vis = await A.$$eval('.tm-card', cs => cs.filter(c => !c.hidden).map(c => c.dataset.id)); if (vis.join() !== 'demo-t1,demo-t2' && vis.join() !== 'demo-t2,demo-t1') throw new Error('sök fel: ' + vis);
    await A.fill('[data-tsearch]', 'zzzz'); await A.waitForSelector('.tm-none:not([hidden])'); await A.fill('[data-tsearch]', '');
    await A.selectOption('select[data-change=tsort]', 'price'); await A.waitForFunction(() => document.querySelector('.tm-card')?.dataset.id === 'demo-t5'); await A.selectOption('select[data-change=tsort]', 'rate');
    await A.click('[data-type=team][data-id=demo-t1]'); await A.waitForSelector('.sheet >> text=Så jobbar teamet'); await A.waitForSelector('.sheet >> text=900–1 400 kr'); await A.waitForSelector('.sheet >> text=Extra städtimme'); await A.waitForTimeout(900); await A.screenshot({ path: '/tmp/s-team.png' });
    await A.click('.sheet [data-act=treqnew]'); await A.click('.sheet [data-act=tfill][data-v="Nästa helg"]'); if (await A.inputValue('.sheet [name=wish]') !== 'Nästa helg') throw new Error('snabbval tid'); await A.click('.sheet [data-act=tsvc]'); if (!(await A.inputValue('.sheet textarea[name=desc]')).startsWith('Hemstädning')) throw new Error('tjänsteval'); await A.fill('.sheet textarea[name=desc]', 'Flyttstäd av en trea');
    await A.click('.sheet form[data-form=treqNew] button.pri'); await A.waitForSelector('.sheet .err:visible:has-text("inte emot")');
  });
  await step('team: godkänt team → förfrågan → prisförslag → kunden godkänner', async () => {
    await A.evaluate(async () => { const sel = b => fetch('/fake/select', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json());
      const up = (path, data) => fetch('/fake/upsert', { method: 'POST', body: JSON.stringify({ path, data }) });
      const w = await sel({ parent: 'workers' }); const id = w[0].id;
      await up('teams/t1', { name: 'Testteamet', cat: 'stad', focus: 'Hemstäd', services: [{ name: 'Hemstädning', from: 900, to: 1400, unit: 'job' }], hours: [{ days: 'Vardagar', from: '17:00', to: '19:00' }], members: [id, 'demo-1'], leader: id, bio: 'Vi städar snabbt.', at: Date.now() });
      await up('teamok/t1', { ok: true, fee: 0.12, at: Date.now() }); });
    await A.goto(BASE + 'kund-workers'); await A.click('[data-act=wtab][data-v=team]'); await A.waitForSelector('[data-type=team][data-id=t1]');
    await A.click('[data-type=team][data-id=t1]'); await A.waitForSelector('.sheet [data-act=treqnew]'); await A.click('.sheet [data-act=treqnew]');
    await A.fill('.sheet textarea[name=desc]', 'Städa en trea på 70 kvm'); await A.fill('.sheet input[name=wish]', 'lördag förmiddag');
    await A.click('.sheet form[data-form=treqNew] button.pri'); await A.waitForSelector('.sheet .tm-steps li.now >> text=Förfrågan'); await A.waitForSelector('.sheet .tm-wait');
    await B.goto(BASE + 'joxare-settings'); await B.waitForSelector('[data-type=team][data-id=t1]'); await B.click('[data-type=team][data-id=t1]');
    await B.waitForSelector('.sheet [data-type=treq]'); await B.click('.sheet [data-type=treq]');
    await B.waitForSelector('.sheet form[data-form=treqOffer]'); await B.waitForTimeout(900); await B.evaluate(() => document.querySelector('.sheet form[data-form=treqOffer]').scrollIntoView()); await B.screenshot({ path: '/tmp/s-treq-leader.png' });
    await B.fill('.sheet input[name=price]', '900'); await B.fill('.sheet input[name=date]', '2026-12-20'); await B.fill('.sheet input[name=from]', '09:00'); await B.fill('.sheet input[name=to]', '12:00');
    await B.click('.sheet form[data-form=treqOffer] button.pri'); await B.waitForSelector('.sheet >> text=Joxat behåller 12 %');
    await A.waitForSelector('.sheet [data-act=treqacc]', { timeout: 15000 }); await A.screenshot({ path: '/tmp/s-treq-kund.png' });
    await A.fill('.sheet form[data-form=treqMsg] input[name=text]', 'Låter bra!'); await A.click('.sheet form[data-form=treqMsg] button.pri'); await A.waitForSelector('.sheet >> text=Låter bra!');
    await A.click('.sheet [data-act=treqacc]'); await A.waitForSelector('.sheet >> text=Överenskommet', { timeout: 15000 });
  });
  await step('team: kunden swishar, admin bekräftar, utbetalning till teamets konto, kontobyte', async () => {
    await A.waitForSelector('.sheet .swcard-pay'); const sw = await A.innerText('.sheet .swcard-pay');
    if (!/900 kr/.test(sw) || !/Joxat \(Testteamet\) 900 kr T[0-9A-Z]{6}/.test(sw)) throw new Error('fel teamswish ' + sw.replace(/\s+/g, ' '));
    await A.screenshot({ path: '/tmp/s-team-pay.png' });
    await A.click('.sheet [data-act=tpayrep]'); await A.waitForSelector('.sheet >> text=Du angav');
    await B.goto(BASE + 'joxare-settings'); await B.click('[data-type=team][data-id=t1]'); await B.waitForSelector('.sheet [data-type=treq]'); await B.click('.sheet [data-type=treq]');
    await B.waitForSelector('.sheet >> text=Väntar på kundens betalning'); await B.waitForSelector('.sheet >> text=inte lagt in ert utbetalningskonto');
    C.on('dialog', d => d.accept());
    await C.goto(BASE + 'admin'); await C.click('[data-act=atab][data-v=teams]'); await C.waitForSelector('tr:has-text("Testteamet")');
    await C.click('[data-act=apayload]'); await C.waitForSelector('text=Kunden har swishat');
    const tr = C.locator('tr:has-text("Testteamet") input[name=nr]'); await tr.fill('070 123 45 67'); await C.locator('tr:has-text("Testteamet") input[name=name]').fill('Testteamet AB'); await C.locator('[data-act=tacctsave][data-id=t1]').click();
    await C.waitForSelector('text=Bekräfta mottagen'); await C.click('[data-act=tpaid]'); await C.waitForSelector('text=Markera utbetald till 070 123 45 67');
    const paid = await C.evaluate(async () => (await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'paid' }) }).then(r => r.json())).map(x => x.data).filter(d => d.team));
    if (paid.length !== 1 || paid[0].amount !== 900 || paid[0].fee !== 108 || paid[0].payout !== 792) throw new Error('fel paid ' + JSON.stringify(paid));
    await C.click('[data-act=tpayout]'); await C.waitForSelector('text=Utbetald', { timeout: 15000 });
    await B.waitForSelector('.sheet >> text=Utbetalt', { timeout: 15000 }); await A.waitForSelector('.sheet >> text=är mottagen', { timeout: 15000 });
    // ledaren begär kontobyte, admin godkänner
    await B.goto(BASE + 'joxare-settings'); await B.click('[data-type=team][data-id=t1]'); await B.waitForSelector('.sheet form[data-form=teamAcctReq]');
    await B.fill('.sheet form[data-form=teamAcctReq] input[name=nr]', '0709999999'); await B.fill('.sheet form[data-form=teamAcctReq] input[name=name]', 'Nytt konto'); await B.click('.sheet form[data-form=teamAcctReq] button');
    await B.waitForSelector('.sheet >> text=Begäran om nytt konto väntar', { timeout: 8000 }).catch(async e => { console.log('DBG', (await B.innerText('.sheet')).replace(/\s+/g, ' ').slice(0, 900), await B.evaluate(async () => JSON.stringify(await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'teampayreq' }) }).then(r => r.json())))); throw e; });
    await C.goto(BASE + 'admin'); await C.click('[data-act=atab][data-v=teams]'); await C.waitForSelector('[data-act=tacctdec][data-v="1"]'); await C.click('[data-act=tacctdec][data-v="1"]');
    await C.waitForFunction(() => !document.querySelector('[data-act=tacctdec]'));
    const a = await C.evaluate(async () => (await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ path: 'teampay/t1' }) }).then(r => r.json()))[0]);
    if (!a || a.data.nr !== '0709999999') throw new Error('kontot byttes inte ' + JSON.stringify(a));
  });
  await step('team: admin godkänner team och sätter avtalad provision', async () => {
    await A.evaluate(async () => { const up = (path, data) => fetch('/fake/upsert', { method: 'POST', body: JSON.stringify({ path, data }) });
      await fetch('/fake/delete', { method: 'POST', body: JSON.stringify({ path: 'teamok/t1' }) }).catch(() => {});
      const sel = b => fetch('/fake/select', { method: 'POST', body: JSON.stringify(b) }).then(r => r.json()); const w = await sel({ parent: 'workers' });
      await up('teams/t2', { name: 'Väntande Team', cat: 'tradgard', focus: 'Gräs', services: [{ name: 'Gräsklippning', from: 500, to: null, unit: 'job' }], hours: [{ days: 'Helger', from: '10:00', to: '14:00' }], members: [w[0].id], leader: w[0].id, at: Date.now() }); });
    await C.goto(BASE + 'admin'); await C.waitForSelector('[data-act=atab][data-v=teams]'); await C.click('[data-act=atab][data-v=teams]');
    await C.waitForSelector('tr:has-text("Väntande Team")'); await C.screenshot({ path: '/tmp/s-admin-teams.png' });
    const row = C.locator('tr:has-text("Väntande Team")'); await row.locator('input[name=fee]').fill('20'); await row.locator('[data-act=teamdec][data-ok="1"]').click();
    await C.waitForSelector('tr:has-text("Väntande Team") .pill.ok');
    const ok = await C.evaluate(async () => (await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ path: 'teamok/t2' }) }).then(r => r.json()))[0]);
    if (!ok || !ok.data.ok || Math.abs(ok.data.fee - 0.2) > 1e-9) throw new Error('fel teamok ' + JSON.stringify(ok));
  });
  await step('team: bara admin skapar team (joxare kan inte), logga/pris/tider sparas', async () => {
    await A.evaluate(async () => { const up = (path, data) => fetch('/fake/upsert', { method: 'POST', body: JSON.stringify({ path, data }) });
      await up('workers/w2x', { firstName: 'Kim', lastName: 'Test', school: 'Linnéuniversitetet', createdAt: Date.now() }); await up('verifications/w2x', { idVerified: true, schoolVerified: true }); });
    // joxare utan admin: formuläret öppnas inte
    await B.goto(BASE + 'joxare-settings'); await B.waitForSelector('a.btn[href^="mailto:contact@joxat.se"]');
    const href = await B.getAttribute('a.btn[href^="mailto:contact@joxat.se"]', 'href'); if (!/Erfarenhet/.test(decodeURIComponent(href))) throw new Error('mejlmallen saknar frågor');
    if (await B.locator('[data-type=teamform]').count() && (await B.locator('.card [data-type=teamform]').count())) throw new Error('joxare ser Skapa team-knapp');
    await C.goto(BASE + 'admin'); await C.click('[data-act=atab][data-v=teams]'); await C.waitForSelector('[data-type=teamform]'); await C.click('button[data-type=teamform]:not([data-id])');
    await C.waitForSelector('.sheet form[data-form=teamSave]');
    const opts = await C.$$eval('.sheet select[name=leader] option', o => o.length); if (opts < 2) throw new Error('för få ledare ' + opts);
    await C.fill('.sheet input[name=name]', 'Adminskapat Team'); await C.fill('.sheet input[name=sn0]', 'Flyttstädning'); await C.fill('.sheet input[name=sf0]', '1800'); await C.fill('.sheet input[name=st0]', '3500'); await C.fill('.sheet input[name=fee]', '18');
    await C.fill('.sheet input[name=hf0]', '08:00'); await C.fill('.sheet input[name=ht0]', '12:00');
    await C.selectOption('.sheet select[name=leader]', 'w2x'); const boxes = await C.$$('.sheet input[name=m]'); for (const bx of boxes) { const v = await bx.getAttribute('value'); if (v !== 'w2x') { await bx.check(); break; } }
    await C.click('.sheet form[data-form=teamSave] button.pri'); await C.waitForSelector('tr:has-text("Adminskapat Team") .pill.ok', { timeout: 15000 });
    const ok = await C.evaluate(async () => { const t = (await fetch('/fake/select', { method: 'POST', body: JSON.stringify({ parent: 'teamok' }) }).then(r => r.json())); return t.map(x => x.data); });
    if (!ok.some(x => x.ok && Math.abs(x.fee - 0.18) < 1e-9)) throw new Error('fel provision ' + JSON.stringify(ok));
  });
  if (process.env.SHOTS) for (const [P, tag, routes] of [[A, 'k', ['kund', 'kund-workers', 'kund-new', 'kund-schema', 'kund-settings']], [B, 'j', ['joxare', 'joxare-schema', 'joxare-wallet', 'joxare-profile', 'joxare-settings']]]) {
    for (const r of routes) { try { await P.goto(BASE + r); await P.waitForTimeout(1200); await P.screenshot({ path: `/tmp/v-${tag}-${r}.png` }); await P.screenshot({ path: `/tmp/vf-${tag}-${r}.png`, fullPage: true }); if (process.env.WORDS) { const w = await P.evaluate(() => { const m = document.querySelector('.shell .page'); const t = m ? m.innerText : ''; return { words: t.split(/\s+/).filter(Boolean).length, cards: m ? m.querySelectorAll('.card,.lcard,.attn,.sec,.tm-card,.hero-wrap').length : 0, h: document.documentElement.scrollHeight }; }); require('fs').appendFileSync('/tmp/words.txt', `${tag}-${r} ${JSON.stringify(w)}\n`); } if (r === 'joxare') { await P.click('.radar'); await P.waitForTimeout(1600); await P.screenshot({ path: '/tmp/v-j-radar2.png' }); await P.click('.radar'); await P.waitForTimeout(1600); } } catch (e) { console.log('shot', r, e.message.split('\n')[0]); } }
  }
  await step('logga ut och in igen', async () => {
    const D = await mkCtx('ny'); await signup(D, 'ny@x.se', 'hemligt34');
    await D.waitForSelector('text=Inloggad som ny@x.se'); D.on('dialog', d => d.accept()); await D.click('[data-act=logout]'); await D.waitForSelector('#jx-auth');
    await D.reload(); await D.waitForSelector('#jx-auth');   // utloggad även efter omladdning
    await D.fill('#jx-auth [name=email]', 'ny@x.se'); await D.fill('#jx-auth [name=pw]', 'hemligt34'); await D.click('#jx-auth button.pri'); await D.waitForSelector('.st2-card.k');
  });
  await step('lösenordsbyte kräver rätt nuvarande lösenord', async () => {
    const t = (cur, nw) => A.evaluate(([c, n]) => window.JOXAT_HOSTED.changePassword(c, n).then(() => 'ok', e => e.message), [cur, nw]);
    let r = await t('', 'Nytt12345'); if (!/nuvarande/i.test(r)) throw new Error('tomt nuvarande godtogs: ' + r);
    r = await t('fel-losen1', 'Nytt12345'); if (!/stämmer inte/.test(r)) throw new Error('fel nuvarande godtogs: ' + r);
    r = await t('hemligt12', 'hemligt12'); if (!/skilja sig/.test(r)) throw new Error('samma lösenord godtogs: ' + r);
    r = await t('hemligt12', 'Nytt12345'); if (r !== 'ok') throw new Error('korrekt byte misslyckades: ' + r);
  });
  console.log(failed ? `FEL: ${failed} steg` : 'ALLA STEG OK');
  console.log('JS-FEL:', errors.length ? errors : 'inga');
  await b.close();
})().catch(e => { console.log('KRASCH', e.message, errors); process.exit(1); });
