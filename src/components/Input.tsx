import type { ComponentProps } from "react";
import { Glass } from "glisse";
import { Input as InputPrimitive } from "@ui-sdk/react/input";

type InputProps = Omit<ComponentProps<typeof InputPrimitive>, "size"> & {
  size?: "sm" | "md" | "lg";
  /** A short unit or sign inside the field, e.g. "Rp". */
  prefix?: string;
};

/** Glisse's field glass around ui-sdk's input: the field takes the focus
 *  ring, and inside a `Field` the input takes the label's `for`. */
export function Input({ size, prefix, ...props }: InputProps) {
  return (
    <Glass className="lg-input" data-size={size} data-lg-no-drag="">
      {prefix ? <span className="input-prefix">{prefix}</span> : null}
      <InputPrimitive {...props} />
    </Glass>
  );
}
