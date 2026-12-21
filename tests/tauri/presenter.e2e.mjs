import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const markdown = join(process.env.KMARK_E2E_RUN_ROOT, 'presenter-workspace', 'document.md');
const projection = /^subwindow-projection-\d+$/u;
const preview = '.subwindow-shell .preview-section__standard-content';
const presenter = '[data-presenter-role="presenter"]';
const audience = '[data-presenter-role="audience"]';
const verticalDivider = '.presenter-dock__divider[aria-orientation="vertical"]';

async function snapshot() {
  return browser.executeAsync((done) => {
    window.__TAURI__.core.invoke('get_e2e_debug_snapshot').then(done, error => done({ error: String(error) }));
  });
}

// Send input to the selected WebView without focusing any native window.
async function press(...keys) {
  await browser.execute(strokes => {
    for (const stroke of strokes) {
      const init = typeof stroke === 'string' ? { key: stroke } : stroke;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    }
  }, keys);
}

async function switchToNewWindow(pattern, selector) {
  let handle;
  await browser.waitUntil(async () => {
    handle = (await browser.getWindowHandles()).find(label => pattern.test(label));
    return Boolean(handle);
  }, { timeoutMsg: 'Missing window ' + pattern });
  await browser.switchToWindow(handle);
  await $(selector).waitForExist();
  assert.equal((await snapshot()).windowVisible, false, 'E2E window should stay hidden: ' + handle);
  return handle;
}

async function waitForSlide(root, index, projecting, heading) {
  const selector = root + `[data-slide-index="${index}"][data-page-count="3"][data-projecting="${projecting}"]`;
  await browser.waitUntil(async () => browser.execute((target, expected) => {
    const panel = document.querySelector(target);
    return panel?.querySelector('.presenter-page-view h1')?.textContent.trim() === expected;
  }, selector, heading), { timeoutMsg: `Missing "${heading}" on ${selector}` });
}

async function timerMs() {
  const value = await $(presenter).getAttribute('data-timer-ms');
  assert.notEqual(value, null, 'The presenter did not expose elapsed time');
  return Number(value);
}

async function openPresenter() {
  await press({ key: 'b', ctrlKey: true, shiftKey: true });
  await $('[data-testid="open-presenter"]').waitForExist();
  await browser.execute(() => document.querySelector('[data-testid="open-presenter"]').click());
  const handle = await switchToNewWindow(/^presenter-/u, presenter);
  await waitForSlide(presenter, 0, false, 'Opening');
  return handle;
}

async function dividerPosition() {
  return Number(await $(verticalDivider).getAttribute('aria-valuenow'));
}

async function replaceLine(before, after) {
  const inserted = await browser.execute((source, replacement) => {
    const editor = document.querySelector('.cm-content');
    const line = [...editor.querySelectorAll('.cm-line')].find(row => row.textContent === source);
    if (!line) throw new Error('Missing source line ' + source);
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(line);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return document.execCommand('insertText', false, replacement);
  }, before, after);
  assert.equal(inserted, true, 'Could not edit ' + before + ' in WebView2');
}

async function waitForComment(expected) {
  await browser.waitUntil(() => browser.execute(text => {
    const panel = document.querySelector('[data-panel="comments"][aria-hidden="false"]');
    return panel?.textContent.trim() === text;
  }, expected), { timeoutMsg: 'Expected only this private comment in the active dock: ' + expected });
}

async function checkNoComments(selector) {
  // Check the markup too, so a hidden panel or an HTML comment cannot leak a cue.
  const html = await browser.execute(target => document.querySelector(target).innerHTML, selector);
  assert.doesNotMatch(html, /Private cue|data-panel="comments"/u);
}

// Synthetic pointer events keep the native mouse and WebView focus untouched.
async function pointer(button, ...events) {
  await browser.execute((key, types) => {
    const paper = document.querySelector('.presenter-current .preview-section__page-scale');
    const rect = paper.getBoundingClientRect();
    if (!rect.width || !rect.height) throw new Error('Current slide has not been measured');
    for (const type of types) {
      const offset = type === 'pointerdown' ? 0.35 : 0.65;
      paper.dispatchEvent(new PointerEvent(type, {
        pointerType: 'mouse', pointerId: 1, isPrimary: true, bubbles: true, cancelable: true,
        button: type === 'pointermove' ? -1 : key, buttons: type === 'pointerup' ? 0 : key === 1 ? 4 : 2,
        clientX: rect.left + rect.width * offset, clientY: rect.top + rect.height * offset,
      }));
    }
  }, button, events);
}

async function waitForEffect(root, attribute, active) {
  const flag = '[data-' + attribute + '="true"]';
  await $(root + (active ? flag : ':not(' + flag + ')')).waitForExist();
}

