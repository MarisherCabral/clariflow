const styles: Record<string, string> = {
  UPLOADED: "bg-sage text-navy", PROCESSING: "bg-blue-100 text-blue-900", NEEDS_REVIEW: "bg-amber-100 text-amber-900",
  APPROVED: "bg-lime text-navy", REJECTED: "bg-red-100 text-red-800", FAILED: "bg-red-100 text-red-800",
};

export default function Status({ value }: { value: string }) {
  const text = value.replace("_", " ").toLowerCase();
  return <span className={`inline-block shrink-0 rounded-full px-3 py-1 text-xs font-bold first-letter:uppercase ${styles[value] ?? "bg-sage"}`}>{text}</span>;
}
