"use client";

export default function Skeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 w-48 bg-white/20 rounded-lg" />
      <div className="h-24 w-32 bg-white/20 rounded-lg" />
      <div className="h-6 w-40 bg-white/20 rounded-lg" />
      <div className="flex gap-3 mt-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-32 w-24 bg-white/20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
