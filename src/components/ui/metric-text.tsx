// Apply only to formatted measurements. Labels, dates and move notation can also contain digits.
export function MetricText({ children, as: Tag = "span" }: { children: string; as?: "span" | "tspan" }) {
  return children.split(/(\d+(?:[.:/]\d+)*(?:s\b|%)?|—)/).map((part, index) =>
    index % 2 ? <Tag key={index} className="metric-value">{part}</Tag> : part,
  );
}
