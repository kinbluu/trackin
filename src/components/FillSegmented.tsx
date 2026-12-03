import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { SegmentedControl, type SegmentedControlProps } from "glisse";

/**
 * Glisse's segmented control sizes its tabs from `--lg-tab-width`, and its
 * thumb from the same number. Fill the row: measure the box, then give every
 * tab an equal slice of it. Percentages cannot do this, because the tabs and
 * the thumb resolve them against different boxes and the thumb drifts.
 */
export function FillSegmented({
  items,
  ...props
}: Omit<SegmentedControlProps, "style">) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The control's own 4px inset on each side is not room for a tab.
  const tab = width > 0 ? (width - 8) / items.length : undefined;
  const style = {
    width: "100%",
    ...(tab ? { "--lg-tab-width": `${tab}px` } : {}),
  } as CSSProperties;

  return (
    <div ref={box} style={{ width: "100%" }}>
      <SegmentedControl items={items} style={style} {...props} />
    </div>
  );
}
