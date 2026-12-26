// Exercise the real result component with a synthetic DOM, clipboard, and transport.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';

let directory;
let component;

before(async () => {
  const project = fileURLToPath(new URL('../../', import.meta.url));
  directory = await mkdtemp(join(tmpdir(), 'assistant-copy-conflict-'));
  const bundle = join(directory, 'fixture.cjs');
  const require = createRequire(import.meta.url);
  await build({
    stdin: {
      contents: `
        export { createElement, act } from 'react';
        export { createRoot } from 'react-dom/client';
        export { Simulate } from 'react-dom/test-utils';
        export { default as AssistantResult } from './src/components/assistant/AssistantResult.jsx';
        export { setTransport } from '@/api/httpClient';
      `,
      resolveDir: project,
    },
    outfile: bundle,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    logLevel: 'silent',
    plugins: [{
      name: 'synthetic-assistant-transport',
      setup(plugin) {
        // Use React's Node scheduler and the same React instance as ReactDOM.
        plugin.onResolve({ filter: /^react(?:-dom)?(?:\/|$)/ }, args => ({
          path: require.resolve(args.path),
          external: true,
        }));
        plugin.onResolve({ filter: /^@\/api\/httpClient$/ }, args => ({
          path: args.path,
          namespace: 'fixture',
        }));
        plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `
            let transport;
            export const setTransport = handler => { transport = handler; };
            export const httpRequest = (...args) => transport(...args);
            export const getAccessToken = () => 'synthetic-session';
          `,
        }));
      },
    }],
  });
  component = require(bundle);
});

after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});

const revision = 7;
const original = '旧品牌';
const edited = '新品牌';
const content = '合成表格正文';
const reopen = /取消后重新打开编辑/;
const manualCell = /复制失败.*手动选择修改值/;
const manualBody = /复制失败.*手动选择正文/;

