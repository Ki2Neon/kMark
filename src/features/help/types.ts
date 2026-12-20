export type HelpLanguage = "ja" | "en" | "zh" | "ko" | "vi";
export type LocalText = Readonly<Record<HelpLanguage, string>>;
export type HelpExample = {
  readonly code: string;
  readonly result: LocalText;
  readonly render?: boolean;
};
export type HelpTopic = {
  readonly id: string;
  readonly parent?: string;
  readonly title: LocalText;
  readonly body: LocalText;
  readonly keywords?: readonly string[];
  readonly examples?: readonly HelpExample[];
  readonly related?: readonly string[];
};
