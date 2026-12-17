export function AdminSectionFallback() {
  return (
    <div className="space-y-3" aria-busy="true" aria-live="polite">
      <div className="bg-muted h-7 w-44 animate-pulse rounded-md" />
      <div className="bg-muted h-4 w-72 max-w-full animate-pulse rounded-md" />
      <div className="bg-muted h-36 animate-pulse rounded-xl" />
      <div className="bg-muted h-36 animate-pulse rounded-xl" />
    </div>
  );
}
