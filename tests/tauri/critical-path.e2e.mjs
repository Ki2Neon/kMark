import assert from 'node:assert/strict';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Key } from 'webdriverio';

const workspaceDir = join(process.env.KMARK_E2E_RUN_ROOT, 'workspace');
const documentPath = join(workspaceDir, 'document.md');
const editorSelector = '[aria-label="Markdown エディター"]';
const previewSelector = '.kmark-persistent-generated-svg-block svg';

async function diagnostic() {
  return browser.executeAsync((done) => {
    window.__TAURI__.core.invoke('get_e2e_debug_snapshot').then(done, (reason) => done({ diagnosticError: String(reason) }));
  });
}

async function verifyWebviewMenuPolicy() {
  if (process.platform === 'win32') {
    const enabled = await browser.executeAsync((done) => {
      window.__TAURI__.core.invoke('get_e2e_default_context_menus_enabled')
        .then(done, (reason) => done({ diagnosticError: String(reason) }));
    });
    assert.equal(enabled, false, 'WebView2 still permits its default context menu');
  }
  const canceled = await browser.execute(() => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
    document.body.dispatchEvent(event);
    return event.defaultPrevented;
  });
  assert.equal(canceled, true, 'A right-click outside custom menus was not canceled');
}

async function verifyMarkdownSyntax() {
  const runs = await browser.executeAsync((done) => {
    const content = '_one_ __two__ <u>three</u>';
    const modes = [
      undefined,
      { underscoreUnderline: true, doubleUnderscoreUnderline: true },
      { underscoreUnderline: false, doubleUnderscoreUnderline: true },
    ];
    const render = async (command, syntax) => {
      const { html } = await window.__TAURI__.core.invoke(command, { content, syntax, displayMode: 'standard' });
      const document = new DOMParser().parseFromString(html, 'text/html');
      return [...document.querySelectorAll('u, em, strong')].map(mark => mark.localName);
    };
    Promise.all(['render_markdown_preview', 'render_portable_markdown'].flatMap(command =>
      modes.map(syntax => render(command, syntax))))
      .then(done, error => done({ diagnosticError: String(error) }));
  });
  const expected = [['u', 'strong', 'u'], ['u', 'u', 'u'], ['em', 'strong', 'u']];
  assert.deepEqual(runs, [...expected, ...expected], 'Preview and portable export must share underscore settings');
}

async function editorDraft() {
  return browser.executeAsync((done) => {
    window.__TAURI__.core.invoke('get_editor_draft').then(done, (reason) => done({ diagnosticError: String(reason) }));
  });
}

async function waitForState(label, condition, timeout = 30_000) {
  let current = null;
  try {
    await browser.waitUntil(async () => {
      current = await diagnostic();
      return condition(current);
    }, { timeout, interval: 100, timeoutMsg: label });
  } catch (error) {
    throw new Error(`${label}: state=${JSON.stringify(current)}`, { cause: error });
  }
  return current;
}

async function waitForDom(label, condition, timeout = 30_000) {
  let current = null;
  try {
    await browser.waitUntil(async () => {
      current = await browser.execute(condition);
      return Boolean(current);
    }, { timeout, interval: 100, timeoutMsg: label });
  } catch (error) {
    throw new Error(`${label}: result=${JSON.stringify(current)} state=${JSON.stringify(await diagnostic())}`, { cause: error });
  }
}

async function editorText() {
  return browser.execute((selector) => document.querySelector(selector)?.textContent ?? null, editorSelector);
}

async function focusEditor() {
  await browser.execute((selector) => document.querySelector(selector).focus(), editorSelector);
  await waitForDom('WebView2 did not focus the editor', () =>
    document.hasFocus() && Boolean(document.activeElement?.matches('.cm-focused .cm-content')), 5_000);
}

async function verifyFixedPreviewWidth() {
  await waitForDom('Desktop split did not initialize', () =>
    Boolean(document.querySelector('.workspace-grid__divider'))
    && /^\d+px$/u.test(document.querySelector('.editor-shell')?.style.getPropertyValue('--desktop-preview-width')));
  const measure = () => browser.execute(() => ({
    grid: document.querySelector('.workspace-grid').getBoundingClientRect().width,
    edit: document.querySelector('.workspace-grid__panel--edit').getBoundingClientRect().width,
    preview: document.querySelector('.workspace-grid__panel--preview').getBoundingClientRect().width,
  }));
  const size = await browser.getWindowSize();
  const wide = await measure();
  // Stay above the edit panel's 180 CSS pixel minimum. Native window
  // dimensions and WebView CSS pixels can differ on scaled displays.
  const shrink = Math.min(200, Math.floor((wide.edit - 180) / 2));
  assert.ok(shrink > 20 && wide.preview >= 180, 'The desktop fixture has no room to exercise a resize');
  try {
    await browser.setWindowSize(size.width - shrink, size.height);
    await browser.waitUntil(async () => (await measure()).grid < wide.grid - 5,
      { timeoutMsg: 'Resizing the native window did not narrow the WebView' });
    const narrow = await measure();
    assert.ok(Math.abs(narrow.preview - wide.preview) <= 1, 'Preview width changed when the window narrowed');
    assert.ok(Math.abs((wide.edit - narrow.edit) - (wide.grid - narrow.grid)) <= 1,
      'The edit panel did not absorb the window width change');
  } finally {
    await browser.setWindowSize(size.width, size.height);
  }
  await browser.waitUntil(async () => {
    const restored = await measure();
    return Math.abs(restored.grid - wide.grid) <= 1 && Math.abs(restored.preview - wide.preview) <= 1;
  }, { timeoutMsg: 'Restoring the native window changed the desktop split' });
}

