import { ReactNode } from "react";
import { BottomNav } from "./bottom-nav";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col w-full max-w-md mx-auto bg-background relative shadow-2xl min-h-0"
         style={{ height: '100dvh', overflow: 'hidden' }}>
      <main className="flex-1 min-h-0 overflow-hidden relative">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
