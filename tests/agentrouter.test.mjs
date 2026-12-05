import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

process.env.TZ = 'Asia/Shanghai';
const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('agentrouter_checkin.js', root), 'utf8');
const nativeSource = readFileSync(new URL('agentrouter_checkin.egern.js', root), 'utf8');
const { default: runEgern } = await import('data:text/javascript;base64,' + Buffer.from(nativeSource).toString('base64'));
const now = Date.parse('2026-12-05T01:30:00Z');
const today = Math.floor(now / 1000) - 60;
const yesterday = Math.floor(Date.parse('2026-12-04T15:30:00Z') / 1000);
const account = { AGENTROUTER_ACCOUNT: 'test-user# secret,#=pass ' };
const json = (body, headers = {}, status = 200) => ({ status, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

function responder({ checkedIn = true, timestamp = today, loginStatus = 200, logSuccess = true, content = '签到成功，获得奖励', loginError = '' } = {}) {
  let index = 0;
  return (request) => {
    if (request.url.endsWith('/api/user/login')) {
      if (loginError) throw new Error(loginError);
      index++;
      return json({ success: true, data: { id: index, username: 'test-user', checked_in: checkedIn } }, {
        'Set-Cookie': [`session=account${index}; Path=/; HttpOnly`, 'prefs=ok; Expires=Wed, 09 Jun 2027 10:18:14 GMT; Path=/'],
      }, loginStatus);
    }
    assert.equal(request.headers['New-API-User'], String(index));
    assert.equal(request.headers.Cookie, `session=account${index}; prefs=ok`);
    if (request.url.endsWith('/api/user/self')) {
      return json({ success: true, data: { quota: 5000000, used_quota: 1000000 } });
    }
    assert.match(request.url, /\/api\/log\/self\//);
    return json({ success: logSuccess, data: { items: timestamp === null ? [] : [{ type: 4, content, created_at: timestamp }] } });
  };
}

async function loon(config = account, respond = responder(), persistent = {}, options = {}) {
  const calls = [], notifications = [], logs = [];
  let done = 0;
  class DeviceDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const context = {
    Date: DeviceDate,
    console: { log: (...args) => logs.push(args.join(' ')) },
    // Loon does not guarantee clearTimeout. Keep these timers out of Node's event-loop lifetime.
    setTimeout: (fn, ms) => setTimeout(fn, options.fastTimeout ? 5 : ms).unref(),
    $loon: 'Loon mock',
    $argument: config,
    $persistentStore: { read: (key) => persistent[key] ?? null },
    $notification: { post: (title, _, body) => notifications.push({ title, body }) },
    $done: () => { done++; },
    $httpClient: {},
  };
  for (const method of ['get', 'post']) {
    context.$httpClient[method] = (request, cb) => {
      calls.push(request);
      if (options.hang) return;
      try {
        const response = respond(request);
        cb(null, { status: response.status, headers: response.headers }, response.body);
      } catch (error) { cb(error.message, null, null); }
    };
  }
  // This is the complete shipped script, including the Loon entry and $done lifecycle.
  await vm.runInNewContext(source, context, { filename: 'agentrouter_checkin.js' });
  assert.equal(done, 1);
  assert.equal(notifications.length, 1);
  return { calls, notification: notifications[0], logs: logs.join('\n') };
}

test('Loon HTTP preserves password, uses milliseconds and leaves routing to plugin rules', async () => {
  const result = await loon({ ...account, AGENTROUTER_POLICY: 'My Group', AGENTROUTER_TIMEOUT: 12 });
  assert.equal(result.calls.length, 3);
  assert.deepEqual(JSON.parse(result.calls[0].body), { username: 'test-user', password: ' secret,#=pass ' });
  for (const request of result.calls) {
    assert.equal(request.timeout, 12000);
    assert.equal(request.node, undefined);
    assert.equal(request['auto-cookie'], false);
    assert.equal(request['auto-redirect'], false);
    assert.equal(request.insecure, false);
  }
  assert.match(result.notification.title, /签到成功/);
  assert.match(result.notification.body, /日志已确认/);
  assert.match(result.notification.body, /\$10\.00.*\$2\.00.*\$12\.00/);
  assert.ok(!result.logs.includes('secret,#=pass'));
});

test('Loon ignores a persistent text policy so it cannot override the native picker', async () => {
  const result = await loon(account, responder(), { AGENTROUTER_POLICY: 'Stale Group' });
  for (const request of result.calls) assert.equal(request.node, undefined);
});

test('the shipped Loon form passes all five account/password pairs to both script entries', async () => {
  const plugin = readFileSync(new URL('AgentRouter.plugin', root), 'utf8');
  assert.match(plugin, /^DOMAIN,agentrouter\.org,PROXY$/m);
  assert.doesNotMatch(plugin, /^AGENTROUTER_POLICY\s*=/m);
  const declarations = new Set([...plugin.matchAll(/^(AGENTROUTER_\w+)\s*=/gm)].map((m) => m[1]));
  const scriptLines = plugin.split('\n').filter((line) => /^(cron |generic )/.test(line));
  assert.equal(scriptLines.length, 2);
  for (const line of scriptLines) {
    const argumentList = line.match(/, \{(.+)\}\)/)[1];
    const keys = [...argumentList.matchAll(/\$\{(\w+)\}/g)].map((m) => m[1]);
    assert.equal(new Set(keys).size, keys.length);
    for (const key of keys) assert.ok(declarations.has(key), 'Undeclared plugin parameter: ' + key);
    for (let index = 1; index <= 5; index++) {
      assert.ok(keys.includes('AGENTROUTER_USERNAME_' + index));
      assert.ok(keys.includes('AGENTROUTER_PASSWORD_' + index));
    }
    const supplied = Object.fromEntries(keys.map((key) => [key, '']));
    supplied.AGENTROUTER_USERNAME_1 = '  user#one  ';
    supplied.AGENTROUTER_PASSWORD_1 = ' #,&=+"\\{}中文 ';
    supplied.AGENTROUTER_USERNAME_5 = 'fifth';
    supplied.AGENTROUTER_PASSWORD_5 = 'fifth-pass';
    const result = await loon(supplied);
    const logins = result.calls.filter((request) => request.method === 'POST');
    assert.equal(logins.length, 2);
    assert.deepEqual(JSON.parse(logins[0].body), { username: 'user#one', password: supplied.AGENTROUTER_PASSWORD_1 });
    assert.equal(JSON.parse(logins[1].body).username, 'fifth');
    assert.match(result.notification.body, /账号1/);
    assert.match(result.notification.body, /账号5/);
  }
});

test('separate account fields override legacy JSON, legacy single account and persistent accounts', async () => {
  const result = await loon({
    AGENTROUTER_USERNAME_2: 'new-user', AGENTROUTER_PASSWORD_2: 'new-pass',
    AGENTROUTER_ACCOUNTS: 'invalid-legacy-json', AGENTROUTER_ACCOUNT: 'old#old-pass',
  }, responder(), { AGENTROUTER_ACCOUNTS: '[{"email":"stale","password":"stale"}]' });
  assert.equal(result.calls.length, 3);
  assert.equal(JSON.parse(result.calls[0].body).username, 'new-user');
});

for (const fields of [
  { AGENTROUTER_USERNAME_1: 'first', AGENTROUTER_PASSWORD_1: 'ok', AGENTROUTER_USERNAME_3: 'incomplete' },
  { AGENTROUTER_PASSWORD_3: 'orphan-password' },
  { AGENTROUTER_USERNAME_3: '   ', AGENTROUTER_PASSWORD_3: 'secret' },
]) {
  test('incomplete form slot aborts all accounts before HTTP: ' + Object.keys(fields).join(', '), async () => {
    const result = await loon({ ...fields, AGENTROUTER_ACCOUNT: 'legacy#pass' });
    assert.equal(result.calls.length, 0);
    assert.match(result.notification.body, /账号 3.*同时填写/);
    assert.ok(!result.notification.body.includes('orphan-password'));
  });
}

test('explicit single account overrides persistent multi-account settings', async () => {
  const result = await loon(account, responder(), { AGENTROUTER_ACCOUNTS: '[{"email":"stale","password":"old"}]' });
  assert.equal(JSON.parse(result.calls[0].body).username, 'test-user');
  assert.equal(result.calls.length, 3);
});

test('multi-account passwords and cookies stay separate; no login sends a previous Cookie', async () => {
  const result = await loon({ AGENTROUTER_ACCOUNTS: JSON.stringify([
    { name: 'One', email: 'first', password: 'first-pass' },
    { name: 'Two', account: 'second# second#pass ' },
  ]) });
  assert.equal(result.calls.length, 6);
  const logins = result.calls.filter((request) => request.method === 'POST');
  assert.equal(logins[0].headers.Cookie, undefined);
  assert.equal(logins[1].headers.Cookie, undefined);
  assert.equal(JSON.parse(logins[1].body).password, ' second#pass ');
  assert.match(result.notification.title, /2 个账号/);
});

test('legacy JSON string arguments work', async () => {
  assert.match((await loon(JSON.stringify(account))).notification.title, /签到成功/);
});

test('persistent single-account configuration still works', async () => {
  assert.match((await loon({}, responder(), account)).notification.title, /签到成功/);
});

for (const config of [{}, { AGENTROUTER_ACCOUNT: 'missing-separator' }, { AGENTROUTER_ACCOUNTS: 'invalid-private-json' }, { AGENTROUTER_ACCOUNTS: '[]' }, { AGENTROUTER_ACCOUNTS: [{ account: 'good#pass' }, { email: 'missing-password' }] }, 'bad-private-argument']) {
  test('missing/invalid config makes no HTTP request: ' + JSON.stringify(config).slice(0, 60), async () => {
    const result = await loon(config);
    assert.equal(result.calls.length, 0);
    assert.match(result.notification.title, /失败/);
    assert.ok(!result.logs.includes('private-'));
    assert.ok(!result.notification.body.includes('private-'));
  });
}

test('yesterday within 24 hours is not considered signed in today', async () => {
  const result = await loon(account, responder({ timestamp: yesterday }));
  assert.match(result.notification.title, /待确认 1/);
  assert.doesNotMatch(result.notification.title, /签到成功/);
});

test('checked_in=false with a confirmed log reports already checked in', async () => {
  assert.match((await loon(account, responder({ checkedIn: false }))).notification.body, /🟡.*\n今日已签到/);
});

for (const settings of [{ timestamp: null }, { logSuccess: false }, { content: '系统调整额度' }]) {
  test('unconfirmed log never gives green success: ' + JSON.stringify(settings), async () => {
    assert.match((await loon(account, responder(settings))).notification.title, /待确认 1/);
  });
}

test('boolean false disables log verification without being lost as an empty value', async () => {
  const result = await loon({ ...account, AGENTROUTER_VERIFY_LOG: false });
  assert.equal(result.calls.length, 2);
  assert.match(result.notification.body, /已关闭日志核验/);
});

test('string false checked_in is not treated as true', async () => {
  const result = await loon({ ...account, AGENTROUTER_VERIFY_LOG: false }, responder({ checkedIn: 'false' }));
  assert.match(result.notification.title, /待确认 1/);
});

test('HTTP errors cannot be masked by a success JSON body', async () => {
  const result = await loon(account, responder({ loginStatus: 503 }));
  assert.equal(result.calls.length, 1);
  assert.match(result.notification.title, /失败 1/);
});

test('login errors redact credentials', async () => {
  const result = await loon(account, responder({ loginError: 'test-user password= secret,#=pass ' }));
  assert.ok(!result.logs.includes('secret,#=pass'));
  assert.ok(!result.notification.body.includes('test-user'));
});

test('HTML from WAF is reported as failure', async () => {
  const result = await loon(account, () => ({ status: 200, headers: { 'content-type': 'text/html' }, body: '<html>challenge</html>' }));
  assert.match(result.notification.body, /HTML/);
  assert.match(result.notification.title, /失败 1/);
});

test('timeout completes and notifies once even without clearTimeout', async () => {
  // Keep a test-only timer alive while the simulated Loon request never calls back.
  const keeper = setTimeout(() => {}, 1000);
  try {
    const result = await loon(account, responder(), {}, { hang: true, fastTimeout: true });
    assert.match(result.notification.body, /超时/);
  } finally { clearTimeout(keeper); }
});

test('HTTP base URLs are rejected before sending credentials', async () => {
  assert.equal((await loon({ ...account, AGENTROUTER_BASE_URL: 'http://agentrouter.org' })).calls.length, 0);
});

test('a failing account does not prevent the next account from running', async () => {
  const respond = responder();
  let first = true;
  const result = await loon({ AGENTROUTER_ACCOUNTS: [
    { name: 'One', account: 'first#bad' }, { name: 'Two', account: 'second#good' },
  ] }, (request) => {
    if (first) { first = false; return json({ success: false, message: 'wrong password' }); }
    return respond(request);
  });
  assert.equal(result.calls.length, 4);
  assert.match(result.notification.body, /Two\n签到成功/);
  assert.match(result.notification.title, /失败 1/);
});

test('Egern native ctx.env/http/Headers/notify operate without any legacy globals', async () => {
  const calls = [], notifications = [];
  const respond = responder({ timestamp: Math.floor(Date.now() / 1000) - 10 });
  await runEgern({
    env: { ...account, AGENTROUTER_TIMEOUT: '7', AGENTROUTER_POLICY: 'Egern Group' },
    storage: { get: () => null },
    notify: (notification) => notifications.push(notification),
    http: Object.fromEntries(['get', 'post'].map((method) => [method, async (url, settings) => {
      calls.push({ url, ...settings });
      assert.equal(settings.timeout, 7000);
      assert.equal(settings.policy, 'Egern Group');
      assert.equal(settings.credentials, 'omit');
      assert.equal(settings.redirect, 'error');
      assert.equal(settings.insecureTls, false);
      const response = respond({ url, ...settings });
      // getAll() is the documented Egern Headers API; no enumerable header fields.
      return { status: response.status, headers: { getAll: (name) => {
        const key = Object.keys(response.headers).find((key) => key.toLowerCase() === name.toLowerCase());
        return key ? [].concat(response.headers[key]) : [];
      } }, text: async () => response.body };
    }])),
  });
  assert.equal(calls.length, 3);
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].title, /签到成功/);
  assert.match(notifications[0].body, /日志已确认/);
});

