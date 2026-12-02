import { Progress } from "glisse";

/** A 0 to 100 bar. Its value is written beside it wherever it is used, so it reads as decoration. */
export function Bar({
  value,
  tone = "ok",
}: {
  value: number;
  tone?: "ok" | "warn" | "over" | "neutral";
}) {
  return (
    <Progress
      className={"bar " + tone}
      value={Math.max(0, Math.min(100, value))}
      max={100}
      aria-hidden="true"
    />
  );
}
