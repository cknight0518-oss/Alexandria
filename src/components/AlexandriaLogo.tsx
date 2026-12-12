"use client";

interface AlexandriaLogoProps {
  size?: number;
  className?: string;
}

/**
 * Crisp 8-bit pixel-art Lighthouse of Alexandria rising out of an open glowing book.
 */
export function AlexandriaLogo({
  size = 32,
  className = "",
}: AlexandriaLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
    >
      {/* Background & border frame */}
      <rect x="0" y="0" width="16" height="16" fill="#1A110C" />

      {/* Lighthouse Beacon Light Beams */}
      <rect x="2" y="2" width="3" height="1" fill="#F4C44E" opacity="0.45" />
      <rect x="11" y="2" width="3" height="1" fill="#F4C44E" opacity="0.45" />
      <rect x="4" y="3" width="2" height="1" fill="#FFF3B0" opacity="0.7" />
      <rect x="10" y="3" width="2" height="1" fill="#FFF3B0" opacity="0.7" />

      {/* Blazing Beacon Flame & Cupola */}
      <rect x="7" y="1" width="2" height="1" fill="#F4C44E" />
      <rect x="7" y="2" width="2" height="2" fill="#FFF8D6" />
      <rect x="6" y="3" width="1" height="1" fill="#F4C44E" />
      <rect x="9" y="3" width="1" height="1" fill="#F4C44E" />

      {/* Lighthouse Lantern Gallery */}
      <rect x="6" y="4" width="4" height="1" fill="#9C7828" />

      {/* Lighthouse Tapered Stone Tower */}
      <rect x="6" y="5" width="4" height="2" fill="#E8DCC4" />
      <rect x="7" y="5" width="2" height="1" fill="#2A1B12" />
      <rect x="6" y="7" width="4" height="1" fill="#C4B08B" />
      <rect x="5" y="8" width="6" height="2" fill="#DFD1B5" />
      <rect x="7" y="8" width="2" height="2" fill="#2A1B12" />
      <rect x="5" y="10" width="6" height="1" fill="#9C7828" />

      {/* Open Glowing Book at Base */}
      {/* Glowing golden pages */}
      <rect x="2" y="11" width="5" height="2" fill="#F5EBD6" />
      <rect x="9" y="11" width="5" height="2" fill="#F5EBD6" />
      <rect x="7" y="11" width="2" height="2" fill="#F4C44E" />
      <rect x="3" y="12" width="4" height="1" fill="#E2CFA8" />
      <rect x="9" y="12" width="4" height="1" fill="#E2CFA8" />

      {/* Leather book covers & spine */}
      <rect x="1" y="12" width="1" height="2" fill="#6E2120" />
      <rect x="14" y="12" width="1" height="2" fill="#6E2120" />
      <rect x="2" y="13" width="5" height="2" fill="#6E2120" />
      <rect x="9" y="13" width="5" height="2" fill="#6E2120" />
      <rect x="7" y="13" width="2" height="2" fill="#F4C44E" />
      <rect x="2" y="14" width="12" height="1" fill="#3E1212" />
    </svg>
  );
}
