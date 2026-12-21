import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { defaultPresenterPreferences } from "../../adapters/browser/presenterDock";
import type {
  PresenterHighlightShapePayload, PresenterLaserModePayload, PresenterMouseActionPayload,
  PresenterMouseBindingsPayload, PresenterPreferencesPayload,
} from "../../contracts/generated";
import { t } from "../../i18n";
import "./presenterEffects.css";

export const settingsLabels = {
  highlight: "ズーム・ハイライト設定…",
  laser: "レーザーポインター設定…",
  bindings: "マウス操作設定…",
} as const;
export type SettingsKind = keyof typeof settingsLabels;

const fields = {
  durationMs: { label: "ズーム時間", min: 0, max: 2000, unit: "ms" },
  darkness: { label: "周囲の暗さ", min: 0, max: 100, unit: "%" },
  margin: { label: "周囲を映す割合", min: 0, max: 80, unit: "%" },
  size: { label: "直径", min: 4, max: 64, unit: "px" },
};
type NumericField = keyof typeof fields;

function valid(name: NumericField, value: number) {
  return Number.isInteger(value) && value >= fields[name].min && value <= fields[name].max;
}

function NumericSetting({ name, value, change }: {
  name: NumericField; value: number; change: (value: number) => void;
}) {
  const id = useId();
  const { label, min, max, unit } = fields[name];
  return <div className="presenter-setting-row">
    <label htmlFor={id}>{t(label)}</label>
    <div className="presenter-setting-number">
      <input type="range" aria-label={t(label)} min={min} max={max} value={Number.isFinite(value) ? value : min}
        onChange={event => change(event.currentTarget.valueAsNumber)} />
      <input type="number" id={id} name={name} min={min} max={max} required value={Number.isFinite(value) ? value : ""}
        aria-invalid={!valid(name, value)} onChange={event => change(event.currentTarget.valueAsNumber)} />
      <span>{unit}</span>
    </div>
  </div>;
}

const buttons = ["left", "middle", "right"] as const;
const buttonLabels = { left: "左ボタン", middle: "中ボタン", right: "右ボタン" };
const actionLabels = { interact: "通常インタラクション", laser: "レーザーポインター", select: "範囲選択" };

function MouseSettings({ bindings, change }: {
  bindings: PresenterMouseBindingsPayload; change: (bindings: PresenterMouseBindingsPayload) => void;
}) {
  function swap(button: keyof PresenterMouseBindingsPayload, action: PresenterMouseActionPayload) {
    const other = buttons.find(key => bindings[key] === action);
    if (other && other !== button) change({ ...bindings, [button]: action, [other]: bindings[button] });
  }
  return <>
    {buttons.map(key => <label key={key} className="presenter-setting-row">
      {t(buttonLabels[key])}
      <select name={key} value={bindings[key]} onChange={event => swap(key, event.currentTarget.value as PresenterMouseActionPayload)}>
        {Object.entries(actionLabels).map(([action, label]) => <option value={action} key={action}>{t(label)}</option>)}
      </select>
    </label>)}
    <p>{t("割り当て済みの操作を選ぶと、ボタンの割り当てが入れ替わります。")}</p>
  </>;
}

const highlightFields = ["durationMs", "darkness", "margin"] as const;

/** A modal edits one preference group. Discard the entire draft on cancel or Escape. */
export function PresenterSettings({ kind, preferences, update, close }: {
  kind: SettingsKind;
  preferences: PresenterPreferencesPayload;
  update: (patch: Partial<PresenterPreferencesPayload>) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [highlight, setHighlight] = useState(preferences.highlight);
  const [laser, setLaser] = useState(preferences.laser);
  const [bindings, setBindings] = useState(preferences.bindings);
  const color = laser.color.replace(/^#?/, "#").toUpperCase();
  const colorValid = /^#[0-9A-F]{6}$/.test(color);
  const previewColor = colorValid ? color : preferences.laser.color;
  const previewSize = valid("size", laser.size) ? laser.size : preferences.laser.size;
  const canSave = kind === "highlight" ? highlightFields.every(name => valid(name, highlight[name]))
    : kind === "laser" ? colorValid && valid("size", laser.size) : true;

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const restore = () => {
    const defaults = defaultPresenterPreferences();
    setHighlight(defaults.highlight);
    setLaser(defaults.laser);
    setBindings(defaults.bindings);
  };

  return <dialog ref={ref} className="presenter-settings" data-settings={kind} aria-labelledby={titleId}
    onCancel={close} onKeyDown={event => {
      event.stopPropagation();
      if (event.key === "Escape" && !event.nativeEvent.isComposing) { event.preventDefault(); close(); }
    }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!canSave) return;
      if (kind === "laser") update({ laser: { ...laser, color } });
      else if (kind === "highlight") update({ highlight });
      else update({ bindings });
      close();
    }}>
      <h2 id={titleId}>{t(settingsLabels[kind]).replace(/…$/, "")}</h2>
      {kind === "highlight" && <>
        {highlightFields.map(name => <NumericSetting key={name} name={name} value={highlight[name]}
          change={value => setHighlight({ ...highlight, [name]: value })} />)}
        <label className="presenter-setting-row">
          {t("選択形状")}
          <select name="shape" value={highlight.shape}
            onChange={event => setHighlight({ ...highlight, shape: event.currentTarget.value as PresenterHighlightShapePayload })}>
            <option value="rectangle">{t("四角")}</option>
            <option value="circle">{t("円")}</option>
            <option value="ellipse">{t("楕円")}</option>
          </select>
        </label>
        <label className="presenter-motion-setting">
          <input type="checkbox" name="respectReducedMotion" checked={highlight.respectReducedMotion}
            onChange={event => setHighlight({ ...highlight, respectReducedMotion: event.currentTarget.checked })} />
          {t("OSの視覚効果軽減設定に従う")}
        </label>
      </>}
      {kind === "laser" && <>
        <div className="presenter-laser-preview" role="img" aria-label={t("プレビュー")}>
          <span className="presenter-laser-dot"
            style={{ "--laser-color": previewColor, "--laser-size": previewSize + "px" } as CSSProperties} />
        </div>
        <div className="presenter-setting-row">
          <span>{t("色")}</span>
          <div className="presenter-setting-color">
            <input type="color" value={previewColor} aria-label={t("色")}
              onChange={event => setLaser({ ...laser, color: event.currentTarget.value.toUpperCase() })} />
            <input type="text" name="color" aria-label="HEX" value={laser.color} autoComplete="off"
              spellCheck={false} aria-invalid={!colorValid} placeholder="#RRGGBB"
              onChange={event => setLaser({ ...laser, color: event.currentTarget.value })} />
          </div>
        </div>
        <NumericSetting name="size" value={laser.size} change={size => setLaser({ ...laser, size })} />
        <label className="presenter-setting-row">
          {t("点灯方法")}
          <select name="mode" value={laser.mode}
            onChange={event => setLaser({ ...laser, mode: event.currentTarget.value as PresenterLaserModePayload })}>
            <option value="hold">{t("押したときだけ")}</option>
            <option value="toggle">{t("押したときに切り替え")}</option>
          </select>
        </label>
      </>}
      {kind === "bindings" && <MouseSettings bindings={bindings} change={setBindings} />}
      <footer>
        <button type="button" onClick={restore}>{t("初期値に戻す")}</button>
        <button type="button" onClick={close}>{t("キャンセル")}</button>
        <button type="submit" disabled={!canSave}>{t("保存")}</button>
      </footer>
    </form>
  </dialog>;
}
