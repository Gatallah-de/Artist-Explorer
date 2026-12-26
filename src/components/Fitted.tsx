// A large title that always fits its column.
// Used by most pages for their name.

/** A large title that gets smaller if its longest word wouldn't fit the column. */
export default function Fitted({ children }: { children: string }) {
  const chars = Math.max(...children.split(/\s+/).map((word) => word.length));
  return <span className="fitted" data-long={children.length > 50 || undefined} style={{ "--chars": chars } as React.CSSProperties}>{children}</span>;
}
