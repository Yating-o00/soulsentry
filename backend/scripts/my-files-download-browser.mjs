import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Duplex } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright';

const width = Number(process.argv[2]);
const baseline = process.argv.includes('--baseline');
const dir = await mkdtemp(resolve(tmpdir(), 'original-download-'));
const backend = fileURLToPath(new URL('../', import.meta.url));
const file = resolve(dir, 'synthetic.db');
const setup = new DatabaseSync(file);
setup.exec(execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff',
  '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { cwd: backend, encoding: 'utf8' }));
setup.close();
Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: 'file:' + file, JWT_SECRET: 'synthetic-download-only' });
const { app } = await import('../src/app.js');
const { prisma: db } = await import('../src/lib/prisma.js');
const { signAccessToken } = await import('../src/lib/jwt.js');
const accounts = await Promise.all(['owner', 'peer'].map(id => db.user.create({ data: { id } })));
const tokens = accounts.map(signAccessToken);
const bytes = [Buffer.from([0,255,1,195,40,7]), Buffer.from([0,255,2,195,40,8]), Buffer.from([0,255,3,195,40,9])];
const name = '票据.pdf';
const peerName = '合成?票据.pdf';
for (const [i, [userId, id, category]] of [['owner','upload:one','新分类'], ['owner','upload:two','样本'], ['peer','upload:one','样本']].entries()) {
  await db.privateFile.create({ data: { userId, id, category, kind: 'upload', name: i === 0 ? '已重命名' : name,
    originalName: i === 2 ? peerName : name, size: bytes[i].length, bytes: bytes[i] } });
}
await db.privateFile.create({ data: { userId: 'owner', id: 'text:one', kind: 'text', category: '样本',
  name: '文档样本', content: '<svg onload="window.leaked=1">\n示例' } });
async function read(url, authorization) {
  const chunks = [];
  const socket = new Duplex({ read() {}, write(data, _encoding, callback) { chunks.push(Buffer.from(data)); callback(); } });
  const req = Object.assign(new IncomingMessage(socket), { url, method: 'GET', httpVersion: '1.1', httpVersionMajor: 1,
    httpVersionMinor: 1, headers: { host: 'localhost', authorization } });
  const response = new ServerResponse(req);
  response.assignSocket(socket);
  const done = once(response, 'finish');
  app(req, response);
  req.complete = true;
  req.push(null);
  await done;
  const wire = Buffer.concat(chunks);
  assert.equal(response.getHeader('cache-control'), 'private, no-store');
  return { status: response.statusCode, headers: Object.fromEntries(Object.entries(response.getHeaders()).map(([key, value]) => [key, String(value)])), body: wire.subarray(wire.indexOf('\r\n\r\n') + 4) };
}
const origin = 'https://files.invalid';
const root = resolve(process.argv[3] || '../dist');
const browser = await chromium.launch({ channel: 'chrome',
  headless: true, args: ['--disable-background-networking','--disable-sync','--host-resolver-rules=MAP * ~NOTFOUND','--disable-component-update'] });
