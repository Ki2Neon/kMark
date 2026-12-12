import { createHelpIndex } from "../../wasm/kmarkWeb";
import { guideTopics } from "./guides";
import { referenceTopics } from "./reference";
import type { HelpLanguage, HelpTopic } from "./types";

export const HELP_TOPICS: readonly HelpTopic[] = [...guideTopics, ...referenceTopics];

export function exampleId(topicId: string, index: number): string {
  return topicId + ":" + index;
}

// The receiving editor only ever inserts examples from its own bundled version.
export function exampleText(id: string): string | undefined {
  const [key, index] = id.split(":");
  if (!/^\d+$/.test(index) || id !== exampleId(key, Number(index))) return;
  return HELP_TOPICS.find(t => t.id === key)?.examples?.[Number(index)]?.code;
}

let active: { language: HelpLanguage; index: ReturnType<typeof createHelpIndex> } | undefined;

export function searchHelp(query: string, language: HelpLanguage): readonly HelpTopic[] {
  if (!query.trim()) return HELP_TOPICS;
  if (active?.language !== language) {
    const rows = HELP_TOPICS.map(t => [
      t.title[language],
      [t.id, t.id.split(".").pop(), ...Object.values(t.title), ...t.keywords ?? []].join(" "),
      [t.body[language], ...t.examples?.flatMap(e => [e.code, e.result[language]]) ?? []].join("\n"),
    ]);
    active?.index.free();
    active = { language, index: createHelpIndex(JSON.stringify(rows)) };
  }
  return Array.from(active.index.find(query), i => HELP_TOPICS[i]);
}