async function render(t, { conflict = true } = {}) {
  const { act, createRoot, createElement, AssistantResult, Simulate, setTransport } = component;
  const console = new VirtualConsole();
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { virtualConsole: console });
  const errors = [];
  console.on('jsdomError', error => errors.push(error.message));
  const previous = new Map();
  for (const [name, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    crypto: { randomUUID },
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  const { document } = dom.window;
  const artifact = { kind: 'table', columns: ['品牌'], rows: [[original]] };
  const workflow = { taskId: 'table-task', artifactId: 'table', revision, status: 'completed', artifact };
  const requests = [];
  const updates = [];
  const reply = { id: 'saved', content: '已保存' };
  setTransport(async (path, options) => {
    requests.push({ path, options });
    if (path === '/api/assistant-workflows/table-task?artifact_id=table' && !options) {
      return structuredClone(workflow);
    }
    assert.equal(path, '/api/assistant-workflows/table-task/artifact');
    assert.equal(options?.method, 'PATCH');
    if (conflict) throw Object.assign(new Error('Synthetic conflict'), { status: 409 });
    return { reply };
  });
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    try {
      await act(async () => root.unmount());
      assert.deepEqual(errors, [], 'DOM event handlers must not throw');
    } finally {
      dom.window.close();
      setTransport(undefined);
      for (const [name, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    }
  });
  await act(async () => {
    root.render(createElement(AssistantResult, {
      workflow, content, onUpdate: value => updates.push(value), onContinue() {}, onConfirm() {},
    }));
  });
  const button = name => {
    const element = [...document.querySelectorAll('button')].find(item => item.textContent === name);
    assert.ok(element, `Expected button: ${name}`);
    return element;
  };
  const click = name => act(async () => button(name).click());
  const input = () => document.querySelector('input[aria-label="1行 品牌"]');
  const change = value => act(async () => Simulate.change(input(), { target: { value } }));
  return {
    act, button, click, input, change, requests, updates, reply,
    text: () => document.body.textContent,
    clipboard(writeText) {
      Object.defineProperty(dom.window.navigator, 'clipboard', {
        configurable: true, value: writeText ? { writeText } : undefined,
      });
    },
    async edit() {
      await click('编辑表格');
      assert.equal(input().value, original);
      await change(edited);
    },
  };
}

function assertConflict(ui) {
  assert.match(ui.text(), reopen);
  assert.match(ui.text(), /原值：旧品牌/);
  assert.match(ui.text(), /修改为：新品牌/);
  assert.equal(ui.input().value, edited);
  assert.equal(ui.input().readOnly, true);
  assert.equal(ui.button('保存修改').disabled, true);
  assert.equal(ui.requests.filter(({ options }) => options?.method === 'PATCH').length, 1);
  assert.deepEqual(ui.updates, []);
}

for (const available of [false, true]) {
  test(`conflict and manual recovery remain visible after a ${available ? 'rejected' : 'missing'} clipboard`, async t => {
    const ui = await render(t);
    const copied = [];
    ui.clipboard(available ? async value => {
      copied.push(value);
      throw new Error('Clipboard permission denied');
    } : undefined);
    await ui.edit();
    await ui.click('保存修改');
    assertConflict(ui);
    await ui.click('复制修改值');
    assert.match(ui.text(), manualCell);
    assertConflict(ui);
    assert.deepEqual(copied, available ? [edited] : []);
  });
}

test('full copy without a clipboard offers manual recovery alongside the conflict', async t => {
  const ui = await render(t);
  ui.clipboard(undefined);
  await ui.edit();
  await ui.click('保存修改');
  await ui.click('复制全文');
  assert.match(ui.text(), manualBody);
  assertConflict(ui);
});

test('successful copies deliver the selected value and full text without changing the conflict', async t => {
  const ui = await render(t);
  const copied = [];
  ui.clipboard(async value => { copied.push(value); });
  await ui.edit();
  await ui.click('保存修改');
  await ui.click('复制修改值');
  await ui.click('复制全文');
  assert.deepEqual(copied, [edited, content]);
  assert.doesNotMatch(ui.text(), manualCell);
  assert.doesNotMatch(ui.text(), manualBody);
  assertConflict(ui);
});

test('a successful retry clears only the copy failure and keeps the conflict', async t => {
  const ui = await render(t);
  const copied = [];
  ui.clipboard(async value => {
    copied.push(value);
    if (copied.length === 1) throw new Error('Clipboard permission denied');
  });
  await ui.edit();
  await ui.click('保存修改');
  await ui.click('复制修改值');
  assert.match(ui.text(), manualCell);
  await ui.click('复制修改值');
  assert.deepEqual(copied, [edited, edited]);
  assert.doesNotMatch(ui.text(), manualCell);
  assertConflict(ui);
});

for (const oldSucceeds of [false, true]) {
  test(`late copy ${oldSucceeds ? 'success' : 'failure'} does not change the reopened editor`, async t => {
    const ui = await render(t);
    let settle;
    ui.clipboard(value => {
      assert.equal(value, edited);
      return new Promise((resolve, reject) => {
        settle = oldSucceeds ? resolve : () => reject(new Error('Clipboard permission denied'));
      });
    });
    await ui.edit();
    await ui.click('保存修改');
    await ui.click('复制修改值');
    assert.equal(typeof settle, 'function');
    await ui.click('取消');
    await ui.click('放弃修改');
    await ui.edit();
    await ui.change('重新编辑');
    if (oldSucceeds) {
      ui.clipboard(undefined);
      await ui.click('复制全文');
      assert.match(ui.text(), manualBody);
    }
    await ui.act(async () => settle());
    assert.equal(ui.input().value, '重新编辑');
    assert.equal(ui.input().readOnly, false);
    assert.equal(ui.button('保存修改').disabled, false);
    assert.doesNotMatch(ui.text(), manualCell);
    assert.doesNotMatch(ui.text(), reopen);
    if (oldSucceeds) assert.match(ui.text(), manualBody);
    assert.equal(ui.requests.filter(({ options }) => options?.method === 'PATCH').length, 1);
  });
}

for (const oldSucceeds of [false, true]) {
  test(`older copy ${oldSucceeds ? 'success' : 'failure'} cannot override the latest copy in the same draft`, async t => {
    const ui = await render(t);
    const attempts = [];
    ui.clipboard(value => new Promise((resolve, reject) => {
      attempts.push({ value, resolve, reject });
    }));
    await ui.edit();
    await ui.click('保存修改');
    await ui.click('复制修改值');
    await ui.click('复制修改值');
    assert.deepEqual(attempts.map(attempt => attempt.value), [edited, edited]);
    const [older, latest] = attempts;
    const denied = () => new Error('Clipboard permission denied');
    await ui.act(async () => {
      if (oldSucceeds) latest.reject(denied());
      else latest.resolve();
    });
    if (oldSucceeds) assert.match(ui.text(), manualCell);
    else assert.doesNotMatch(ui.text(), manualCell);
    await ui.act(async () => {
      if (oldSucceeds) older.resolve();
      else older.reject(denied());
    });
    if (oldSucceeds) assert.match(ui.text(), manualCell);
    else assert.doesNotMatch(ui.text(), manualCell);
    assertConflict(ui);
  });
}

test('ordinary editing saves the current revision and reports the updated reply', async t => {
  const ui = await render(t, { conflict: false });
  await ui.edit();
  await ui.click('保存修改');
  assert.equal(ui.requests.length, 2);
  const { body } = ui.requests[1].options;
  assert.equal(body.expected_revision, revision);
  assert.equal(body.artifact_id, 'table');
  assert.deepEqual(body.edits, [{ row: 0, column: 0, value: edited }]);
  assert.deepEqual(ui.updates, [ui.reply]);
  assert.equal(ui.input(), null);
  assert.doesNotMatch(ui.text(), reopen);
});
