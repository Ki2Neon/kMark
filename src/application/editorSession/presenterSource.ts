import type { PresenterSource, PresenterSourceEvent } from "../../domain/presenter";
import type { EditorTransaction } from "./editorDocumentPort";

export type LineChanges = Extract<PresenterSourceEvent, { type: "shift" }>["changes"];
export type EditorTransactionListener = (
  transaction: EditorTransaction, readLineChanges?: () => LineChanges,
) => void;

/** Session-local projection feed. Keep position metadata outside the editor mutation DTO.
 * A batch may contain several transactions, or be retried before the first valid ACK. */
export class EditorPresenterSource implements PresenterSource {
  readonly sessionId: string;
  readonly #requestRender: () => void;
  readonly #listeners = new Set<(event: PresenterSourceEvent) => void>();
  readonly #lineChanges = new WeakMap<EditorTransaction, LineChanges>();

  constructor(sessionId: string, requestRender: () => void) {
    this.sessionId = sessionId;
    this.#requestRender = requestRender;
  }

  get active() {
    return this.#listeners.size > 0;
  }

  subscribe = (listener: (event: PresenterSourceEvent) => void) => {
    this.#listeners.add(listener);
    this.#requestRender();
    return () => {
      if (this.#listeners.delete(listener) && !this.active) this.#requestRender();
    };
  };

  publish(event: PresenterSourceEvent) {
    for (const listener of this.#listeners) {
      // A disconnected presenter must not turn a committed edit into a failed batch.
      try {
        listener(event);
      } catch (error) {
        console.error("Presenter notification failed", error);
      }
    }
  }

  track(transaction: EditorTransaction, readLineChanges?: () => LineChanges) {
    if (!this.active || !readLineChanges) return;
    const changes = readLineChanges();
    if (changes.length > 0) this.#lineChanges.set(transaction, changes);
  }

  acknowledge(revision: number, transactions: readonly EditorTransaction[]) {
    if (!this.active) return;
    const changes = transactions.flatMap(transaction => {
      const shifts = this.#lineChanges.get(transaction);
      this.#lineChanges.delete(transaction);
      return shifts ?? [];
    });
    if (changes.length > 0) this.publish({ type: "shift", revision, changes });
  }
}
