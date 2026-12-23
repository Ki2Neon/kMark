import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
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

function memoNames(directory = memoDirectory) {
  return readdirSync(directory).filter((name) => name.endsWith('.md'));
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

async function clickMenuButton(text) {
  assert.equal(await browser.execute((selector, label) => {
    const buttons = Array.from(document.querySelector(selector).querySelectorAll('button'));
    const button = buttons.find(candidate => (candidate.querySelector(':scope > span') ?? candidate).textContent.trim() === label);
    if (!button) return false;
    button.click();
    return true;
  }, menuSelector, text), true);
}

const library = '.template-dialog[open]';

async function libraryClick(selector) {
  await $(library + ' ' + selector).waitForDisplayed();
  await browser.execute(target => document.querySelector(target).click(), library + ' ' + selector);
}

async function openByShortcut(key, tab) {
  await browser.execute(letter => {
    for (const key of ['F2', letter]) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    }
  }, key);
  await $(`[data-library-tab="${tab}"][aria-pressed="true"]`).waitForDisplayed();
}

async function selectMemo(filePath, expected) {
  await waitForMemoResult(filePath);
  await browser.execute(path => {
    const entry = Array.from(document.querySelectorAll('.library-files li button')).find(item => item.title === path);
    entry.focus();
    entry.click();
  }, filePath);
  await browser.waitUntil(() => browser.execute(text =>
    document.querySelector('.library-files .template-sheet')?.textContent.includes(text), expected),
  { timeoutMsg: 'The selected memo did not render' });
  assert.equal(await $('.library-file-actions button:first-child').getText(), '保存先フォルダーを開く');
}

async function changeFileLimit(next) {
  await browser.waitUntil(() => browser.execute(() =>
    document.querySelector('input[aria-label="ファイル履歴の保存件数"]')?.disabled === false),
  { timeoutMsg: 'File history settings did not load' });
  await browser.execute(value => {
    const field = document.querySelector('input[aria-label="ファイル履歴の保存件数"]');
    field.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, String(value));
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, next);
  // A hidden WebView2 does not have OS focus. Deliver the same bubbling
  // focusout that React receives on Tab, after the input event has completed.
  await browser.execute(() => {
    const field = document.querySelector('input[aria-label="ファイル履歴の保存件数"]');
    field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  });
  await waitForAppState('get_recent_file_limit', 'History limit was not persisted', limit => limit.value === next);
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
  assert.deepEqual(memoNames(dirname(path)), [basename(path)]);
  return state;
}

