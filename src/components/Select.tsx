import type { ComponentProps } from "react";
import { Glass } from "glisse";
import {
  Select as SelectPrimitive,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Icon } from "./Icon.tsx";

/** One choice: Glisse's pop-up button, with ui-sdk's list under it instead of
 *  the system's, so the glass and the rows are the app's own. */
export function Select({
  items,
  value,
  onValueChange,
  size = "lg",
  disabled,
  ...trigger
}: {
  items: { value: string; label: string; disabled?: boolean }[];
  value?: string;
  onValueChange?: (value: string) => void;
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
} & Omit<
  ComponentProps<"button">,
  "value" | "onChange" | "children" | "type" | "disabled"
>) {
  return (
    <SelectPrimitive
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      disabled={disabled}
    >
      <Glass className="lg-select" data-size={size}>
        <SelectTrigger
          className="lg-select-trigger"
          disabled={disabled}
          data-lg-no-drag=""
          {...trigger}
        >
          <SelectValue />
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" />
          </svg>
        </SelectTrigger>
      </Glass>
      <SelectContent className="lg-select-list" align="start">
        <Glass className="lg-select-menu" data-lg-no-drag="">
          {items.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              disabled={item.disabled}
              className="lg-menu-item"
            >
              {item.label}
              <SelectItemIndicator className="lg-select-check">
                <Icon name="check" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </Glass>
      </SelectContent>
    </SelectPrimitive>
  );
}
