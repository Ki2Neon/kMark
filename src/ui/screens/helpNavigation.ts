import { HELP_TOPICS } from "../../features/help/catalog";
import type { HelpTopic } from "../../features/help/types";

/** Guides follow their reading order. Parameter subtrees are an alphabetical index. */
const topics = new Map(HELP_TOPICS.map(topic => [topic.id, topic]));
const children = new Map<string, HelpTopic[]>();
for (const topic of HELP_TOPICS) {
  const parent = topic.parent ?? "";
  const items = children.get(parent) ?? [];
  items.push(topic);
  children.set(parent, items);
}

export const homeTopic = topics.get("start") ?? HELP_TOPICS[0];

export function topicFor(id: string) {
  return topics.get(id);
}

export function childTopics(id: string): readonly HelpTopic[] {
  return children.get(id) ?? [];
}

export function topicPath(current: HelpTopic): HelpTopic[] {
  const path = [current];
  let next = current.parent;
  while (next) {
    const parent = topics.get(next);
    if (!parent || path.includes(parent)) break;
    path.unshift(parent);
    next = parent.parent;
  }
  return path;
}

for (const [id, items] of children) {
  const parent = topics.get(id);
  if (parent && topicPath(parent)[0].id === "reference") {
    items.sort((a, b) => a.title.en.localeCompare(b.title.en, "en", { numeric: true }));
  }
}

type Navigation = {
  readonly history: readonly HelpTopic[];
  readonly position: number;
  readonly expanded: ReadonlySet<string>;
};

export function initialNavigation(id: string): Navigation {
  const topic = topics.get(id) ?? homeTopic;
  return { history: [topic], position: 0, expanded: new Set(topicPath(topic).map(item => item.id)) };
}

export type HelpAction = { type: "open" | "toggle"; id: string } | { type: "move"; step: -1 | 1 };

export function navigate(state: Navigation, action: HelpAction): Navigation {
  const expanded = new Set(state.expanded);
  if (action.type === "toggle") {
    if (expanded.has(action.id)) expanded.delete(action.id);
    else expanded.add(action.id);
    return { ...state, expanded };
  }
  let { history, position } = state;
  if (action.type === "move") {
    position += action.step;
    if (!history[position]) return state;
  } else {
    const topic = topics.get(action.id) ?? homeTopic;
    if (topic !== history[position]) {
      history = [...history.slice(0, position + 1), topic];
      position++;
    }
  }
  for (const item of topicPath(history[position])) expanded.add(item.id);
  return { history, position, expanded };
}
