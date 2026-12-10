// One account for the website and the app — against a REAL WordPress with the
// snippet docs/wordpress/eko-account-link.php (tests/wp-site.sh, port 8079)
// and the Edge Functions account-link + woo-sync. LOCAL only, test accounts only.
//   bash tests/wp-site.sh up
//   npx supabase db reset && npx supabase functions serve --env-file tests/functions.test.env
//   node --test --test-concurrency=1 tests/account-link.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, test } from 'node:test';
import { KEY, URL, client, makeAdmin, ok, service, signUp, sql } from './helpers.mjs';
import { startWooMock } from './woo-mock.mjs';

const FN = `${URL}/functions/v1/account-link`;
const SITE = 'http://localhost:8079';
const LINK = 'test_link_secret_0123456789';
let woo, admin;

/** PHP inside the test WordPress (wp-cli). */
function wp(...args) {
  return execFileSync('docker', ['run', '--rm', '--network', 'eko-wp', '--add-host', 'host.docker.internal:host-gateway', '--volumes-from', 'eko-wp', '--user', '33',
    '-e', 'WORDPRESS_DB_HOST=eko-wp-db', '-e', 'WORDPRESS_DB_USER=wp', '-e', 'WORDPRESS_DB_PASSWORD=wp', '-e', 'WORDPRESS_DB_NAME=wp',
    '-e', `WORDPRESS_CONFIG_EXTRA=define('EKO_LINK_SECRET','${LINK}'); define('EKO_LINK_URL','http://host.docker.internal:54321/functions/v1/account-link');`,
    'wordpress:cli-php8.3', 'wp', '--quiet', ...args], { encoding: 'utf8' }).trim();
}
const php = (code) => wp('eval', code);
/** Website login (the same check the login forms use). */
const siteLogin = (email, password) =>
  php(`$u = wp_authenticate(${JSON.stringify(email)}, ${JSON.stringify(password)}); echo is_wp_error($u) ? 'ERR' : 'OK:' . implode(',', $u->roles);`);
const siteUser = (email) => php(`$u = get_user_by('email', ${JSON.stringify(email)}); echo $u ? implode(',', $u->roles) . '|' . $u->first_name . ' ' . $u->last_name . '|' . get_user_meta($u->ID, 'billing_phone', true) : 'NONE';`);
function siteCreate(email, pw, role = 'customer', first = 'Arta', phone = '+38344000111') {
  wp('user', 'create', email.split('@')[0] + Math.floor(Math.random() * 1e6), email, `--user_pass=${pw}`, `--role=${role}`, `--first_name=${first}`, '--last_name=Web');
  php(`update_user_meta(get_user_by('email', ${JSON.stringify(email)})->ID, 'billing_phone', ${JSON.stringify(phone)});`);
}
const appLogin = async (email, password) => !(await client().auth.signInWithPassword({ email, password })).error;
async function link(email, password) {
  const res = await fetch(FN, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'app_login', email, password }) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
