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

test('Loon plugin object reaches HTTP, preserves password, uses milliseconds and verifies quota/log', async () => {
  const result = await loon({ ...account, AGENTROUTER_POLICY: 'My Group', AGENTROUTER_TIMEOUT: 12 });
  assert.equal(result.calls.length, 3);
  assert.deepEqual(JSON.parse(result.calls[0].body), { username: 'test-user', password: ' secret,#=pass ' });
  for (const request of result.calls) {
    assert.equal(request.timeout, 12000);
    assert.equal(request.node, 'My Group');
    assert.equal(request['auto-cookie'], false);
    assert.equal(request['auto-redirect'], false);
    assert.equal(request.insecure, false);
  }
  assert.match(result.notification.title, /签到成功/);
  assert.match(result.notification.body, /日志已确认/);
  assert.match(result.notification.body, /\$10\.00.*\$2\.00.*\$12\.00/);
  assert.ok(!result.logs.includes('secret,#=pass'));
});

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
