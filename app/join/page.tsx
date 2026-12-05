import { Suspense } from "react";
import { Wordmark } from "@/components/ui/Wordmark";
import { JoinForm } from "./JoinForm";

// Student join page, opened from the QR code: /join?code=ABC123
export default function JoinPage() {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <header className="border-b border-rule px-4 py-3">
        <Wordmark className="text-[20px]" />
      </header>
      <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-8">
        <Suspense fallback={null}>
          <JoinForm />
        </Suspense>
      </main>
    </div>
  );
}