/** What the app does: normal login, and on "invalid credentials" the website link, then login again. */
async function appLoginWithLink(email, password) {
  if (await appLogin(email, password)) return true;
  return (await link(email, password)).json.ok === true && (await appLogin(email, password));
}
const tick = () => fetch(`${URL}/functions/v1/woo-sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
const uniq = (n) => `${n}.${Date.now()}${Math.floor(Math.random() * 1000)}@test.local`;
/** WooCommerce "My account → Register" as wc_create_new_customer() runs it: validation filter, user, then the action. */
const siteRegister = (email, pw, { first = 'Dita', last = 'Reg', phone = '+38344999888', company = 'Biznesi Reg', nui = '811223344' } = {}) => php(`
  $_POST['billing_first_name'] = ${JSON.stringify(first)}; $_POST['billing_last_name'] = ${JSON.stringify(last)};
  $_POST['billing_phone'] = ${JSON.stringify(phone)}; $_POST['billing_company'] = ${JSON.stringify(company)};
  $_POST['eko_nui'] = ${JSON.stringify(nui)};
  $e = apply_filters('woocommerce_registration_errors', new WP_Error(), '', ${JSON.stringify(email)});
  if ($e->has_errors()) { echo 'ERR:' . implode(',', $e->get_error_codes()); return; }
  $data = array('user_login' => 'reg' . rand(), 'user_pass' => ${JSON.stringify(pw)}, 'user_email' => ${JSON.stringify(email)}, 'role' => 'customer');
  $id = wp_insert_user($data);
  do_action('woocommerce_created_customer', $id, $data, false);
  echo 'OK:' . get_user_meta($id, 'eko_link', true);`);

before(async () => {
  woo = await startWooMock(8099);
  admin = await makeAdmin('link-admin');
  assert.equal((await fetch(`${SITE}/wp-json/eko/v1/verify`, { method: 'POST' })).status, 401, 'test WordPress with the snippet is running');
});
after(() => woo?.close());

describe('website account → app', () => {
  test('wrong password: refused, nothing created; right password: app account created with name and phone', async () => {
    const email = uniq('web');
    siteCreate(email, 'WebPass123');
    assert.equal(await appLoginWithLink(email, 'wrong-pass'), false);
    assert.equal(sql(`select count(*) from auth.users where email='${email}'`), '0');
    assert.equal(await appLoginWithLink(email, 'WebPass123'), true, 'same e-mail + password works in the app');
    const p = ok(await service.from('profiles').select('full_name,phone,wholesale_status,role').eq('email', email).single());
    assert.deepEqual(p, { full_name: 'Arta Web', phone: '+38344000111', wholesale_status: 'none', role: 'retail' });
  });

  test('website "Wholesale Customer" → approved wholesale in the app', async () => {
    const email = uniq('webws');
    siteCreate(email, 'WebPass123', 'wholesale_customer');
    assert.equal(await appLoginWithLink(email, 'WebPass123'), true);
    const p = ok(await service.from('profiles').select('wholesale_status,role').eq('email', email).single());
    assert.deepEqual(p, { wholesale_status: 'approved', role: 'wholesale' });
  });

  test('password changed on the website → the app follows at the next login', async () => {
    const email = uniq('webpw');
    siteCreate(email, 'OldPass123');
    assert.equal(await appLoginWithLink(email, 'OldPass123'), true);
    php(`wp_set_password('NewPass456', get_user_by('email', ${JSON.stringify(email)})->ID);`);
    assert.equal(await appLoginWithLink(email, 'NewPass456'), true);
    assert.equal(await appLogin(email, 'OldPass123'), false, 'old password no longer works in the app');
  });
});

describe('app account → website', () => {
  test('first website login with the app password creates the WordPress user (customer)', async () => {
    const u = await signUp('appweb', { full_name: 'Blerim App', phone: '+38349111222' });
    assert.equal(siteUser(u.email), 'NONE');
    assert.equal(siteLogin(u.email, 'wrong-pass'), 'ERR');
    assert.equal(siteUser(u.email), 'NONE', 'wrong password: nothing created');
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:customer');
    assert.equal(siteUser(u.email), 'customer|Blerim App|+38349111222');
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:customer', 'next logins: WordPress itself');
  });

  test('approved wholesale in the app → "Wholesale Customer" on the website (new and existing users)', async () => {
    const u = await signUp('appws', { requested_wholesale: true, business_name: 'Biznes App' });
    ok(await admin.c.rpc('admin_review_wholesale', { p_user: u.id, p_approve: true }));
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:wholesale_customer', 'created directly as wholesale');
    // revoked in the app → back to customer on the website (scheduler job)
    ok(await admin.c.rpc('admin_review_wholesale', { p_user: u.id, p_approve: false }));
    await tick();
    assert.equal(siteUser(u.email).split('|')[0], 'customer');
    ok(await admin.c.rpc('admin_review_wholesale', { p_user: u.id, p_approve: true }));
    await tick();
    assert.equal(siteUser(u.email).split('|')[0], 'wholesale_customer');
    assert.equal(sql(`select string_agg(status, ',') from public.link_jobs where email='${u.email}'`), 'sent,sent,sent', 'approve (no website account yet), revoke, approve');
  });

  test('password changed in the app → the website follows at the next login', async () => {
    const u = await signUp('apppw');
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:customer');
    ok(await service.auth.admin.updateUserById(u.id, { password: 'Changed789' }));
    assert.equal(siteLogin(u.email, 'Changed789'), 'OK:customer');
    assert.equal(siteLogin(u.email, 'secret123'), 'ERR', 'old password no longer works on the website');
  });

  test('role "Wholesale Customer" given on the website → approved in the app (with notification); removed → revoked', async () => {
    const u = await signUp('roleweb');
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:customer');
    php(`(new WP_User(get_user_by('email', ${JSON.stringify(u.email)})->ID))->set_role('wholesale_customer');`);
    assert.equal(ok(await service.from('profiles').select('wholesale_status').eq('id', u.id).single()).wholesale_status, 'approved');
    assert.equal(sql(`select count(*) from public.notifications where recipient_id='${u.id}' and type='wholesale_approved'`), '1');
    assert.equal(sql(`select count(*) from public.link_jobs where email='${u.email}'`), '0', 'a change from the website is not sent back');
    php(`(new WP_User(get_user_by('email', ${JSON.stringify(u.email)})->ID))->set_role('customer');`);
    assert.equal(ok(await service.from('profiles').select('wholesale_status').eq('id', u.id).single()).wholesale_status, 'none');
  });
});

describe('safety', () => {
  test('administrators are never linked, in either direction', async () => {
    assert.equal(siteLogin(admin.email, 'secret123'), 'ERR', 'app administrator: no website account created');
    assert.equal(siteUser(admin.email), 'NONE');
    assert.equal((await link('wpadmin@site.test', 'wpadminpass')).json.ok, false, 'website administrator: no app account');
    assert.equal(sql("select count(*) from auth.users where email='wpadmin@site.test'"), '0');
    // an app customer whose e-mail is a website administrator's: not touched
    const c = await signUp('clash');
    php(`$id = wp_create_user('clash' . rand(), 'AdminPass1', ${JSON.stringify(c.email)}); (new WP_User($id))->set_role('administrator');`);
    assert.equal((await link(c.email, 'AdminPass1')).json.ok, false);
    assert.equal(await appLogin(c.email, 'secret123'), true, 'app password unchanged');
  });

  test('website-only endpoints need the secret; the website endpoint too', async () => {
    const call = (body, secret) => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { 'X-EKO-Link': secret } : {}) }, body: JSON.stringify(body) });
    assert.equal((await call({ action: 'wp_login', email: admin.email, password: 'secret123' })).status, 401);
    assert.equal((await call({ action: 'wholesale', email: admin.email, wholesale: true }, 'wrong-secret-wrong-secret')).status, 401);
    const v = await fetch(`${SITE}/wp-json/eko/v1/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-EKO-Link': 'nope' }, body: '{"email":"a@b.c","password":"x"}' });
    assert.equal(v.status, 401);
    const r = await fetch(`${SITE}/wp-json/eko/v1/role`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"a@b.c","wholesale":true}' });
    assert.equal(r.status, 401);
  });

  test('at most 10 link logins per e-mail per 15 minutes', async () => {
    const email = uniq('rate');
    siteCreate(email, 'RatePass123');
    for (let i = 0; i < 10; i++) assert.equal((await link(email, `bad-${i}-pass`)).status, 200);
    assert.equal((await link(email, 'RatePass123')).status, 429, 'blocked even with the right password');
    assert.equal(sql(`select count(*) from auth.users where email='${email}'`), '0');
  });
});

