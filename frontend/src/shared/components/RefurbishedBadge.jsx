export default function RefurbishedBadge({ grade, className = "" }) {
  return (
    <span className={`refurbished-badge ${className}`.trim()}>
      REFURBISHED / RENEWED{grade ? ` · ${grade}` : ""}
    </span>
  );
}
