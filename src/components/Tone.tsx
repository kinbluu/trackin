export function Tone({ value, limit }: { value: number; limit: number }) {
  const ratio = limit > 0 ? value / limit : 0;
  if (ratio > 1) return <span className="pill over">lewat</span>;
  if (ratio >= 0.8) return <span className="pill warn">hampir penuh</span>;
  return <span className="pill ok">aman</span>;
}