async function insertAtEndOfLine(lineIndex, text) {
  const inserted = await browser.execute((selector, index, value) => {
    const editor = document.querySelector(selector);
    const line = editor?.querySelectorAll('.cm-line')[index];
    if (!editor || !line) throw new Error(`editor line ${index} missing`);
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(line);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return document.execCommand('insertText', false, value);
  }, editorSelector, lineIndex, text);
  assert.equal(inserted, true, `WebView2 could not insert text at editor line ${lineIndex}`);
}

async function editAtDocumentStart(text) {
  await insertAtEndOfLine(0, text);
}

async function editFirstDiagram(text) {
  await insertAtEndOfLine(4, text);
}

async function afterEdit(label, previous, dirty) {
  const changed = await waitForState(label, (state) =>
    state.sessionId === previous.sessionId && state.documentRevision > previous.documentRevision
    && state.previewRevision === state.documentRevision && state.dirty === dirty);
  assert.equal(changed.documentRevision, previous.documentRevision + 1, 'Expected exactly one mutation');
  assert.ok(changed.lastOperationId);
  assert.equal(changed.lastOperationRevision, changed.documentRevision);
  return changed;
}

async function saveRevision(revision, expected) {
  await browser.keys([Key.Ctrl, 's']);
  const saved = await waitForState('The updated source was not saved', (state) =>
    state.sessionId === revision.sessionId && state.documentRevision === revision.documentRevision && !state.dirty);
  assert.equal(readFileSync(documentPath, 'utf8'), expected, 'Saved source differed from the expected edit');
  return saved;
}

async function selectFixtureWord(word) {
  await focusEditor();
  await browser.execute((selector, target) => {
    const editor = document.querySelector(selector);
    const line = [...editor.querySelectorAll('.cm-line')].find((node) => node.textContent.startsWith('Ordinary paragraph'));
    if (!line) throw new Error('Missing ordinary paragraph in E2E document');
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let text = walker.nextNode();
    while (text && !text.data.includes(target)) text = walker.nextNode();
    if (!text) throw new Error('Missing fixture word ' + target);
    const start = text.data.indexOf(target);
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + target.length);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, editorSelector, word);
  await browser.waitUntil(async () => browser.execute(target =>
    window.getSelection()?.toString() === target && Boolean(document.querySelector('.cm-selectionBackground')), word),
    { timeoutMsg: 'CodeMirror did not select the fixture word ' + word });
}

async function openBoldHistory() {
  const history = await $('.kmark-tools button[aria-label="履歴"]');
  await history.waitForDisplayed();
  await history.waitForEnabled();
  await history.click({ button: 0 });
  await waitForDom('Committed bold format was missing from history', () => {
    const row = document.querySelector('.kmark-history__apply[title*="font_weight"]:enabled');
    return row?.querySelector('b')?.textContent === 'bold';
  });
  return $('.kmark-history__apply[title*="font_weight"]:enabled');
}

async function verifyFormatHistory(before, original) {
  // Move to another word so replaying an old source patch cannot pass.
  await selectFixtureWord('paragraph');
  const entry = await openBoldHistory();
  await entry.click({ button: 0 });
  const applied = await afterEdit('History did not apply the chosen format to the new selection', before, true);
  await waitForDom('History formatted the wrong word in the preview', () =>
    !document.querySelector('.kmark-history')
    && [...document.querySelectorAll('.section--preview p :is(.kmark-inline, strong)')].some(node =>
      node.textContent === 'paragraph' && getComputedStyle(node).fontWeight === '700'));
  assert.match(await editorText(),
    /Ordinary (?:<!-- kmark \{ font_weight:bold -->paragraph<!-- kmark \} -->|\*\*paragraph\*\*) between/u);
  const undo = await $('.kmark-tools button[aria-label="元に戻す"]');
  await undo.waitForEnabled();
  await undo.click({ button: 0 });
  const restored = await afterEdit('One undo did not restore the source after history replay', applied, false);
  assert.ok((await editorText()).includes('Ordinary paragraph between the diagrams.'));
  assert.equal(readFileSync(documentPath, 'utf8'), original);
  await openBoldHistory();
  const entries = await browser.executeAsync(done => {
    window.__TAURI__.core.invoke('format_history', { action: { kind: 'load' } })
      .then(done, reason => done({ diagnosticError: String(reason) }));
  });
  assert.ok(Array.isArray(entries), JSON.stringify(entries));
  assert.deepEqual(entries.filter(entry => entry.item.values?.font_weight === 'bold'), [
    { item: { kind: 'format', values: { font_weight: 'bold' }, scope: 'inline' }, origin: null },
  ], 'Undo must retain one committed style, without source text or selection offsets');
  await $('.kmark-history header button[aria-label="書式設定を閉じる"]').click({ button: 0 });
  await waitForDom('History panel did not close', () => !document.querySelector('.kmark-history'));
  return restored;
}

