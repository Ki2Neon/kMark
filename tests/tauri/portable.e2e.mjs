import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.KMARK_E2E_RUN_ROOT;
const markdown = join(root, 'portable-workspace', 'document.md');
const output = join(root, 'portable-app-config', 'portable.html');
const editorSelector = '[aria-label="Markdown エディター"]';
const reviewSelector = '.portable-export';

async function snapshot() {
  return browser.executeAsync((done) => {
    window.__TAURI__.core.invoke('get_e2e_debug_snapshot').then(done, (error) => done({ error: String(error) }));
  });
}

async function clickButton(selector, label) {
  assert.equal(await browser.execute((container, text) => {
    const button = [...document.querySelectorAll(container + ' button')].find(
      (candidate) => (candidate.querySelector(':scope > span') ?? candidate).textContent.trim() === text && !candidate.disabled,
    );
    button?.click();
    return Boolean(button);
  }, selector, label), true, 'Missing button: ' + label);
}

async function prepare() {
  const menu = '[role="dialog"][aria-label="メニュー"]';
  await browser.execute(() => {
    if (!document.querySelector('[role="dialog"][aria-label="メニュー"]')) {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'b', ctrlKey: true, shiftKey: true, cancelable: true,
      }));
    }
  });
  await $(menu).waitForDisplayed();
  await clickButton(menu, 'ポータブルHTMLを書き出す');
  await browser.waitUntil(async () => browser.execute((selector) =>
    document.querySelector(selector + ' table') !== null, reviewSelector),
  { timeout: 60_000, timeoutMsg: 'No prepared portable HTML inventory' });
  const review = await browser.execute((selector) => document.querySelector(selector).innerText, reviewSelector);
  for (const asset of ['sample.png', '別紙.txt', 'triangle.obj', 'missing.png']) {
    assert.ok(review.includes(asset), 'Inventory is missing ' + asset + '\n' + review);
  }
  assert.match(review, /同梱できない項目が1件/u);
}

describe('portable HTML through the desktop editor', () => {
  it('reviews an unsaved edit, cancels, then confirms a partial snapshot', async () => {
    await $(editorSelector).waitForDisplayed();
    await browser.waitUntil(async () => (await snapshot()).activeDocument === markdown,
      { timeoutMsg: 'Desktop fixture did not open' });
    const initial = await snapshot();
    assert.equal(initial.windowVisible, false);
    const original = readFileSync(markdown, 'utf8');
    const inserted = await browser.execute((selector) => {
      const editor = document.querySelector(selector);
      editor.focus();
      const range = document.createRange();
      range.selectNodeContents(editor.querySelector('.cm-line'));
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      return document.execCommand('insertText', false, ' DraftMarker');
    }, editorSelector);
    assert.equal(inserted, true);
    await prepare();
    const edited = await snapshot();
    assert.equal(edited.sessionId, initial.sessionId);
    assert.equal(edited.lastOperationRevision, edited.documentRevision);
    assert.ok(edited.documentRevision > initial.documentRevision && edited.dirty);
    await clickButton(reviewSelector, '中止');
    await $(reviewSelector).waitForExist({ reverse: true });
    assert.equal(existsSync(output), false);

    await prepare();
    writeFileSync(join(root, '別紙.txt'), 'changed after review');
    await clickButton(reviewSelector, '代替表示付きで保存');
    await browser.waitUntil(() => existsSync(output), { timeoutMsg: 'No portable HTML was saved' });
    await $(reviewSelector).waitForExist({ reverse: true });
    const html = readFileSync(output, 'utf8');
    assert.ok(html.includes('DraftMarker'));
    assert.ok(html.includes(Buffer.from('export attachment content').toString('base64')));
    assert.ok(html.includes('missing.png'));
    assert.ok(html.includes('<svg'));
    assert.ok(!html.includes(root) && !html.includes('portable-workspace'));
    assert.equal(readFileSync(markdown, 'utf8'), original);
    assert.equal((await snapshot()).dirty, true);
  });
});
