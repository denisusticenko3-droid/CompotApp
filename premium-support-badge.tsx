import premiumStars from "@assets/4a26d7ac-819c-476e-a2e8-2d2189302d41_1794808503370.jpeg";
import supporterStars from "@assets/StarsovBot___Купить_Звезды_Подарки_1794808481687.jpeg";

type BadgeKind = "premium" | "supporter";

export function PremiumSupportBadge({
  kind,
  sizeClass = "h-5 w-5",
}: {
  kind: BadgeKind;
  sizeClass?: string;
}) {
  const label = kind === "premium" ? "Premium" : "Supporter";

  return (
    <span
      className={`premium-support-badge ${sizeClass}`}
      role="img"
      aria-label={label}
      title={label}
      data-badge={kind}
    >
      <img
        src={kind === "premium" ? premiumStars : supporterStars}
        alt=""
        aria-hidden="true"
        className="h-full w-full rounded-full border border-white/50 object-cover"
      />
      <span className="premium-support-sparkle premium-support-sparkle-one" aria-hidden="true">✦</span>
      <span className="premium-support-sparkle premium-support-sparkle-two" aria-hidden="true">✧</span>
    </span>
  );
}
