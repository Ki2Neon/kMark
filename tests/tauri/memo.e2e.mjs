import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

const runRoot = process.env.KMARK_E2E_RUN_ROOT;
const memoDirectory = join(runRoot, 'memos');
const menuSelector = '[role="dialog"][aria-label="メニュー"]';
const editorSelector = '[aria-label="Markdown エディター"]';
const phase = process.env.KMARK_E2E_MEMO_PHASE;
const body = 'UniqueBodyNeedle';

async function readAppState(command) {
  return browser.executeAsync((name, done) => {
    window.__TAURI__.core.invoke(name).then(done, (error) => done({ diagnosticError: String(error) }));
  }, command);
}

async function waitForAppState(command, message, condition) {
  let state = null;
  try {
    await browser.waitUntil(async () => {
      state = await readAppState(command);
      return condition(state);
    }, { timeout: 20_000, interval: 100, timeoutMsg: message });
  } catch (error) {
    throw new Error(message + ': ' + JSON.stringify(state), { cause: error });
  }
  return state;
}

function memoNames() {
  return readdirSync(memoDirectory).filter((name) => name.endsWith('.md'));
}

async function openMenu() {
  await browser.execute(() => window.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'b', ctrlKey: true, shiftKey: true, cancelable: true,
  })));
  const menu = await $(menuSelector);
  await menu.waitForDisplayed();
  return menu;
}

async function closeMenu() {
  await browser.execute(() => window.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'Escape', cancelable: true,
  })));
  await $(menuSelector).waitForDisplayed({ reverse: true });
}

async function replaceEditorContent(content) {
  assert.equal(await browser.execute((selector, value) => {
    const editor = document.querySelector(selector);
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return document.execCommand('insertText', false, value);
  }, editorSelector, content), true);
}

async function clickMenuButton(text, filePath = null) {
  assert.equal(await browser.execute((selector, label, path) => {
    const buttons = Array.from(document.querySelector(selector).querySelectorAll('button'));
    const button = buttons.find((candidate) => path === null
      ? (candidate.querySelector(':scope > span') ?? candidate).textContent.trim() === label
      : candidate.title === path);
    if (button === undefined) return false;
    button.click();
    return true;
  }, menuSelector, text, filePath), true);
}

async function searchMemos(query) {
  assert.equal(await browser.execute((value) => {
    const field = document.querySelector('input[aria-label="メモのファイル名と本文を検索"]');
    if (!(field instanceof HTMLInputElement)) return false;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
    return field.dispatchEvent(new Event('input', { bubbles: true }));
  }, query), true);
}

async function waitForMemoResult(filePath) {
  await browser.waitUntil(async () => browser.execute((path, name) => {
    const entries = Array.from(document.querySelectorAll('ul[aria-label="保存したメモ一覧"] button'));
    return entries.some((button) => button.title === path && button.textContent.trim() === name);
  }, filePath, basename(filePath)), { timeoutMsg: 'The saved memo was not in the results: ' + filePath });
}

async function waitForSavedMemo(path, content) {
  const state = await waitForAppState('get_e2e_debug_snapshot', 'Expected memo was not saved: ' + path, (current) =>
    current.activeDocument === path
    && current.dirty === false
    && existsSync(path)
    && readFileSync(path, 'utf8').replace(/\r\n/gu, '\n') === content,
  );
  assert.deepEqual(memoNames(), [basename(path)]);
  return state;
}

