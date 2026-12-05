import { APP_NAME } from "@/lib/config";

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-display font-semibold ${className}`}>{APP_NAME}</span>;
}