// Exercise the real CodeMirror selection, toolbar, Rust mutation queue, preview
// and filesystem on the isolated fixture. Restore it before testing reopen.
async function verifyToolbarRoundTrip(before, original) {
  const bold = await $('[role="toolbar"][aria-label="書式設定"] button[aria-label="太字"]');
  await bold.waitForDisplayed();
  await selectFixtureWord('Ordinary');
  await bold.waitForEnabled();
  // Use W3C pointer actions. The embedded driver's bare click() forces button
  // focus *after* the click handler, bypassing the editor's mousedown policy.
  await bold.click({ button: 0 });
  const formatted = await afterEdit('Toolbar edit did not reach the Rust preview', before, true);
  await waitForDom('Formatted word or pressed button missing', () => {
    const word = document.querySelector('.section--preview p strong');
    return word?.textContent === 'Ordinary' && getComputedStyle(word).fontWeight === '700'
      && Boolean(document.querySelector('[aria-label="太字"][aria-pressed="true"]'));
  });
  const expected = original.replace('Ordinary paragraph', '**Ordinary** paragraph');
  assert.notEqual(expected, original);
  assert.ok((await editorText()).includes('**Ordinary** paragraph'));
  await saveRevision(formatted, expected);

  await waitForDom('Toolbar click or save lost editor focus or changed the selection', () =>
    document.activeElement?.classList.contains('cm-content') && window.getSelection()?.toString() === 'Ordinary');
  await browser.keys([Key.Ctrl, 'z']);
  const reverted = await afterEdit('Keyboard undo after save did not reach the Rust preview', formatted, true);
  assert.doesNotMatch(await editorText(), /\*\*Ordinary\*\*|font_weight:bold/u);
  await browser.keys([Key.Ctrl, 'y']);
  const reapplied = await afterEdit('Keyboard redo failed to restore the saved revision', reverted, false);
  assert.ok((await editorText()).includes('**Ordinary** paragraph'));

  const undo = await $('[role="toolbar"][aria-label="書式設定"] button[aria-label="元に戻す"]');
  await undo.waitForDisplayed();
  await undo.waitForEnabled();
  await undo.click({ button: 0 });
  const undone = await afterEdit('Toolbar undo did not reach the Rust preview', reapplied, true);
  await waitForDom('Undo left a formatted word or an active toolbar button', () =>
    !document.querySelector('.section--preview p strong')
    && Boolean(document.querySelector('[aria-label="太字"][aria-pressed="false"]')));
  assert.doesNotMatch(await editorText(), /\*\*Ordinary\*\*|font_weight:bold/u);
  const saved = await saveRevision(undone, original);
  return verifyFormatHistory(saved, original);
}

async function replaceParagraph(paragraph, block) {
  const inserted = await browser.execute((selector, originalLine, source) => {
    const editor = document.querySelector(selector);
    const line = [...editor.querySelectorAll('.cm-line')].find((node) => node.textContent === originalLine);
    if (!line) throw new Error('Missing paragraph to format');
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(line);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return document.execCommand('insertText', false, source);
  }, editorSelector, paragraph, block);
  assert.equal(inserted, true);
}

async function verifyCodeHighlighting(before) {
  const body = 'const total = 42; // literal \\n';
  const block = ['<!-- kmark color:#1769aa -->', 'Example', '', '```ts', body, '```'].join('\n');
  await replaceParagraph('Ordinary paragraph between the diagrams.', block);
  const highlighted = await afterEdit('Code block did not reach Rust', before, true);
  await waitForDom('Offline code colors missing in WebView2 source or paper preview', () => {
    const edit = [...document.querySelectorAll('.cm-content .kmark-code-keyword')].find(node => node.textContent === 'const');
    const code = document.querySelector('.section--preview code.language-ts');
    const keyword = code?.querySelector('.kmark-code-keyword');
    const number = code?.querySelector('.kmark-code-number');
    return edit?.textContent === 'const' && keyword?.textContent === 'const'
      && number?.textContent === '42' && !!document.querySelector('.cm-kmark-swatch')
      && getComputedStyle(number).color !== getComputedStyle(keyword).color;
  });
  const literal = await browser.execute(() => document.querySelector('.section--preview code.language-ts')?.textContent);
  assert.equal(literal, body + '\n');
  await browser.keys([Key.Ctrl, 'z']);
  return afterEdit('Undo left highlighted code in the document', highlighted, false);
}

async function verifyPaperRatio(before) {
  const paragraph = 'Ordinary paragraph between the diagrams.';
  const block = [
    '<!-- --- -->',
    '# Ratio heading',
    '',
    '<!-- k { layout:col ratio:1:2 gap:4mm -->',
    'First track',
    '',
    '<!-- k ratio:1:2 -->',
    '| Name | Value |',
    '| --- | --- |',
    ...Array.from({ length: 55 }, (_, i) => '| Row | ' + i + ' |'),
    '<!-- } -->',
    '<!-- --- -->',
  ].join('\n');
  await replaceParagraph(paragraph, block);
  const formatted = await afterEdit('Paper ratio did not reach Rust', before, true);
  await waitForDom('The heading, both tracks and all table rows must fit on one sheet', () => {
    const grid = document.querySelector('.section--preview [data-kmark-ratio="column"]');
    const frame = grid?.closest('.preview-section__page-frame');
    const table = grid?.querySelector('table');
    if (!frame?.textContent.includes('Ratio heading') || table?.tBodies[0]?.rows.length !== 55) return false;
    const [first, second] = Array.from(grid.children, node => node.getBoundingClientRect());
    const [a, b] = Array.from(table.rows[0].cells, cell => cell.getBoundingClientRect().width);
    return first.height > 0 && Math.abs(second.height - 2 * first.height) < 1
      && a > 0 && Math.abs(b - 2 * a) < 2
      && table.getBoundingClientRect().bottom <= second.bottom + 1
      && second.bottom <= frame.getBoundingClientRect().bottom + 1;
  });
  await browser.keys([Key.Ctrl, 'z']);
  return afterEdit('Undo left ratio markup in the saved document', formatted, false);
}

