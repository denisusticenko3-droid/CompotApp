import { useEffect, useState } from "react";

export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // Start leave animation at 4.4s, hide at 5s
    const leaveTimer = setTimeout(() => setLeaving(true), 4400);
    const doneTimer = setTimeout(() => onDone(), 5000);
    return () => { clearTimeout(leaveTimer); clearTimeout(doneTimer); };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#0d0c18] ${leaving ? "splash-leave" : ""}`}
    >
      {/* Glow orb */}
      <div className="absolute w-72 h-72 rounded-full bg-purple-600/20 blur-3xl" />
      <div className="absolute w-48 h-48 rounded-full bg-violet-500/15 blur-2xl translate-y-8" />

      {/* Logo */}
      <div className="relative z-10 flex flex-col items-center gap-5">
        <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-violet-600 to-purple-900 shadow-2xl flex items-center justify-center text-5xl select-none border border-white/10">
          🍹
        </div>
        <div className="text-center">
          <h1 className="text-4xl font-black tracking-tight text-white">Компот</h1>
          <p className="text-purple-300/80 text-sm mt-1 font-medium">Розмовний AI-помічник</p>
        </div>

        {/* Progress bar */}
        <div className="w-48 h-1 bg-white/10 rounded-full overflow-hidden mt-4">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-purple-400 rounded-full"
            style={{
              animation: "splash-progress 4.4s ease-out forwards",
            }}
          />
        </div>
      </div>

      <style>{`
        @keyframes splash-progress {
          from { width: 0%; }
          to   { width: 100%; }
        }
      `}</style>
    </div>
  );
}