describe('real Tauri memo workflow', () => {
  if (phase === 'configure') {
    it('starts in untitled with legacy preferences and persists the memo startup setting', async () => {
      await $(editorSelector).waitForDisplayed();
      const startup = await waitForAppState('get_e2e_debug_snapshot', 'Untitled session did not start', (state) =>
        typeof state.sessionId === 'string' && state.activeDocument === null,
      );
      assert.equal(startup.windowVisible, false);
      assert.deepEqual(memoNames(), []);

      const menu = await openMenu();
      const startupDocument = await menu.$('select[aria-label="起動時の文書"]');
      assert.equal(await startupDocument.getValue(), 'untitled');
      assert.equal(await menu.$('input[aria-label="メモ保存先"]').getValue(), memoDirectory);
      // The embedded driver does not send a change event when it clicks an option.
      assert.equal(await browser.execute(() => {
        const select = document.querySelector('select[aria-label="起動時の文書"]');
        if (!(select instanceof HTMLSelectElement)) return false;
        select.value = 'memo';
        return select.dispatchEvent(new Event('change', { bubbles: true }));
      }), true);

      await waitForAppState('get_editor_preferences', 'Startup mode was not saved', (preferences) =>
        preferences.startupDocumentMode === 'memo' && preferences.memoDirectory === memoDirectory,
      );
      assert.deepEqual(memoNames(), []);
    });
  } else if (phase === 'verify') {
    it('restarts in a new memo, saves heading changes, finds it by name or body and reopens it', async () => {
      await $(editorSelector).waitForDisplayed();
      const startup = await waitForAppState('get_e2e_debug_snapshot', 'Startup memo was not created', (state) =>
        typeof state.activeDocument === 'string' && dirname(state.activeDocument) === memoDirectory,
      );
      assert.equal(startup.windowVisible, false);
      assert.equal(startup.appConfigDir, join(runRoot, 'memo-app-config'));
      assert.match(basename(startup.activeDocument), /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.md$/u);
      assert.equal(readFileSync(startup.activeDocument, 'utf8'), '');
      assert.deepEqual(memoNames(), [basename(startup.activeDocument)]);

      const stem = basename(startup.activeDocument, '.md');
      const firstPath = join(memoDirectory, stem + '_最初の見出し.md');
      await replaceEditorContent('# 最初の見出し\n\n' + body);
      await waitForSavedMemo(firstPath, '# 最初の見出し\n\n' + body);

      const updatedPath = join(memoDirectory, stem + '_改名後.md');
      const updatedContent = '改名後\n======\n\n' + body;
      await replaceEditorContent(updatedContent);
      await waitForSavedMemo(updatedPath, updatedContent);
      await browser.waitUntil(async () => (await browser.getTitle()).includes('改名後'), {
        timeoutMsg: 'The renamed memo did not update the window title',
      });

      await openMenu();
      await clickMenuButton('新規作成');
      await $(menuSelector).waitForDisplayed({ reverse: true });
      await waitForAppState('get_e2e_debug_snapshot', 'Explicit New did not return to untitled', (state) =>
        typeof state.sessionId === 'string' && state.activeDocument === null,
      );
      assert.deepEqual(memoNames(), [basename(updatedPath)]);

      let menu = await openMenu();
      await clickMenuButton('保存したメモ');
      await searchMemos('no-such-memo');
      await menu.$('p=一致するメモなし').waitForDisplayed();
      await searchMemos(stem);
      await waitForMemoResult(updatedPath);
      await searchMemos('no-such-memo');
      await menu.$('p=一致するメモなし').waitForDisplayed();
      await searchMemos(body.toLowerCase());
      await waitForMemoResult(updatedPath);
      await clickMenuButton(null, updatedPath);
      await $(menuSelector).waitForDisplayed({ reverse: true });
      await waitForSavedMemo(updatedPath, updatedContent);

      menu = await openMenu();
      await clickMenuButton('既定に戻す');
      await waitForAppState('get_editor_preferences', 'Memo directory reset was not saved', (preferences) =>
        preferences.memoDirectory === null,
      );
      const defaultDirectory = join(dirname(process.env.KMARK_E2E_APP_BINARY), 'memo');
      await browser.waitUntil(async () => (await menu.$('input[aria-label="メモ保存先"]').getValue()) === defaultDirectory, {
        timeoutMsg: 'The effective default memo directory was not displayed',
      });
      await closeMenu();

      await replaceEditorContent(body);
      await waitForSavedMemo(startup.activeDocument, body);
    });
  } else {
    throw new Error('The memo specification must run with the Tauri E2E memo workflow');
  }
});
