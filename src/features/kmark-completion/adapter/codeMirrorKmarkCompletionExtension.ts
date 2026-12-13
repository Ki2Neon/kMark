import {
  acceptCompletion, autocompletion, closeCompletion, completionKeymap, completionStatus,
  hasNextSnippetField, hasPrevSnippetField, startCompletion,
} from "@codemirror/autocomplete";
import { Prec, Transaction, type Extension } from "@codemirror/state";
import { keymap, ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";
import { kmarkDirectiveAt } from "../../../domain/kmarkScopeSyntax";
import { codeContext } from "../../code/regions";
import { canReopenCode, completeCode } from "../../code/completion";
import {
  completionMarkdown, createCodeMirrorKmarkCompletionSource, type CodeMirrorKmarkCompletionSourceOptions,
} from "./codeMirrorKmarkCompletionSource";

const CARET_IDLE_MS = 200;
const EDIT_IDLE_MS = 100;
// CodeMirror 6 starts an explicit query 50 ms after startCompletion.
// Include that interval in the caret and backspace debounce budgets.
const EXPLICIT_QUERY_DELAY_MS = 50;

function insideKmark(view: EditorView) {
  const { doc, selection } = view.state;
  return !codeContext(view.state, selection.main.head) && kmarkDirectiveAt(completionMarkdown(doc), selection.main.head) !== null;
}

/**
 * CodeMirror normally closes completion on cursor moves and may reuse a
 * previous query's explicit flag after a keystroke. Track the current intent
 * per view so a click offers replacements while typing filters candidates.
 */
class KmarkCompletionIntent {
  private timer: number | null = null;
  private composing = false;
  private dismissed = false;
  private destroyed = false;
  typing = false;
  navigated = false;
  automatic = false;

  constructor(private readonly view: EditorView) {}

  get blocked() {
    const { selection, readOnly } = this.view.state;
    return this.destroyed || this.dismissed || this.composing || this.view.composing || readOnly
      || selection.ranges.length !== 1 || !selection.main.empty;
  }

  private cancel() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(typing: boolean) {
    this.cancel();
    this.dismissed = false;
    this.navigated = false;
    this.typing = typing;
    this.automatic = true;
    if (this.blocked) return;
    this.timer = window.setTimeout(() => {
      this.timer = null;
      const { view } = this;
      if (this.blocked || !view.hasFocus || completionStatus(view.state) !== null
          || hasNextSnippetField(view.state) || hasPrevSnippetField(view.state)
          || (!insideKmark(view) && !canReopenCode(view.state, view.state.selection.main.head, typing))) return;
      startCompletion(view);
    }, (typing ? EDIT_IDLE_MS : CARET_IDLE_MS) - EXPLICIT_QUERY_DELAY_MS);
  }

  update(update: ViewUpdate) {
    if (!update.view.hasFocus) {
      this.cancel();
      this.navigated = false;
      return;
    }
    if (update.docChanged) {
      this.cancel();
      this.navigated = false;
      this.dismissed = false;
      this.automatic = false;
      this.typing = update.transactions.some(tr => tr.isUserEvent("input.type") || tr.isUserEvent("delete"));
      // CodeMirror re-queries typing natively, but does not always re-query
      // delete/backspace when the previous token had no matching result.
      if (update.transactions.some(tr => tr.isUserEvent("delete") && !tr.annotation(Transaction.remote))) {
        this.schedule(true);
      }
    } else if (update.selectionSet && !update.state.selection.eq(update.startState.selection)) {
      this.schedule(false);
    }
  }

  click() {
    // A second click at exactly the same position has no selection change.
    if (!this.composing && !this.view.composing) this.schedule(false);
  }

  request() {
    this.cancel();
    this.dismissed = false;
    this.navigated = false;
    this.typing = false;
    this.automatic = false;
    return !this.blocked && startCompletion(this.view);
  }

  dismiss() {
    const waiting = this.timer !== null;
    this.cancel();
    this.dismissed = true;
    this.navigated = false;
    return closeCompletion(this.view) || (waiting && insideKmark(this.view));
  }

  startComposition() {
    this.composing = true;
    this.cancel();
    queueMicrotask(() => {
      if (!this.destroyed && this.composing) closeCompletion(this.view);
    });
  }

  endComposition() {
    this.composing = false;
    // Browsers differ in whether the final edit arrives before compositionend.
    queueMicrotask(() => {
      if (!this.destroyed) this.schedule(true);
    });
  }

  destroy() {
    this.destroyed = true;
    this.cancel();
  }
}

const intentPlugin = ViewPlugin.fromClass(KmarkCompletionIntent, {
  eventObservers: {
    click() { this.click(); },
    compositionstart() { this.startComposition(); },
    compositionend() { this.endComposition(); },
  },
});

export function requestKmarkCompletion(view: EditorView): boolean {
  return view.plugin(intentPlugin)?.request() ?? startCompletion(view);
}

function completionKeys(managedShortcuts: boolean) {
  return Prec.highest(keymap.of([
  ...completionKeymap.filter(binding => !managedShortcuts || binding.run !== startCompletion).map(binding => {
    if (binding.run === startCompletion) return { ...binding, run: requestKmarkCompletion };
    if (binding.key === "Escape") return {
      ...binding, run: (view: EditorView) => view.plugin(intentPlugin)?.dismiss() ?? false,
    };
    if (binding.key === "Enter") return {
      ...binding,
      run(view: EditorView) {
        if (!completionStatus(view.state)) return false;
        const intent = view.plugin(intentPlugin);
        if (codeContext(view.state, view.state.selection.main.head)?.part === "info"
            && !intent?.navigated && (intent?.typing || intent?.automatic)) {
          closeCompletion(view);
          return false;
        }
        if (view.plugin(intentPlugin)?.navigated || !insideKmark(view)) return acceptCompletion(view);
        // Fall through to the normal kMark newline/indent command.
        closeCompletion(view);
        return false;
      },
    };
    return {
      ...binding,
      run(view: EditorView) {
        if (!binding.run?.(view)) return false;
        const intent = view.plugin(intentPlugin);
        if (intent) intent.navigated = true;
        return true;
      },
    };
  }),
  { key: "Tab", run: acceptCompletion },
  ]));
}

export function createCodeMirrorKmarkCompletionExtension(
  options: CodeMirrorKmarkCompletionSourceOptions & { managedShortcuts?: boolean } = {},
): Extension {
  const source = createCodeMirrorKmarkCompletionSource(options);
  return [
    intentPlugin,
    autocompletion({
      defaultKeymap: false,
      interactionDelay: 0,
      activateOnTyping: true,
      activateOnTypingDelay: EDIT_IDLE_MS,
      override: [async context => {
        const intent = context.view?.plugin(intentPlugin);
        const blocked = () => intent?.blocked || context.view?.hasFocus === false;
        if (blocked()) return null;
        const region = codeContext(context.state, context.pos);
        const explicit = context.explicit && !intent?.typing && (!region || !intent?.automatic);
        if (region && !explicit && (hasNextSnippetField(context.state) || hasPrevSnippetField(context.state))) return null;
        const result = region ? await completeCode(context, region, explicit) : await source(context, explicit);
        // A font or path lookup can finish after focus left this editor.
        return blocked() ? null : result;
      }],
    }),
    completionKeys(options.managedShortcuts ?? false),
  ];
}