async function verifyHierarchicalCompletion(before, original) {
  const paragraph = 'Ordinary paragraph between the diagrams.';
  const block = [
    '<!-- kmark {',
    '  font(size:18pt /* weight:bold */)',
    '  // strike:true',
    '  underline:true',
    '-->',
    paragraph,
    '<!-- kmark } -->',
  ].join('\n');
  await replaceParagraph(paragraph, block);
  const formatted = await afterEdit('Multiline settings did not reach Rust', before, true);
  await waitForDom('Nested font size, comments or underline rendered incorrectly', () => {
    const text = document.querySelector('.section--preview p .kmark-inline');
    if (!text?.textContent.startsWith('Ordinary paragraph')) return false;
    const css = getComputedStyle(text);
    return css.fontSize === '24px' && css.fontWeight === '400' && css.textDecorationLine === 'underline';
  });
  const savedBlock = original.includes('\r\n') ? block.replaceAll('\n', '\r\n') : block;
  await saveRevision(formatted, original.replace(paragraph, savedBlock));

  // Click between "tr" and "ue" even if CodeMirror tokenized the line across
  // several text nodes. Request completion through the user's shortcut.
  await focusEditor();
  await browser.execute((selector) => {
    const line = [...document.querySelector(selector).querySelectorAll('.cm-line')]
      .find((node) => node.textContent.trim() === 'underline:true');
    if (!line) throw new Error('Missing underline parameter');
    line.scrollIntoView({ block: 'center' });
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let offset = line.textContent.indexOf('true') + 2;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (offset < node.length) {
        const range = document.createRange();
        range.setStart(node, offset);
        range.setEnd(node, offset + 1);
        const box = range.getBoundingClientRect();
        const clientX = Math.round(box.left);
        const clientY = Math.round(box.top + box.height / 2);
        const target = document.elementFromPoint(clientX, clientY);
        if (!target || !line.contains(target)) throw new Error('The intended value is obscured');
        // The embedded driver's pointer events omit detail. CodeMirror treats
        // detail=0 as a triple click, selecting the entire settings line.
        for (const type of ['mousedown', 'mouseup', 'click']) {
          target.dispatchEvent(new MouseEvent(type, {
            bubbles: true, cancelable: true, view: window, detail: 1, clientX, clientY,
            button: 0, buttons: type === 'mousedown' ? 1 : 0,
          }));
        }
        return;
      }
      offset -= node.length;
    }
    throw new Error('Could not locate the middle of true');
  }, editorSelector);
  await waitForDom('Click did not place the caret inside the existing value', () => {
    const selection = window.getSelection();
    if (!selection?.isCollapsed || selection.rangeCount !== 1) return false;
    const line = selection.anchorNode.parentElement?.closest('.cm-line');
    if (!line) return false;
    const prefix = selection.getRangeAt(0).cloneRange();
    prefix.setStart(line, 0);
    return prefix.toString().endsWith('underline:tr') && !document.querySelector('.cm-tooltip-autocomplete');
  });
  // The embedded driver emits both Key.Space and ' ' with ctrlKey=false.
  // Send the chord to the focused DOM element through the real shortcut map.
  const handled = await browser.execute(() => {
    const editor = document.activeElement;
    if (!editor?.matches('.cm-content')) return false;
    const event = { key: ' ', code: 'Space', ctrlKey: true, bubbles: true, cancelable: true };
    const consumed = !editor.dispatchEvent(new KeyboardEvent('keydown', event));
    editor.dispatchEvent(new KeyboardEvent('keyup', event));
    return consumed;
  });
  assert.equal(handled, true, 'The editor did not handle Ctrl+Space');
  await waitForDom('Ctrl+Space did not reopen both boolean choices', () => {
    const labels = [...document.querySelectorAll('.cm-tooltip-autocomplete [role="option"] .cm-completionLabel')]
      .map((label) => label.textContent);
    return labels.includes('true') && labels.includes('false');
  });
  const selected = await $('.cm-tooltip-autocomplete [aria-selected="true"] .cm-completionLabel').getText();
  if (selected !== 'false') {
    await browser.keys(Key.ArrowDown);
    await waitForDom('ArrowDown did not select false', () =>
      document.querySelector('.cm-tooltip-autocomplete [aria-selected="true"] .cm-completionLabel')?.textContent === 'false');
  }
  await browser.keys(Key.Tab);
  const completed = await afterEdit('Tab did not apply the boolean completion', formatted, true);
  await waitForDom('Completion left part of the previous value behind', () =>
    [...document.querySelectorAll('.cm-line')].some((line) => line.textContent.trim() === 'underline:false'));
  await waitForDom('Disabling underline also lost the nested font size', () => {
    const text = [...document.querySelectorAll('.section--preview p')].find((p) => p.textContent.startsWith('Ordinary paragraph'));
    if (!text) return false;
    const css = getComputedStyle(text.querySelector('.kmark-inline') ?? text);
    return css.fontSize === '24px' && css.textDecorationLine === 'none';
  });
  await browser.keys([Key.Ctrl, 'z']);
  const reverted = await afterEdit('Undo did not restore the saved hierarchical settings', completed, false);
  await waitForDom('Undo did not restore the full value', () =>
    [...document.querySelectorAll('.cm-line')].some((line) => line.textContent.trim() === 'underline:true'));
  await browser.keys([Key.Ctrl, 'z']);
  const undone = await afterEdit('Undo did not restore the unformatted paragraph', reverted, true);
  await saveRevision(undone, original);
}

