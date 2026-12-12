/** The host binds the native value parser once per WASM runtime. This module
 * deliberately has no schema imports so preview workers do not load editor data.
 */
export type KmarkValueValidator = (name: string, decoded: string) => boolean;

export let coreValueValidator: KmarkValueValidator | undefined;

export function bindKmarkValueValidator(validator: KmarkValueValidator): void {
  coreValueValidator = validator;
}