// Observe at the transition boundary. Polling after switching windows can
// miss the whole animation, especially with a hidden WebView2.
async function observeZoom() {
  await browser.execute(() => {
    const effects = document.querySelector('.presenter-effects');
    let zooms = 0;
    const observer = new MutationObserver(() => {
      const phase = effects.dataset.phase;
      if (phase !== 'zooming' && phase !== 'returning') return;
      if (phase === 'zooming') effects.dataset.zooms = String(++zooms);
      const page = effects.querySelector('.preview-section__page-scale');
      const timing = page.getAnimations()[0]?.effect?.getTiming();
      if (timing) effects.dataset[phase] = timing.duration + ' ' + timing.easing;
      if (phase === 'returning') observer.disconnect();
    });
    observer.observe(effects, { attributes: true, attributeFilter: ['data-phase'] });
  });
}

async function checkZoom(phase) {
  const timing = await $('.presenter-effects').getAttribute('data-' + phase);
  assert.equal(timing, '450 cubic-bezier(0.22, 1, 0.36, 1)', 'Missing default easing on ' + phase);
}

async function zoomGeometry() {
  return browser.execute(() => {
    const host = document.querySelector('.presenter-effects');
    const rect = selector => {
      const { left, top, width, height } = host.querySelector(selector).getBoundingClientRect();
      return { left, top, width, height };
    };
    return {
      page: rect('.preview-section__page-scale'), mask: rect('.presenter-selection'),
      phase: host.dataset.phase, zooms: Number(host.dataset.zooms),
    };
  });
}

async function checkPan(before) {
  // pointer() drags from 35% to 65% of the enlarged sheet. Each window
  // translates by that fraction of its own page, keeping the mask fixed.
  await browser.waitUntil(async () => {
    const { page } = await zoomGeometry();
    return Math.abs(page.left - before.page.left - before.page.width * .3) < 2
      && Math.abs(page.top - before.page.top - before.page.height * .3) < 2;
  }, { timeoutMsg: 'The paper did not follow the right drag' });
  const after = await zoomGeometry();
  assert.equal(after.phase, 'zoomed');
  assert.equal(after.zooms, 1, 'Panning restarted the zoom animation');
  for (const key of ['width', 'height']) {
    assert.ok(Math.abs(after.page[key] - before.page[key]) < .1, 'Pan changed the zoom level');
  }
  for (const key of ['left', 'top', 'width', 'height']) {
    assert.ok(Math.abs(after.mask[key] - before.mask[key]) < .1, 'Pan moved or resized the mask');
  }
}