describe('registration on the website → app account at once', () => {
  test('registered on the website: the app account exists immediately (name, phone, business), same password; admins see the customer', async () => {
    const email = uniq('reg');
    assert.equal(siteRegister(email, 'RegPass123', { company: 'Dyqani Reg' }), 'OK:1');
    const p = ok(await service.from('profiles').select('full_name,phone,business_name,business_number,role,wholesale_status').eq('email', email).single());
    assert.deepEqual(p, { full_name: 'Dita Reg', phone: '+38344999888', business_name: 'Dyqani Reg', business_number: '811223344', role: 'retail', wholesale_status: 'pending' },
      'company details arrive; a wholesale REQUEST (pending), never approved automatically');
    assert.equal(sql(`select count(*) from public.notifications n join public.profiles a on a.id=n.recipient_id where a.role='admin' and n.type='wholesale_request' and n.data->>'email'='${email}'`) !== '0', true, 'administrators are told about the request');
    assert.equal(php(`$u = get_user_by('email', ${JSON.stringify(email)}); echo $u->first_name . '|' . $u->last_name . '|' . get_user_meta($u->ID, 'billing_company', true) . '|' . get_user_meta($u->ID, 'eko_nui', true) . '|' . get_user_meta($u->ID, 'billing_phone', true);`),
      'Dita|Reg|Dyqani Reg|811223344|+38344999888', 'saved on the website customer');
    const listed = ok(await admin.c.from('profiles').select('email').eq('email', email));
    assert.equal(listed.length, 1, 'visible to the administrator (Klientët)');
    assert.equal(await appLogin(email, 'RegPass123'), true, 'plain app login, no link needed');
    // linked: a password changed on the website follows in the app, and the other way round
    php(`wp_set_password('RegNew456', get_user_by('email', ${JSON.stringify(email)})->ID);`);
    assert.equal(await appLoginWithLink(email, 'RegNew456'), true);
    const id = sql(`select id from auth.users where email='${email}'`);
    ok(await service.auth.admin.updateUserById(id, { password: 'AppNew789' }));
    assert.equal(siteLogin(email, 'AppNew789'), 'OK:customer');
  });

  test('the website registration form asks for name, surname, company, NUI and phone', async () => {
    const email = uniq('regform');
    assert.equal(siteRegister(email, 'Form12345', { first: '', last: '', company: '', nui: '', phone: '' }),
      'ERR:eko_billing_first_name,eko_billing_last_name,eko_billing_company,eko_eko_nui,eko_billing_phone');
    assert.equal(siteRegister(email, 'Form12345', { nui: '12 34' }), 'ERR:eko_nui_format');
    assert.equal(siteRegister(email, 'Form12345', { phone: '123' }), 'ERR:eko_phone_format');
    assert.equal(siteUser(email), 'NONE', 'nothing created');
    assert.equal(sql(`select count(*) from auth.users where email='${email}'`), '0');
    const form = php(`do_action('woocommerce_register_form_start');`);
    for (const f of ['billing_first_name', 'billing_last_name', 'billing_company', 'eko_nui', 'billing_phone']) assert.match(form, new RegExp(`name="${f}"[^>]*required`));
    assert.match(form, /Numri unik i biznesit \(NUI\)/);
  });

  test('e-mail that already has an app account: not registered again; logging in with the app password creates the website user', async () => {
    const u = await signUp('regclash');
    assert.equal(siteRegister(u.email, 'Other12345'), 'ERR:eko_app_account');
    assert.equal(siteUser(u.email), 'NONE');
    assert.equal(await appLogin(u.email, 'secret123'), true, 'app password unchanged');
    assert.equal(siteLogin(u.email, 'secret123'), 'OK:customer');
  });

  test('nobody takes over an account through the other system', async () => {
    // app account made in the app; someone creates a website user with that e-mail and another password
    const u = await signUp('takeapp');
    siteCreate(u.email, 'Attacker123');
    assert.equal((await link(u.email, 'Attacker123')).json.ok, false);
    assert.equal(await appLogin(u.email, 'Attacker123'), false);
    assert.equal(await appLogin(u.email, 'secret123'), true, 'app account untouched');
    // website user made on the website; someone creates an app account with that e-mail and another password
    const email = uniq('takeweb');
    siteCreate(email, 'WebOwner123');
    ok(await service.auth.admin.createUser({ email, password: 'Attacker456', email_confirm: true }));
    assert.equal(siteLogin(email, 'Attacker456'), 'ERR');
    assert.equal(siteLogin(email, 'WebOwner123'), 'OK:customer', 'website user untouched');
  });

  test('registration calls need the secret', async () => {
    const call = (body, secret) => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { 'X-EKO-Link': secret } : {}) }, body: JSON.stringify(body) });
    const email = uniq('nosecret');
    assert.equal((await call({ action: 'wp_register', email, password: 'Pass12345' })).status, 401);
    assert.equal((await call({ action: 'exists', email: admin.email })).status, 401);
    assert.equal(sql(`select count(*) from auth.users where email='${email}'`), '0');
  });
});

