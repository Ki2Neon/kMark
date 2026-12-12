import { t, useUiLanguage } from "../../i18n";
import { memo } from "react";

type DirtyIndicatorProps = {
  readonly isDirty: boolean;
};

function DirtyIndicatorComponent({ isDirty }: DirtyIndicatorProps) {
  useUiLanguage();
  return (
    <span
      aria-atomic="true"
      className="editor-shell__dirty-indicator"
      data-visible={isDirty ? "true" : "false"}
      role="status"
    >
      <span className="visually-hidden">{isDirty ? t("未保存の変更あり") : t("保存済み")}</span>
    </span>
  );
}

export const DirtyIndicator = memo(DirtyIndicatorComponent);