describe('desktop presentation', () => {
  it('projects one slide, follows unsaved edits and keeps ordinary preview independent', async () => {
    const main = await browser.getWindowHandle();
    const original = readFileSync(markdown, 'utf8');
    await browser.waitUntil(async () => (await snapshot()).activeDocument === markdown,
      { timeoutMsg: 'Desktop did not open the presentation fixture' });
    const initial = await snapshot();
    assert.equal(initial.windowVisible, false);
    await $('.workspace-grid__panel--preview .preview-section__standard-content h1').waitForExist();
    await press('F2', 'w');
    const ordinary = await switchToNewWindow(/^subwindow-\d+$/u, preview + ' h1');
    await checkNoComments(preview);
    await browser.switchToWindow(main);
    await press('F8');
    await $('.workspace-grid--preview-hidden').waitForExist();
    const control = await openPresenter();
    await waitForComment('Private cue A');
    const initialPosition = await dividerPosition();
    await browser.execute(selector => {
      document.querySelector(selector).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    }, verticalDivider);
    await browser.waitUntil(async () => (await dividerPosition()) > initialPosition);
    const savedPosition = await dividerPosition();
    assert.ok(!(await browser.getWindowHandles()).some(label => projection.test(label)));
    await press('F5');
    const output = await switchToNewWindow(projection, audience);
    await waitForSlide(audience, 0, true, 'Opening');
    await observeZoom();
    await checkNoComments(audience);
    assert.equal(await $(presenter).isExisting(), false);
    assert.doesNotMatch(await $(audience).getText(), /Detail|Conclusion/u);

    await browser.switchToWindow(control);
    await waitForSlide(presenter, 0, true, 'Opening');
    assert.equal(await timerMs(), 0, 'Timer started on the cover');
    await press('ArrowRight');
    await waitForSlide(presenter, 1, true, 'Detail');
    await waitForComment('Private cue B');
    await browser.waitUntil(async () => (await timerMs()) > 0,
      { timeoutMsg: 'First page turn did not start the timer' });
    await observeZoom();
    await pointer(2, 'pointerdown', 'pointermove', 'pointerup');
    await waitForEffect(presenter, 'highlighted', true);
    await checkZoom('zooming');
    await press('ArrowLeft');
    await browser.switchToWindow(output);
    await waitForSlide(audience, 1, true, 'Detail');
    await waitForEffect(audience, 'highlighted', true);
    await checkZoom('zooming');
    await press('End');

    await browser.switchToWindow(control);
    await pointer(1, 'pointerdown', 'pointermove');
    await waitForEffect(presenter, 'laser-visible', true);
    await browser.switchToWindow(output);
    await waitForEffect(audience, 'laser-visible', true);
    await browser.switchToWindow(control);
    await pointer(1, 'pointerup');
    await waitForEffect(presenter, 'laser-visible', false);
    await browser.switchToWindow(output);
    await waitForEffect(audience, 'laser-visible', false);

    await $('.presenter-effects[data-phase="zoomed"]').waitForExist();
    const projected = await zoomGeometry();
    await browser.switchToWindow(control);
    await $('.presenter-effects[data-phase="zoomed"]').waitForExist();
    const local = await zoomGeometry();
    await pointer(2, 'pointerdown', 'pointermove', 'pointerup');
    await checkPan(local);
    await browser.switchToWindow(output);
    await checkPan(projected);

    await browser.switchToWindow(main);
    await replaceLine('<!-- Private cue B -->', '<!-- Private cue revised -->');
    await browser.switchToWindow(control);
    await waitForComment('Private cue revised');
    await waitForSlide(presenter, 1, true, 'Detail');
    await browser.switchToWindow(main);
    const noteRevision = (await snapshot()).documentRevision;
    assert.ok(noteRevision > initial.documentRevision);
    await replaceLine('# Detail', '# Detail updated');
    await browser.waitUntil(async () => {
      const state = await snapshot();
      return state.sessionId === initial.sessionId && state.dirty && state.documentRevision > noteRevision
        && state.lastOperationRevision === state.documentRevision && state.previewRevision === state.documentRevision;
    }, { timeoutMsg: 'The unsaved edit did not reach the Rust session and preview' });
    await browser.switchToWindow(output);
    await waitForSlide(audience, 1, true, 'Detail updated');
    await waitForEffect(audience, 'highlighted', true);
    await checkNoComments(audience);
    await browser.switchToWindow(control);
    await waitForSlide(presenter, 1, true, 'Detail updated');
    await waitForEffect(presenter, 'highlighted', true);
    await press('Escape');
    await waitForEffect(presenter, 'highlighted', false);
    await checkZoom('returning');
    await browser.switchToWindow(output);
    await waitForEffect(audience, 'highlighted', false);
    await checkZoom('returning');
    await waitForSlide(audience, 1, true, 'Detail updated');
    await browser.switchToWindow(control);
    await waitForSlide(presenter, 1, true, 'Detail updated');
    await press('End');
    await waitForSlide(presenter, 2, true, 'Conclusion');
    await browser.waitUntil(() => browser.execute(() => {
      const video = document.querySelector('.presenter-current video');
      return video?.readyState >= 3 && video.seekable.length && video.seekable.end(0) >= 0.4;
    }), { timeoutMsg: 'The bundled movie is not seekable in the presenter' });
    await browser.execute(() => {
      const video = document.querySelector('.presenter-current video');
      video.currentTime = 0.4;
      video.volume = 0.35;
      video.playbackRate = 0.75;
    });
    await browser.switchToWindow(output);
    await waitForSlide(audience, 2, true, 'Conclusion');
    await browser.waitUntil(() => browser.execute(() => {
      const video = document.querySelector('.presenter-projection video');
      return video && !video.controls && Math.abs(video.currentTime - 0.4) < 0.05
        && video.playbackRate === 0.75 && Math.abs(video.volume - 0.35) < 0.01;
    }), { timeoutMsg: 'Viewer did not receive native media channel updates' });
    await press('ArrowLeft');
    await browser.switchToWindow(control);
    await waitForSlide(presenter, 1, true, 'Detail updated');
    await press('Escape');
    await waitForSlide(presenter, 1, false, 'Detail updated');
    await browser.waitUntil(async () => !(await browser.getWindowHandles()).includes(output),
      { timeoutMsg: 'Escape did not close the projection' });
    const paused = await timerMs();
    assert.ok(paused > 0, 'Stopping projection lost the timer');

    await browser.switchToWindow(ordinary);
    await browser.waitUntil(async () => (await $(preview).getText()).includes('Detail updated'),
      { timeoutMsg: 'Ordinary preview stopped tracking the editor' });
    assert.ok((await $(preview).getText()).includes('Conclusion'));
    await checkNoComments(preview);
    assert.equal(await $(audience).isExisting(), false);
    await browser.switchToWindow(control);
    assert.equal(await timerMs(), paused, 'The timer kept running after projection stopped');
    await browser.closeWindow();
    await browser.switchToWindow(main);
    await browser.waitUntil(async () => !(await browser.getWindowHandles()).includes(control),
      { timeoutMsg: 'The presenter window did not close' });
    assert.ok((await browser.getWindowHandles()).includes(ordinary));
    assert.equal((await snapshot()).dirty, true);
    assert.equal(readFileSync(markdown, 'utf8'), original);

    await openPresenter();
    assert.equal(await dividerPosition(), savedPosition, 'Dock split was not restored');
    assert.equal(await timerMs(), 0, 'A fresh session must not restore elapsed time');
    await browser.closeWindow();
    await browser.switchToWindow(main);
  });
});