describe('deleted in the app → the linked website account is deleted too', () => {
  const del = async (token, body) => {
    const r = await fetch(`${URL}/functions/v1/delete-account`, {
      method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  };
  const idOf = (email) => sql(`select id from auth.users where email='${email}'`);

  test('administrator deletes a customer registered on the website → gone on the website too', async () => {
    const email = uniq('delreg');
    assert.equal(siteRegister(email, 'DelPass123'), 'OK:1');
    const r = await del(admin.token, { action: 'admin_delete', user_id: idOf(email), admin_password: 'secret123' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.website, 'deleted');
    assert.equal(siteUser(email), 'NONE');
    assert.equal(sql(`select count(*) from auth.users where email='${email}'`), '0');
  });

  test('a website customer who came to the app deletes their own account → website account deleted too', async () => {
    const email = uniq('delself');
    siteCreate(email, 'SelfPass123');
    assert.equal(await appLoginWithLink(email, 'SelfPass123'), true);
    const { data } = await client().auth.signInWithPassword({ email, password: 'SelfPass123' });
    const r = await del(data.session.access_token, { action: 'self', password: 'SelfPass123' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.website, 'deleted');
    assert.equal(siteUser(email), 'NONE');
  });

  test('accounts that are not linked: the website account stays', async () => {
    const u = await signUp('delnolink');
    siteCreate(u.email, 'SomeoneElse123');            // made separately on the website
    const r = await del(admin.token, { action: 'admin_delete', user_id: u.id, admin_password: 'secret123' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.website, 'not_linked');
    assert.equal(siteUser(u.email).split('|')[0], 'customer', 'website user untouched');
    const none = await signUp('delnone');               // no website account at all
    const r2 = await del(admin.token, { action: 'admin_delete', user_id: none.id, admin_password: 'secret123' });
    assert.equal(r2.json.website, 'none');
  });

  test('the website delete endpoint needs the secret', async () => {
    const email = uniq('delsecret');
    siteCreate(email, 'Keep12345');
    for (const h of [{}, { 'X-EKO-Link': 'wrong-secret-wrong-secret' }]) {
      const r = await fetch(`${SITE}/wp-json/eko/v1/delete`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify({ email, app_linked: true }) });
      assert.equal(r.status, 401);
    }
    assert.equal(siteUser(email).split('|')[0], 'customer');
  });
});

describe('deleted on the website → the linked app account is deleted too', () => {
  const wpDelete = (email) => php(`require_once ABSPATH . 'wp-admin/includes/user.php'; $u = get_user_by('email', ${JSON.stringify(email)}); echo wp_delete_user($u->ID) ? 'OK' : 'ERR';`);
  const appExists = (email) => sql(`select count(*) from auth.users where email='${email}'`);

  test('registered on the website, deleted there → gone in the app (audit "website"), orders kept', async () => {
    const email = uniq('wpdel');
    assert.equal(siteRegister(email, 'WpDel12345'), 'OK:1');
    const id = sql(`select id from auth.users where email='${email}'`);
    const orderId = sql(`insert into public.orders (customer_id, status, total, delivery_name) values ('${id}', 'delivered', 10, 'Dita Reg') returning id`).split('\n')[0].trim();
    assert.equal(wpDelete(email), 'OK');
    assert.equal(appExists(email), '0');
    assert.equal(sql(`select via from public.account_deletion_audit where deleted_user_id='${id}'`), 'website');
    assert.equal(sql(`select coalesce(customer_id::text, 'unlinked') from public.orders where id='${orderId}'`), 'unlinked', 'the order stays');
  });

  test('a website customer who came to the app (app account made from the website) → deleted too', async () => {
    const email = uniq('wpdel2');
    siteCreate(email, 'WpDel2Pass1');
    assert.equal(await appLoginWithLink(email, 'WpDel2Pass1'), true);
    assert.equal(wpDelete(email), 'OK');
    assert.equal(appExists(email), '0');
  });

  test('not linked (made separately in each place) → the app account stays; administrators never', async () => {
    const u = await signUp('wpnolink');
    siteCreate(u.email, 'Separate123');
    assert.equal(wpDelete(u.email), 'OK');
    assert.equal(appExists(u.email), '1', 'app account untouched');
    assert.equal(await appLogin(u.email, 'secret123'), true);
    // the endpoint itself: secret needed; administrators skipped
    const call = (body, secret) => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(secret ? { 'X-EKO-Link': secret } : {}) }, body: JSON.stringify(body) });
    assert.equal((await call({ action: 'wp_deleted', email: u.email, wp_linked: true })).status, 401);
    assert.deepEqual(await (await call({ action: 'wp_deleted', email: admin.email, wp_linked: true }, LINK)).json(), { ok: true, result: 'skipped' });
    assert.equal(appExists(admin.email), '1');
  });

  test('deleted in the app → website deleted → nothing sent back (no loop, no error)', async () => {
    const email = uniq('noloop');
    assert.equal(siteRegister(email, 'NoLoop12345'), 'OK:1');
    const id = sql(`select id from auth.users where email='${email}'`);
    const r = await fetch(`${URL}/functions/v1/delete-account`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'admin_delete', user_id: id, admin_password: 'secret123' }) });
    assert.equal((await r.json()).website, 'deleted');
    assert.equal(siteUser(email), 'NONE');
    assert.equal(sql(`select string_agg(via, ',') from public.account_deletion_audit where deleted_user_id='${id}'`), 'admin', 'deleted once, by the administrator');
  });
});

describe('app login screen (Expo web build of the Android screens)', () => {
  test('a website-only customer logs into the app with the website e-mail and password', async () => {
    const { spawn } = await import('node:child_process');
    const { createRequire } = await import('node:module');
    const { chromium } = createRequire(import.meta.url)('playwright');
    const server = spawn('node', ['tests/serve.mjs', 'dist', '8094'], { stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 800));
    const browser = await chromium.launch();
    try {
      const email = uniq('webui');
      siteCreate(email, 'WebUiPass123');
      const pg = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'sq-AL' });
      pg.on('dialog', (d) => d.accept());
      await pg.goto('http://localhost:8094/login');
      await pg.getByTestId('email').fill(email);
      await pg.getByTestId('password').fill('WebUiPass123');
      await pg.getByTestId('login-submit').click();
      await pg.waitForURL((x) => !x.pathname.startsWith('/login'), { timeout: 20000 });
      await pg.goto('http://localhost:8094/account');
      await pg.getByText(email).first().waitFor();
    } finally {
      await browser.close();
      server.kill();
    }
  });
});
