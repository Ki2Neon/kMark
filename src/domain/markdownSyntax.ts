import type { EditorPreferences, MarkdownSyntaxSetting } from "./editorPreferences";

/** Snapshot shared by the editor, preview worker, print and portable export. */
export type MarkdownSyntax = Pick<EditorPreferences, MarkdownSyntaxSetting> & {
  readonly dummyLanguage?: string;
};