// Two launches race to record their files while the original process is open.
// Share kMark state but give each WebView its own profile and driver port.
async function openInOtherInstances(appConfigDir) {
  const paths = [join(runRoot, 'other-a.md'), join(runRoot, 'other-b.md')];
  const peers = [];
  try {
    for (const path of paths) {
      writeFileSync(path, '# Other instance ' + basename(path));
      const peer = spawn(process.env.KMARK_E2E_APP_BINARY, [path], {
        windowsHide: true, stdio: 'ignore',
        env: {
          ...process.env, KMARK_E2E_DATA_DIR: appConfigDir, KMARK_E2E_KEEP_WINDOW_HIDDEN: '1',
          WEBVIEW2_USER_DATA_FOLDER: path + '-webview2', TAURI_WEBDRIVER_PORT: '0',
        },
      });
      peers.push({ peer, exited: once(peer, 'exit') });
    }
    const history = await waitForAppState('get_recent_files', 'Missing concurrent launch documents',
      files => Array.isArray(files) && paths.every(path => files.some(file => file.filePath === path)));
    // Either process can finish first. A later open or rename must preserve that order.
    const recorded = history.slice(0, 2).map(file => file.filePath);
    assert.deepEqual([...recorded].sort(), paths);
    return recorded;
  } finally {
    for (const { peer } of peers) peer.kill();
    await Promise.all(peers.map(({ exited }) => exited));
  }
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
      await clickMenuButton('設定');
      const limit = await menu.$('input[aria-label="ファイル履歴の保存件数"]');
      await browser.waitUntil(async () => await limit.getValue() === '100', { timeoutMsg: 'Expected default history limit 100' });
      await changeFileLimit(12);
      assert.equal(await menu.$('select[aria-label="サジェストの確定キー"]').getValue(), 'enter');
      assert.equal(await browser.execute(() => {
        const toggle = document.querySelector('input[aria-label="Markdownの装飾を表示"]');
        if (!toggle?.checked) return false;
        toggle.click();
        return true;
      }), true);
      await waitForAppState('get_editor_preferences', 'Toolbar setting was not saved', preferences =>
        preferences.showMarkdownToolbar === false);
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
        typeof state.activeDocument === 'string' && dirname(dirname(state.activeDocument)) === memoDirectory,
      );
      assert.equal(startup.windowVisible, false);
      assert.equal(startup.appConfigDir, join(runRoot, 'memo-app-config'));
      assert.equal((await readAppState('get_recent_file_limit')).value, 12);
      assert.equal((await readAppState('get_editor_preferences')).showMarkdownToolbar, false);
      assert.equal(await $('.kmark-tools__markdown').isExisting(), false);
      assert.match(basename(startup.activeDocument), /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.md$/u);
      assert.equal(readFileSync(startup.activeDocument, 'utf8'), '');
      const folder = dirname(startup.activeDocument);
      assert.deepEqual(memoNames(), []);
      assert.deepEqual(memoNames(folder), [basename(startup.activeDocument)]);

      const stem = basename(startup.activeDocument, '.md');
      assert.equal(basename(folder), stem);
      const firstPath = join(folder, stem + '_最初の見出し.md');
      await replaceEditorContent('# 最初の見出し\n\n' + body);
      await waitForSavedMemo(firstPath, '# 最初の見出し\n\n' + body);

      const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lGoAAAAASUVORK5CYII=', 'base64');
      const source = join(runRoot, 'logo.png');
      writeFileSync(source, image);
      const imported = await browser.executeAsync((path, file, done) => {
        window.__TAURI__.core.invoke('import_markdown_asset_files', {
          markdownFilePath: path, droppedFilePaths: [file],
        }).then(done, (error) => done({ error }));
      }, firstPath, source);
      assert.equal(imported[0]?.markdownText, '![](logo.png)', JSON.stringify(imported));
      // Reference the imported file through the same toolbar and revisioned
      // autosave as a user. No replacement backend or simulated disk IO.
      await browser.execute(() => document.querySelector('.kmark-tools [data-panel="insert"]').click());
      await $('.kmark-insert__menu').waitForDisplayed();
      await browser.execute(() => Array.from(document.querySelectorAll('.kmark-insert__menu button'))
        .find(button => button.textContent === '画像').click());
      await $('.kmark-insert__file input').waitForDisplayed();
      await browser.execute(() => {
        const set = (selector, value) => {
          const input = document.querySelector(selector);
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        };
        set('.kmark-insert__file input', 'logo.png');
        set('.kmark-insert input[name="width"]', '40mm');
      });
      await browser.execute(() => document.querySelector('form.kmark-insert').requestSubmit());
      await waitForSavedMemo(firstPath, '# 最初の見出し\n\n' + body + '\n\n<!-- kmark width:40mm -->\n![](logo.png)');
      const pasted = await browser.execute((selector, bytes) => {
        const editor = document.querySelector(selector);
        editor.focus();
        const clipboardData = new DataTransfer();
        clipboardData.items.add(new File([new Uint8Array(bytes)], 'paste.png', { type: 'image/png' }));
        return !editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData }));
      }, editorSelector, [...image]);
      assert.equal(pasted, true);
      await browser.waitUntil(() => existsSync(join(folder, 'paste.png')) &&
        readFileSync(firstPath, 'utf8').includes('![](paste.png)'), { timeoutMsg: 'The pasted memo image was not saved locally' });
      assert.deepEqual(readFileSync(join(folder, 'paste.png')), image);
      const updatedPath = join(folder, stem + '_改名後.md');
      const updatedContent = '改名後\n======\n\n' + body + '\n\n' + imported[0].markdownText;
      await replaceEditorContent(updatedContent);
      await waitForSavedMemo(updatedPath, updatedContent);
      assert.deepEqual(readFileSync(join(folder, 'logo.png')), image);
      assert.equal(existsSync(join(memoDirectory, 'logo.png')), false);
      await browser.waitUntil(async () => (await browser.getTitle()).includes('改名後'), {
        timeoutMsg: 'The renamed memo did not update the window title',
      });

      await openMenu();
      await clickMenuButton('新規作成');
      await $(menuSelector).waitForDisplayed({ reverse: true });
      await waitForAppState('get_e2e_debug_snapshot', 'Explicit New did not return to untitled', (state) =>
        typeof state.sessionId === 'string' && state.activeDocument === null,
      );
      assert.deepEqual(memoNames(folder), [basename(updatedPath)]);
      assert.deepEqual((await readAppState('get_recent_files')).map(item => item.filePath), [updatedPath]);

      const legacy = join(memoDirectory, '2001-02-03_04-05-06_Legacy.md');
      writeFileSync(legacy, '# Legacy\n\nold memo');
      await openMenu();
      assert.deepEqual(await browser.execute(() => [...document.querySelectorAll('.menu-library .menu-section__actions button > span:first-of-type')].map(b => b.textContent)),
        ['履歴', 'メモ', 'テンプレート']);
      await clickMenuButton('メモ');
      await $(library).waitForDisplayed();
      assert.deepEqual(await browser.execute(() => [...document.querySelectorAll('[data-library-tab]')].map(b => b.textContent)),
        ['履歴', 'メモ', 'テンプレート']);
      await libraryClick('[data-library-tab="templates"]');
      await $('.template-dialog nav').waitForDisplayed();
      await libraryClick('[data-library-tab="recent"]');
      await libraryClick('.library-close');
      await $(library).waitForExist({ reverse: true });
      await openMenu();
      await browser.execute(() => document.querySelector('.menu-library h2 button').click());
      await $('[data-library-tab="recent"][aria-pressed="true"]').waitForDisplayed();
      await libraryClick('[data-library-tab="memos"]');
      await selectMemo(legacy, 'old memo');
      await libraryClick('[data-preview-mode="a4"]');
      await $('.library-files .template-paper .preview-section__page-frame').waitForDisplayed();
      await libraryClick('[data-preview-mode="standard"]');
      await $('.library-files .template-sheet').waitForDisplayed();
      assert.equal((await readAppState('get_e2e_debug_snapshot')).activeDocument, null);
      // A document can disappear after previewing it. Only move the test fixture.
      renameSync(legacy, legacy + '.bak');
      try {
        await libraryClick('.library-file-actions button.primary');
        await $('.template-dialog > [role="alert"]').waitForDisplayed();
        assert.equal((await readAppState('get_e2e_debug_snapshot')).activeDocument, null);
      } finally {
        renameSync(legacy + '.bak', legacy);
      }
      const others = await openInOtherInstances(startup.appConfigDir);
      await browser.execute(() => document.querySelector('.library-files button[aria-pressed="true"]')
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
      await $(library).waitForExist({ reverse: true });
      await waitForSavedMemo(legacy, '# Legacy\n\nold memo');
      await replaceEditorContent('# Revised\n\nold memo');
      const revised = join(memoDirectory, '2001-02-03_04-05-06_Revised.md');
      await waitForSavedMemo(revised, '# Revised\n\nold memo');
      await openByShortcut('o', 'recent');
      const history = await readAppState('get_recent_files');
      assert.deepEqual(history.map(file => file.filePath), [revised, ...others, updatedPath]);
      await browser.waitUntil(() => browser.execute(path => {
        const row = [...document.querySelectorAll('.library-files li button')].find(item => item.title === path);
        row?.click();
        return !!row;
      }, others[0]), { timeoutMsg: 'History did not include the other process' });
      await browser.waitUntil(() => browser.execute(name =>
        document.querySelector('.library-files .template-sheet')?.textContent.includes(name), basename(others[0])),
      { timeoutMsg: 'Could not preview the document opened in the other process' });
      await libraryClick('.library-close');
      await $(library).waitForExist({ reverse: true });
      await openByShortcut('m', 'memos');
      await $('.library-files input[type="search"]').waitForDisplayed();
      await searchMemos('no-such-memo');
      await $(library).$('p=一致するメモなし').waitForDisplayed();
      await searchMemos(stem);
      await waitForMemoResult(updatedPath);
      await searchMemos('no-such-memo');
      await $(library).$('p=一致するメモなし').waitForDisplayed();
      await searchMemos(body.toLowerCase());
      await selectMemo(updatedPath, body);
      await browser.execute(() => document.querySelector('.library-files button[aria-pressed="true"]')
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
      await $(library).waitForExist({ reverse: true });
      await waitForSavedMemo(updatedPath, updatedContent);

      const menu = await openMenu();
      await clickMenuButton('設定');
      await changeFileLimit(1);
      assert.deepEqual((await readAppState('get_recent_files')).map(item => item.filePath), [updatedPath]);
      await changeFileLimit(150);
      assert.deepEqual((await readAppState('get_recent_files')).map(item => item.filePath), [updatedPath]);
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
      assert.deepEqual((await readAppState('get_recent_files')).map(item => item.filePath), [startup.activeDocument]);
    });
  } else {
    throw new Error('The memo specification must run with the Tauri E2E memo workflow');
  }
});
