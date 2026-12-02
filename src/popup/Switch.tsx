import type { ReactElement } from "react";

interface SwitchProps {
  readonly checked: boolean;
  readonly disabled: boolean;
  // id of the text that names the switch
  readonly labelledBy: string;
  readonly onChange: (checked: boolean) => void;
}

export function Switch({ checked, disabled, labelledBy, onChange }: SwitchProps): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-default disabled:opacity-50 ${checked ? "bg-blue-500" : "bg-gray-300"}`}
    >
      <span
        className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-4.5" : "translate-x-0.5"}`}
      />
    </button>
  );
}
