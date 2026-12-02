import type { ComponentProps } from "react";
import { Glass } from "glisse";
import { Input as InputPrimitive } from "@ui-sdk/react/input";

type InputProps = Omit<ComponentProps<typeof InputPrimitive>, "size"> & {
  size?: "sm" | "md" | "lg";
};

/** Glisse's field glass around ui-sdk's input: the field takes the focus
 *  ring, and inside a `Field` the input takes the label's `for`. */
export function Input({ size, ...props }: InputProps) {
  return (
    <Glass className="lg-input" data-size={size} data-lg-no-drag="">
      <InputPrimitive {...props} />
    </Glass>
  );
}
