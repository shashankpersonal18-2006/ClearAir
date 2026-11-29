import { useState } from "react";
import { Wind } from "lucide-react";

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
}

export function SafeImage({
  src,
  alt,
  className = "",
  fallbackTitle = "Atmospheric View",
  fallbackSubtitle = "Environmental health visual",
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-teal-50/40 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800 text-slate-600 dark:text-slate-300 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Wind className="w-8 h-8 text-teal-700 dark:text-teal-400 mb-2" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{fallbackTitle}</p>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{fallbackSubtitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
