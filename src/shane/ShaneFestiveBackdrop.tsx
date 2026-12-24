/**
 * Cozy Home-Party Midnight Pine + Fairy Lights + Soft Snowfall Backdrop
 * Distinct from the Dec 24 CCCJB Church Castle theme — made exclusively for Christmas @ Shane Home.
 */
const FAIRY_BULB_COLORS = ['#fbbf24', '#fb7185', '#34d399', '#fde68a', '#f97316', '#38bdf8'];

export function ShaneFestiveBackdrop() {
  return (
    <div className="shane-backdrop" aria-hidden="true">
      {/* Warm living-room glowing orbs */}
      <div className="shane-orb shane-orb--amber" />
      <div className="shane-orb shane-orb--berry" />
      <div className="shane-orb shane-orb--pine" />

      {/* Festive String Lights Garland along top edge */}
      <div className="shane-garland">
        <svg viewBox="0 0 1200 72" preserveAspectRatio="none" className="shane-garland__wire">
          <path
            d="M0,14 Q150,52 300,18 T600,18 T900,18 T1200,14"
            fill="none"
            stroke="rgba(253, 230, 138, 0.36)"
            strokeWidth="2.2"
          />
        </svg>
        <div className="shane-bulbs">
          {Array.from({ length: 18 }).map((_, idx) => {
            const color = FAIRY_BULB_COLORS[idx % FAIRY_BULB_COLORS.length];
            const yDrop = idx % 2 === 0 ? 12 : 24;
            return (
              <span
                key={idx}
                className="shane-bulb"
                style={{
                  background: color,
                  boxShadow: `0 0 14px 3px ${color}`,
                  transform: `translateY(${yDrop}px)`,
                  animationDelay: `${(idx % 5) * 0.35}s`,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Gentle Snowflakes */}
      <div className="shane-snow" aria-hidden="true">
        {Array.from({ length: 16 }).map((_, i) => (
          <span
            key={i}
            className="shane-flake"
            style={{
              left: `${(i * 6.4 + 2) % 98}%`,
              animationDelay: `${(i * 0.7) % 7}s`,
              animationDuration: `${8 + (i % 5) * 2}s`,
              opacity: 0.25 + (i % 4) * 0.14,
              fontSize: `${10 + (i % 3) * 5}px`,
            }}
          >
            ✦
          </span>
        ))}
      </div>
    </div>
  );
}