test('Egern rejects redirects as a failed login', async () => {
  const notifications = [];
  await runEgern({ env: account, storage: { get: () => null }, notify: (n) => notifications.push(n), http: {
    post: async (_, settings) => { assert.equal(settings.redirect, 'error'); throw new Error('redirect rejected'); },
  } });
  assert.match(notifications[0].title, /失败 1/);
});

test('Egern native script needs no global HTTP, timer or done APIs', async () => {
  const notifications = [];
  const entry = nativeSource.replace('export default async function (ctx)', 'async function egernEntry(ctx)');
  const respond = responder({ timestamp: Math.floor(Date.now() / 1000) - 10 });
  const context = {
    console: { log: () => {} },
    $done: () => { throw new Error('Native scripts must not call legacy $done'); },
    ctx: {
      env: account,
      storage: { get: () => null },
      notify: (n) => notifications.push(n),
      http: Object.fromEntries(['get', 'post'].map((method) => [method, async (url, settings) => {
        const response = respond({ url, ...settings });
        return { status: response.status, headers: response.headers, text: async () => response.body };
      }])),
    },
  };
  await vm.runInNewContext(entry + '\negernEntry(ctx);', context);
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].title, /签到成功/);
});

test('Egern ctx.env supports the same separate multi-account form', async () => {
  const calls = [], notifications = [];
  const respond = responder({ timestamp: Math.floor(Date.now() / 1000) - 10 });
  await runEgern({
    env: {
      AGENTROUTER_USERNAME_1: 'first', AGENTROUTER_PASSWORD_1: ' #"\\first ',
      AGENTROUTER_USERNAME_4: 'fourth', AGENTROUTER_PASSWORD_4: 'fourth-pass',
    },
    storage: { get: () => null },
    notify: (n) => notifications.push(n),
    http: Object.fromEntries(['get', 'post'].map((method) => [method, async (url, options) => {
      calls.push({ method, url, ...options });
      const response = respond({ url, ...options });
      return { status: response.status, headers: response.headers, text: async () => response.body };
    }])),
  });
  assert.equal(calls.length, 6);
  assert.equal(JSON.parse(calls[0].body).password, ' #"\\first ');
  assert.match(notifications[0].title, /2 个账号/);
});