async function verifyTemplateCapture(before) {
  let checkedSamples = false;
  const open = async () => {
    await browser.keys([Key.Ctrl, Key.Shift, 'b']);
    await $('.menu-library .menu-section__actions').waitForDisplayed();
    await $('.menu-library').$('span=テンプレート').click();
    await $('.template-dialog[open]').waitForDisplayed();
    if (!checkedSamples) {
      await $('.template-list [data-template="proposal"]').click();
      await $('.template-dialog [data-preview-mode="a4"]').click();
      await waitForDom('The sales pitch did not render as five landscape slides', () => {
        const sheets = document.querySelectorAll('.template-paper [data-kmark-a4-pagination-ready="true"] .preview-section__page-frame');
        return sheets.length === 5 && [...sheets].every(sheet =>
          sheet.style.getPropertyValue('--kmark-page-width') === '333mm'
          && sheet.style.getPropertyValue('--kmark-page-height') === '187mm');
      });
      await $('.template-page-controls [aria-label="次の用紙"]').click();
      await waitForDom('The second slide did not fit in the sample preview', () => {
        const viewport = document.querySelector('.template-paper')?.getBoundingClientRect();
        const frame = document.querySelectorAll('.template-paper .preview-section__page-frame')[1]?.getBoundingClientRect();
        return document.querySelector('.template-page-controls span')?.textContent === '2 / 5'
          && !!frame && !!viewport && frame.top >= viewport.top - 1 && frame.bottom <= viewport.bottom + 1;
      });
      checkedSamples = true;
    }
    await $('.template-dialog nav button:last-child').click();
    await $('.template-actions button').waitForEnabled();
  };
  const close = async () => {
    await $('.template-dialog .library-close').click();
    await $('.template-dialog').waitForExist({ reverse: true });
  };
  await open();
  await $('.template-actions button').click();
  await $('.template-dialog form input').waitForDisplayed();
  await $('.template-dialog form button.primary').click();
  await waitForDom('Template was not added to the library', () =>
    !!document.querySelector('.template-list input[type="checkbox"]'));
  await close();
  const bytes = readFileSync(join(before.appConfigDir, 'templates', 'library.zip'));
  assert.equal(bytes.readUInt32LE(0), 0x04034b50);
  await open();
  await $('.template-preview-title button:not([data-preview-mode])').click();
  await waitForDom('Reopened template did not capture the unsaved Rust revision', () =>
    document.querySelector('.template-sheet pre')?.textContent?.startsWith('# Diagram fixture!'));
  await close();
  const after = await diagnostic();
  assert.equal(after.sessionId, before.sessionId);
  assert.equal(after.documentRevision, before.documentRevision);
  assert.equal(after.dirty, true);
  assert.doesNotMatch(readFileSync(documentPath, 'utf8'), /Diagram fixture!/u);
  await focusEditor();
}

