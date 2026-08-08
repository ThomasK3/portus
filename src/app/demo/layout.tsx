import { type ReactNode } from "react";
import { DemoSidebar } from "@/components/DemoSidebar";

export default function DemoLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <DemoSidebar />
      <main className="min-w-0 flex-1 px-5 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
