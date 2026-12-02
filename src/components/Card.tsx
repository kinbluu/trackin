import type { ReactNode } from "react";
import { Glass } from "glisse";

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <Glass className={"card " + className}>{children}</Glass>;
}
