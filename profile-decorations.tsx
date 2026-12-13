import halloweenFrame1 from "@assets/halloween-frame-1-transparent.png";
import halloweenFrame2 from "@assets/halloween-frame-2-transparent.png";
import birthdayFrame from "@assets/birthday-frame-transparent.png";
import halloweenBadge from "@assets/IMG_20260916_222052_685_1789586501538.jpg";
import blockedBadge from "@assets/png-transparent-no-symbol-sign-stop-miscellaneous-template-tex_1789627338214.png";

const PROFILE_FRAMES: Record<string, string> = {
  "halloween-1": halloweenFrame1,
  "halloween-2": halloweenFrame2,
  "birthday-1": birthdayFrame,
};

export { blockedBadge, halloweenBadge };

export function BlockedAvatar({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center overflow-hidden rounded-full bg-white ${className}`}>
      <img src={blockedBadge} alt="Blocked" className="h-full w-full object-contain" />
    </div>
  );
}

export function AvatarFrameOverlay({
  avatarFrame,
  className = "pointer-events-none absolute inset-0 z-10 h-full w-full object-cover",
}: {
  avatarFrame?: string | null;
  className?: string;
}) {
  const source = avatarFrame ? PROFILE_FRAMES[avatarFrame] : undefined;
  if (!source) return null;
  const birthdayFrameActive = avatarFrame === "birthday-1";
  return (
    <img
      src={source}
      alt=""
      aria-hidden="true"
      className={`${className}${birthdayFrameActive ? " birthday-frame-glow" : ""}`}
      style={{
        filter: birthdayFrameActive
          ? "drop-shadow(0 0 3px rgba(255,205,86,.95)) drop-shadow(0 0 8px rgba(255,170,45,.42))"
          : "drop-shadow(0 0 1.5px rgba(255,255,255,.95)) drop-shadow(0 0 1px rgba(0,0,0,.9))",
      }}
    />
  );
}