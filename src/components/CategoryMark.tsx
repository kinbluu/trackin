/** Two letters of a category, as the mark a transaction row leads with. */
export function CategoryMark({ label }: { label: string }) {
  const head = label.split(" ")[0];
  return (
    <span className="tx-icon" aria-hidden="true">
      {head.slice(0, 2)}
    </span>
  );
}
