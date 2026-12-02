import type { ComponentProps } from "react";
import {
  Field as FieldPrimitive,
  FieldLabel as LabelPrimitive,
} from "@ui-sdk/react/field";

/** A label and its control, wired by ui-sdk: the label's `for` and the
 *  control's `id` come from the field, so neither is typed twice. */
export function Field({
  className = "",
  ...props
}: ComponentProps<typeof FieldPrimitive>) {
  return <FieldPrimitive className={"field " + className} {...props} />;
}

export function FieldLabel({
  className = "",
  ...props
}: ComponentProps<typeof LabelPrimitive>) {
  return <LabelPrimitive className={"label " + className} {...props} />;
}