try {
  assert.equal((await read('/api/my-files/upload%3Atwo/download', 'Bearer ' + tokens[1])).status, 404);
  for (const index of [0, 1]) {
    const context = await browser.newContext({ viewport: { width, height: 812 }, isMobile: width < 500,
      hasTouch: width < 500, acceptDownloads: true, serviceWorkers: 'block' });
    try {
      let gate;
      let mode;
      let opened = 0;
      let details = 0;
      const downloads = [];
      const errors = [];
      const api = [];
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
      page.on('download', result => downloads.push(result));
      await context.addInitScript(t => {
        localStorage.setItem('soulsentry_access_token', t);
        localStorage.setItem('ss_tour_completed_v1', '1');
      }, tokens[index]);
      await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname;
        if (!path.startsWith('/api/')) {
          const asset = resolve(root, '.' + (request.isNavigationRequest() ? '/index.html' : path));
          return asset.startsWith(root + '/') && extname(asset) ? route.fulfill({ path: asset }).catch(() => route.abort()) : route.abort();
        }
        if (!path.startsWith('/api/my-files')) {
          assert.doesNotMatch(path, /assistant|companion/);
          return route.fulfill({ json: path === '/api/users/me' ? { id: accounts[index].id, full_name: '合成帐号', is_onboarded: true } : [] });
        }
        api.push([request.method(), path]);
        assert.equal(request.method(), 'GET');
        assert.equal(request.headers().authorization, 'Bearer ' + tokens[index]);
        const result = await read(path, request.headers().authorization);
        if (path.endsWith('/download')) {
          opened++;
          if (mode === 'old') return route.fulfill({ status: 200, contentType: 'text/html', body: '<html>old</html>' });
          if (mode === 'short') return route.fulfill({ ...result, body: result.body.subarray(0, 1),
            headers: { ...result.headers, 'content-length': '1' } });
          if (mode === 'fail') return route.fulfill({ status: 503, json: { error: 'SYNTHETIC' } });
          if (gate) await gate.promise;
        } else if (path !== '/api/my-files') details++;
        await route.fulfill(result).catch(() => {});
      });
      await page.goto(origin + '/MyFiles');
      const button = label => page.getByRole('button', { name: label, exact: true });
      const click = label => button(label).press('Enter');
      const target = '下载原件' + (index ? name : '已重命名');
      const waitOpen = async n => {
        for (let i = 0; i < 100 && opened !== n; i++) await new Promise(resolve => setTimeout(resolve, 15));
        assert.equal(opened, n);
      };
      const start = () => {
        let release;
        const promise = new Promise(resolve => { release = resolve; });
        gate = { promise, release };
      };
      const unblock = () => { const { release } = gate; gate = null; release(); };
      if (baseline) {
        await page.locator('.mf-info strong').first().waitFor();
        assert.equal(await button(target).count(), 0);
        assert.equal(opened, 0);
        if (!index) {
          await click('文档样本');
          await page.locator('dialog pre').waitFor();
          assert.equal(await page.locator('dialog pre').textContent(), '<svg onload="window.leaked=1">\n示例');
          assert.equal(await page.evaluate(() => window.leaked), undefined);
        }
        console.log(width, accounts[index].id, 'PASS baseline has no download control');
        continue;
      }
      await button(target).waitFor();
      assert.equal(opened, 0);
      assert.equal(details, 0);
      if (!index) await db.privateFile.update({ where: { userId_id: { userId: 'owner', id: 'upload:one' } },
        data: { category: '变更分类', version: { increment: 1 } } });
      let expected = index ? 2 : 0;
      for (const label of index ? [target] : [target, '下载原件' + name]) {
        const [saved] = await Promise.all([page.waitForEvent('download'), click(label)]);
        assert.equal(saved.suggestedFilename(), index ? '合成_票据.pdf' : name);
        assert.deepEqual(await readFile(await saved.path()), bytes[expected++]);
      }
      const initial = opened;
      assert.equal(downloads.length, initial);
      const cancel = '取消下载' + (index ? name : '已重命名');
      start();
      await button(target).evaluate(el => { el.click(); el.click(); });
      await waitOpen(initial + 1);
      await click(cancel);
      unblock();
      await button(target).waitFor();
      assert.equal(downloads.length, initial);

      for (const condition of ['old','short','fail']) {
        mode = condition;
        await click(target);
        await page.getByRole('alert').filter({ hasText: '无法取回原件' }).waitFor();
        assert.equal(downloads.length, initial);
      }
      mode = '';
      await page.evaluate(() => { window.originalCreate = URL.createObjectURL; URL.createObjectURL = undefined; });
      const beforeUnsupported = opened;
      await click(target);
      await page.getByRole('alert').filter({ hasText: '当前浏览器无法保存' }).waitFor();
      assert.equal(opened, beforeUnsupported);
      await page.evaluate(() => { URL.createObjectURL = window.originalCreate; });

      if (!index) {
        start();
        await click('下载原件' + name);
        await waitOpen(beforeUnsupported + 1);
        await db.privateFile.delete({ where: { userId_id: { userId: 'owner', id: 'upload:two' } } });
        unblock();
        await page.getByRole('alert').filter({ hasText: '无法取回原件' }).waitFor();
        assert.equal(downloads.length, initial);
      }
      if (!index) {
        await click('文档样本');
        await page.locator('dialog pre').waitFor();
        assert.equal(await page.locator('dialog pre').textContent(), '<svg onload="window.leaked=1">\n示例');
        assert.equal(await page.evaluate(() => window.leaked), undefined);
        await click('关闭');
        await page.locator('dialog').waitFor({ state: 'detached' });
      }
      const beforeSwitch = opened;
      start();
      await click(target);
      await waitOpen(beforeSwitch + 1);
      await page.evaluate(token => {
        localStorage.setItem('soulsentry_access_token', token);
        window.dispatchEvent(new Event('soulsentry-session-change'));
      }, tokens[1-index]);
      await page.getByRole('alert').filter({ hasText: '登录状态已变化' }).waitFor();
      unblock();
      assert.equal(downloads.length, initial);
      assert.deepEqual(errors, []);
      assert.ok(api.every(([method]) => method === 'GET'));
      console.log(width, accounts[index].id, 'PASS downloads', initial, 'directory/details', details, 'network reads', api.length);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await db.$disconnect();
  await rm(dir, { recursive: true, force: true });
}
