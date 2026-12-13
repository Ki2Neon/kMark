import type { HelpTopic } from "./types.ts";
import { startTopics } from "./guides/start.ts";
import { writingTopics } from "./guides/writing.ts";
import { codeTopics } from "./guides/code.ts";
import { documentsTopics } from "./guides/documents.ts";
import { formattingTopics } from "./guides/formatting.ts";
import { stylesTopics } from "./guides/styles.ts";
import { mediaTopics } from "./guides/media.ts";
import { paperTopics } from "./guides/paper.ts";
import { sharingTopics } from "./guides/sharing.ts";
import { recipesTopics } from "./guides/recipes.ts";
import { supportTopics } from "./guides/support.ts";

/** Chapter order is the initial reading order of the in-app manual. */
export const guideTopics: readonly HelpTopic[] = [
  ...startTopics,
  ...writingTopics,
  ...codeTopics,
  ...documentsTopics,
  ...formattingTopics,
  ...stylesTopics,
  ...mediaTopics,
  ...paperTopics,
  ...sharingTopics,
  ...recipesTopics,
  ...supportTopics,
];