async function verifyHandbook(before) {
  await waitForDom('Sidebar did not close', () => !document.querySelector('.editor-shell__sidebar'));
  const original = await editorText();
  const main = await browser.getWindowHandle();
  await $('.kmark-tools button:first-child.kmark-tools__menu').click({ button: 0 });
  await $('[data-menu-tab="help"]').click({ button: 0 });
  await $('.menu-about').click({ button: 0 });
  await waitForDom('The development build did not show its local identity', () => {
    const about = document.querySelector('.menu-about + .menu-release-details');
    const text = about?.textContent ?? '';
    return /開発版 · (?:[0-9a-f]{12,}|local)/u.test(text)
      && text.includes('作者 · Ki2Neon') && text.includes('著作権者 · © 2026 Ki2Neon')
      && about.querySelector('a')?.href === 'https://github.com/Ki2Neon/kMark'
      && document.querySelector('.menu-check-updates + [role="status"]')?.textContent === '';
  });
  await $('.menu-about').click({ button: 0 });
  await $('.menu-licenses').click({ button: 0 });
  await waitForDom('License text missing in the packaged WebView', () =>
    document.querySelector('dialog.license-dialog[open] pre')?.textContent?.includes('MIT License'));
  const noticeIndex = JSON.parse(readFileSync(new URL('../../public/licenses/index.json', import.meta.url), 'utf8'));
  const names = await browser.execute(() => [...document.querySelectorAll('.license-dialog__documents option')].map(opt => opt.value));
  assert.deepEqual(names, noticeIndex.files.map(item => item.file));
  for (const file of names) {
    const expected = readFileSync(new URL('../../public/licenses/' + file, import.meta.url), 'utf8').trim().replaceAll('\r\n', '\n').length;
    await browser.execute(name => {
      const select = document.querySelector('.license-dialog__documents');
      select.value = name;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, file);
    await browser.waitUntil(async () => (await browser.execute(() =>
      document.querySelector('.license-dialog pre')?.textContent?.trim().replaceAll('\r\n', '\n').length)) === expected,
    { timeout: 5000, timeoutMsg: 'Missing offline notice ' + file });
  }
  await $('.license-dialog header button').click({ button: 0 });
  await $('[data-menu-tab="settings"]').click({ button: 0 });
  await $('.menu-language select').waitForDisplayed();
  for (const [value, lang] of [['en', 'en'], ['zh', 'zh-CN'], ['ko', 'ko'], ['vi', 'vi'], ['ja', 'ja']]) {
    await browser.execute((language) => {
      const select = document.querySelector('.menu-language select');
      select.value = language;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    await $(`html[lang="${lang}"] .menu-language select`).waitForDisplayed();
  }
  assert.equal(await editorText(), original, 'Language selection changed the document');
  await $('[data-menu-tab="help"]').click({ button: 0 });
  await $('.menu-quick button').click({ button: 0 });
  let help;
  await browser.waitUntil(async () => {
    help = (await browser.getWindowHandles()).find(handle => handle.startsWith('help-'));
    return Boolean(help);
  }, { timeout: 15000, timeoutMsg: 'Tauri did not create a handbook window' });
  await browser.switchToWindow(help);
  await $('[data-help-topic="start"]').waitForDisplayed();
  await verifyWebviewMenuPolicy();
  await $('[data-help-language="en"]').click({ button: 0 });
  await $('.help-screen[lang="en"]').waitForDisplayed();
  const insert = await $('[data-help-insert="start:0"]:enabled');
  await insert.waitForExist();
  await insert.scrollIntoView();
  await insert.click({ button: 0 });
  await browser.switchToWindow(main);
  const changed = await afterEdit('Manual example did not reach the active Rust session', before, true);
  assert.notEqual(await editorText(), original);
  await browser.switchToWindow(help);
  await browser.closeWindow();
  await browser.switchToWindow(main);
  await focusEditor();
  await browser.keys([Key.Ctrl, 'z']);
  await afterEdit('Undo of manual example did not restore the saved document', changed, false);
  assert.equal(await editorText(), original);
}

async function verifyListAndTableReload() {
  const prior = await diagnostic();
  const saved = readFileSync(documentPath, 'utf8').replace(/\r?\n/gu, '\r\n');
  const input = [
    '8. [x] Parent', '   + Child', '   * Next', '- Sibling', '', '5. Restart', '',
    '|ID|Qty|', '|-|-:|', '|12|3|', '', '|名前|', '|-|', '|東京|', '', saved,
  ].join('\r\n');
  const expected = [
    '1. [x] Parent', '   + Child', '   + Next', '2. [ ] Sibling', '', '1. Restart', '',
    '| ID  |  Qty |', '| --- | ---: |', '| 12  |    3 |', '', '| 名前 |', '| ---- |', '| 東京 |', '', saved,
  ].join('\r\n');
  writeFileSync(documentPath, input, 'utf8');
  const corrected = await waitForState('Correcting lists and tables on reload did not mark the session dirty', state =>
    state.sessionId === prior.sessionId && state.documentRevision > prior.documentRevision
    && state.previewRevision === state.documentRevision && state.dirty);
  await waitForDom('WebView2 did not receive the corrected numbered tasks and aligned tables', () => {
    const text = document.querySelector('.cm-content')?.textContent ?? '';
    return text.includes('2. [ ] Sibling') && text.includes('1. Restart')
      && text.includes('| --- | ---: |') && text.includes('| 東京 |');
  });
  assert.equal(readFileSync(documentPath, 'utf8'), input, 'Opening the document rewrote the file before saving');
  await focusEditor();
  await saveRevision(corrected, expected);
}

describe('real Tauri critical path', () => {
  it('opens, edits, previews, saves, reloads and reports Rust errors through WebView2', async () => {
    // Use the wide layout for the full editor workflow.
    await browser.setWindowSize(1520, 900);
    await $(editorSelector).waitForDisplayed();
    await verifyFixedPreviewWidth();
    await verifyWebviewMenuPolicy();
    await verifyMarkdownSyntax();
    await browser.execute((selector) => document.querySelector(selector)?.focus(), editorSelector);
    await browser.keys([Key.Ctrl, 'f']);
    await waitForDom('Ctrl+F did not open Edit search in WebView2', () => document.querySelector('.section--edit .cm-search input[name="search"]') !== null);
    await browser.keys([Key.Escape]);
    await waitForDom('Edit search panel did not close', () => document.querySelector('.section--edit .cm-search') === null);
    await browser.execute((selector) => document.querySelector(selector)?.focus(), editorSelector);
    await browser.keys([Key.Ctrl, Key.Shift, 'f']);
    await waitForDom('Ctrl+Shift+F did not open Edit replace in WebView2', () => document.querySelector('.section--edit .cm-search input[name="replace"]') !== null);
    await browser.keys([Key.Escape]);
    await waitForDom('Edit replace panel did not close', () => document.querySelector('.section--edit .cm-search') === null);
    await browser.keys([Key.Ctrl, Key.Shift, 'b']);
    const shortcutMenu = await $('[role="dialog"][aria-label="メニュー"]');
    await shortcutMenu.waitForDisplayed();
    await shortcutMenu.$('[data-menu-tab="settings"]').click({ button: 0 });
    for (const key of ['enter', 'tab']) {
      await browser.execute(value => {
        const select = document.querySelector('select[aria-label="サジェストの確定キー"]');
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }, key);
      await browser.waitUntil(async () => (await browser.executeAsync(done => {
        window.__TAURI__.core.invoke('get_editor_preferences').then(p => done(p.completionAcceptKey));
      })) === key, { timeoutMsg: 'Completion preference did not reach Rust' });
    }
    await browser.execute(() => {
      const toggle = document.querySelector('input[aria-label="行番号の表示を切り替え"]');
      if (toggle instanceof HTMLInputElement && !toggle.checked) toggle.click();
    });
    await browser.keys([Key.Escape]);
    await waitForDom('Edit line numbers did not appear', () => document.querySelector('.cm-lineNumbers .cm-gutterElement') !== null);
    await $('.cm-lineNumbers .cm-gutterElement').click();
    await browser.keys([Key.Ctrl, 'f']);
    await waitForDom('Ctrl+F from line numbers did not open Edit search', () => document.querySelector('.section--edit .cm-search input[name="search"]') !== null);
    await browser.keys([Key.Escape]);
    await waitForDom('Edit search panel did not close after gutter shortcut', () => document.querySelector('.section--edit .cm-search') === null);
    await $('.cm-lineNumbers .cm-gutterElement').click();
    await browser.keys([Key.Ctrl, Key.Shift, 'f']);
    await waitForDom('Ctrl+Shift+F from line numbers did not open Edit replace', () => document.querySelector('.section--edit .cm-search input[name="replace"]') !== null);
    await browser.keys([Key.Escape]);
    await waitForDom('Edit replace panel did not close after gutter shortcut', () => document.querySelector('.section--edit .cm-search') === null);
    const opened = await waitForState('startup file not registered in Rust', (state) => state.activeDocument === documentPath);
    assert.equal(opened.appConfigDir, join(process.env.KMARK_E2E_RUN_ROOT, 'app-config'), 'E2E app state is not isolated in the temporary workspace');
    assert.equal(opened.documentRevision, 1);
    assert.equal(opened.dirty, false);
    assert.match(await editorText(), /Diagram fixture/u);
    await waitForDom('React preview missing first PlantUML SVG', () => document.querySelectorAll('.kmark-persistent-generated-svg-block svg').length === 2, 60_000);
    const unchangedDiagram = (await $$(previewSelector))[1];

    await editAtDocumentStart('!');
    const edited = await waitForState('UI edit did not reach Rust EditorSession', (state) => state.documentRevision > opened.documentRevision && state.dirty === true);
    await verifyTemplateCapture(edited);
    assert.ok(edited.lastOperationId, 'Rust did not expose the applied batch operation ID');
    assert.equal(edited.lastOperationRevision, edited.documentRevision, 'Rust operation revision does not match edited document');
    assert.match(await editorText(), /Diagram fixture!/u);
    await waitForDom('preview did not render edited Markdown', () => document.querySelector('.section--preview h1')?.textContent?.includes('Diagram fixture!'));
    await waitForState('Rust preview cache did not reach edited revision', (state) => state.previewRevision === edited.documentRevision);

    await editFirstDiagram('!');
    const diagramRevision = await waitForState('PlantUML edit did not reach Rust', (state) => state.documentRevision > edited.documentRevision);
    await waitForDom('PlantUML SVG was not updated', () => document.querySelectorAll('.kmark-persistent-generated-svg-block svg')[0]?.textContent?.includes('first!'), 60_000);
    assert.equal(await browser.execute(() => document.querySelectorAll('.kmark-persistent-generated-svg-block svg')[1]?.textContent?.includes('second')), true);
    assert.equal(await unchangedDiagram.isEqual((await $$(previewSelector))[1]), true, 'Unchanged PlantUML SVG lost DOM identity');

    await browser.keys([Key.Ctrl, 'z']);
    const undone = await waitForState('Undo did not update Rust revision', (state) => state.documentRevision > diagramRevision.documentRevision);
    assert.doesNotMatch(await editorText(), /first!/u);
    await browser.keys([Key.Ctrl, 'y']);
    const redone = await waitForState('Redo did not update Rust revision', (state) => state.documentRevision > undone.documentRevision);
    assert.match(await editorText(), /first!/u);

    await browser.keys([Key.Ctrl, Key.Shift, 'b']);
    await $('[role="dialog"][aria-label="メニュー"]').waitForDisplayed();
    await $('[data-menu-tab="settings"]').click({ button: 0 });
    await browser.execute(() => {
      const toggle = document.querySelector('input[aria-label="プレビュー表示形式を切り替え"]');
      if (toggle instanceof HTMLInputElement && !toggle.checked) toggle.click();
    });
    await browser.keys([Key.Escape]);
    await waitForDom('A4 preview missing PlantUML SVG before adding a parameter', () =>
      document.querySelectorAll('.markdown-body--a4 .kmark-plantuml-block svg').length === 2);

    await insertAtEndOfLine(9, '<!--k w:page_fit_contain-->');
    const fitted = await waitForState('PlantUML parameter edit did not reach Rust', (state) =>
      state.documentRevision > redone.documentRevision);
    await waitForDom('Width-only page_fit_contain hid the PlantUML SVG in A4 preview', () => {
      const preview = document.querySelector('.preview-section__body--a4[data-kmark-a4-pagination-ready="true"]');
      const svg = preview?.querySelector('.kmark-plantuml-block[data-kmark-generated-svg-page-fit="contain"] svg');
      const body = svg?.closest('.markdown-body--a4');
      if (!svg || !body || !svg.textContent?.includes('second')) return false;
      const bounds = svg.getBoundingClientRect();
      const available = body.getBoundingClientRect();
      return svg.style.getPropertyValue('--kmark-page-fit-contain-width') !== ''
        && bounds.width > 5 && bounds.height > 5
        && bounds.left >= available.left - 1 && bounds.right <= available.right + 1
        && bounds.top >= available.top - 1 && bounds.bottom <= available.bottom + 1;
    });

    await browser.keys([Key.Ctrl, 's']);
    await waitForState('Save did not clear Rust dirty state', (state) => state.documentRevision >= fitted.documentRevision && state.dirty === false);
    const savedContent = readFileSync(documentPath, 'utf8');
    assert.match(savedContent, /Diagram fixture!/u);
    assert.match(savedContent, /first!/u);
    assert.match(savedContent, /<!--k w:page_fit_contain-->/u);
    assert.equal(await $('[role="status"]').getAttribute('data-visible'), 'false');

    let observedDraft = null;
    const canonicalSavedContent = savedContent.replace(/\r\n/gu, '\n');
    const savedLineEnding = savedContent.includes('\r\n') ? 'crlf' : 'lf';
    try {
      await browser.waitUntil(async () => {
        observedDraft = await editorDraft();
        return observedDraft?.filePath === documentPath
          && observedDraft?.content === canonicalSavedContent
          && observedDraft?.lineEnding === savedLineEnding;
      }, { timeout: 10_000, interval: 100, timeoutMsg: 'Saved document was not persisted as the editor draft' });
    } catch (error) {
      const draftContent = typeof observedDraft?.content === 'string' ? observedDraft.content : null;
      throw new Error(`Saved draft mismatch: ${JSON.stringify({
        draftPath: observedDraft?.filePath,
        expectedPath: documentPath,
        draftLength: draftContent?.length,
        savedLength: savedContent.length,
        draftLineEnding: observedDraft?.lineEnding,
        savedLineEnding,
        draftCrlfCount: draftContent?.match(/\r\n/gu)?.length ?? 0,
        savedCrlfCount: savedContent.match(/\r\n/gu)?.length ?? 0,
        normalizedContentEqual: draftContent?.replace(/\r\n/gu, '\n') === savedContent.replace(/\r\n/gu, '\n'),
      })}`, { cause: error });
    }

    const restored = await verifyToolbarRoundTrip(fitted, savedContent);
    const afterCode = await verifyCodeHighlighting(restored);
    const afterRatio = await verifyPaperRatio(afterCode);
    await verifyHierarchicalCompletion(afterRatio, savedContent);

    const cleanExternalContent = `${savedContent}\nexternal-clean-marker\n`;
    writeFileSync(documentPath, cleanExternalContent, 'utf8');
    await waitForDom('Saved document did not reload an external edit', () => document.querySelector('[aria-label="Markdown エディター"]')?.textContent?.includes('external-clean-marker'));
    await waitForState('External reload marked the saved document dirty', (state) => state.dirty === false);

    await editAtDocumentStart('LOCAL-');
    await waitForState('Local edit before external conflict was not dirty', (state) => state.dirty === true);
    const discardedDiskContent = `${cleanExternalContent}\nexternal-discard-marker\n`;
    writeFileSync(documentPath, discardedDiskContent, 'utf8');
    await $('.external-file-conflict-dialog[role="alertdialog"]').waitForDisplayed();
    await $('.external-file-conflict-dialog__discard').click();
    await waitForDom('Discard did not load the external document', () => {
      const content = document.querySelector('[aria-label="Markdown エディター"]')?.textContent ?? '';
      return content.includes('external-discard-marker') && !content.includes('LOCAL-');
    });
    await waitForState('Discard did not clear dirty state', (state) => state.dirty === false);

    await editAtDocumentStart('OVERWRITE-');
    await waitForState('Local edit before overwrite was not dirty', (state) => state.dirty === true);
    writeFileSync(documentPath, `${discardedDiskContent}\nexternal-overwrite-marker\n`, 'utf8');
    await $('.external-file-conflict-dialog[role="alertdialog"]').waitForDisplayed();
    await $('.external-file-conflict-dialog__overwrite').click();
    await waitForState('Confirmed overwrite did not save the local document', (state) => state.dirty === false);
    assert.match(readFileSync(documentPath, 'utf8'), /OVERWRITE-/u);
    assert.doesNotMatch(readFileSync(documentPath, 'utf8'), /external-overwrite-marker/u);

    await browser.keys([Key.Ctrl, 'n']);
    const closed = await waitForState('UI did not close the saved document', (state) => state.activeDocument === null && state.dirty === false);
    assert.notEqual(closed.sessionId, opened.sessionId, 'New document reused the saved Rust session');
    await browser.keys([Key.Ctrl, Key.Shift, 'b']);
    const menu = await $('[role="dialog"][aria-label="メニュー"]');
    await menu.waitForDisplayed();
    await menu.$('span=履歴').click();
    await $('.template-dialog [data-library-tab="recent"][aria-pressed="true"]').waitForDisplayed();
    const search = await $('.library-files input[type="search"]');
    await search.setValue('DOCUMENT.MD');
    await waitForDom('Recent search did not match the saved file', () =>
      document.querySelector('.library-files .template-list button')?.title.endsWith('document.md'));
    const savedFile = await $('.library-files .template-list button');
    assert.equal(await savedFile.getAttribute('title'), documentPath);
    await savedFile.click();
    await waitForDom('Recent document did not render', () =>
      document.querySelector('.library-files .template-preview .markdown-body')?.textContent.includes('OVERWRITE-'));
    assert.equal((await waitForState('Preview changed the editor', state => state.sessionId === closed.sessionId)).activeDocument, null);
    await $('.library-file-actions button.primary').click();
    const reopened = await waitForState('Reopened Tauri session did not reopen saved file', (state) => state.activeDocument === documentPath && state.dirty === false);
    assert.notEqual(reopened.sessionId, closed.sessionId, 'Reopen did not create a Rust document session');
    assert.match(await editorText(), /first!/u);
    await verifyHandbook(reopened);
    await verifyListAndTableReload();

    renameSync(workspaceDir, join(process.env.KMARK_E2E_RUN_ROOT, 'unavailable'));
    await editAtDocumentStart('?');
    await waitForState('Final edit did not reach Rust before failure test', (state) => state.dirty === true);
    await browser.keys([Key.Ctrl, 's']);
    await $('[role="alert"]').waitForDisplayed();
    assert.match(await $('[role="alert"]').getText(), /保存|失敗|write|read markdown document/u);
    assert.equal((await diagnostic()).dirty, true, 'Failed Rust save cleared the dirty state');
  });
});
