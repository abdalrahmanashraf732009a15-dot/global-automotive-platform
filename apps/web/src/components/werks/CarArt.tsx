/* Placeholder car illustration for the hero.
 *
 * It is drawn, not photographed: no licensed photo or 3D model exists for the
 * catalogue yet (Job 11 rule - an asset appears only when its licence is
 * recorded). The SVG is inline so it inherits the WERKS palette and needs no
 * network request. Replace it with the licensed render when the asset lands;
 * keep role="img" and the label so screen readers still get a description.
 */
export function CarArt({ label }: { label: string }) {
  return (
    <svg
      className="carsvg"
      viewBox="0 0 1200 400"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={label}
      focusable="false"
    >
      <defs>
        <linearGradient id="bodyg" x1="0" y1="0" x2="0.08" y2="1">
          <stop offset="0" stop-color="var(--car-hi)" />
          <stop offset="0.30" stop-color="var(--car-mid)" />
          <stop offset="0.72" stop-color="var(--car-mid2)" />
          <stop offset="1" stop-color="var(--car-lo)" />
        </linearGradient>
        <linearGradient id="glassg" x1="0.1" y1="0" x2="0.3" y2="1">
          <stop offset="0" stop-color="var(--glass-hi)" stop-opacity="0.55" />
          <stop offset="0.45" stop-color="var(--glass-mid)" stop-opacity="0.55" />
          <stop offset="1" stop-color="#0E0F11" stop-opacity="0.75" />
        </linearGradient>
        <linearGradient id="rimg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#fff" stop-opacity="0.04" />
          <stop offset="0.2" stop-color="#fff" stop-opacity="0.60" />
          <stop offset="0.5" stop-color="#fff" stop-opacity="0.22" />
          <stop offset="0.78" stop-color="#fff" stop-opacity="0.50" />
          <stop offset="1" stop-color="#fff" stop-opacity="0.04" />
        </linearGradient>
        <filter id="soft" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <clipPath id="bodyclip">
          <path d="M 32 302 C 20 290 18 268 26 250 C 34 232 48 220 66 214 L 82 208 C 132 190 220 170 320 160 C 380 154 420 148 442 144 L 600 56 C 606 50 616 46 628 46 L 700 46 C 712 46 720 50 726 56 L 890 140 C 906 150 926 154 950 156 C 1010 160 1080 162 1120 164 C 1150 166 1164 178 1170 198 C 1176 220 1172 260 1162 280 C 1156 294 1148 300 1140 302 L 1043 302 C 1043 251 1001 209 950 209 C 899 209 857 251 857 302 L 343 302 C 343 251 301 209 250 209 C 199 209 157 251 157 302 Z" />
        </clipPath>
      </defs>
      <path
        fill="url(#bodyg)"
        d="M 32 302 C 20 290 18 268 26 250 C 34 232 48 220 66 214 L 82 208 C 132 190 220 170 320 160 C 380 154 420 148 442 144 L 600 56 C 606 50 616 46 628 46 L 700 46 C 712 46 720 50 726 56 L 890 140 C 906 150 926 154 950 156 C 1010 160 1080 162 1120 164 C 1150 166 1164 178 1170 198 C 1176 220 1172 260 1162 280 C 1156 294 1148 300 1140 302 L 1043 302 C 1043 251 1001 209 950 209 C 899 209 857 251 857 302 L 343 302 C 343 251 301 209 250 209 C 199 209 157 251 157 302 Z"
      />
      <g clip-path="url(#bodyclip)">
        <ellipse cx="640" cy="70" rx="300" ry="34" fill="#fff" opacity="0.10" filter="url(#soft)" />
        <ellipse
          cx="700"
          cy="240"
          rx="380"
          ry="24"
          fill="#fff"
          opacity="0.05"
          filter="url(#soft)"
        />
        <rect
          x="0"
          y="272"
          width="1200"
          height="40"
          fill="#000"
          opacity="0.45"
          filter="url(#soft)"
        />
        <ellipse
          cx="1120"
          cy="212"
          rx="80"
          ry="120"
          fill="#000"
          opacity="0.35"
          filter="url(#soft)"
        />
        <ellipse cx="96" cy="200" rx="46" ry="9" fill="#fff" opacity="0.55" filter="url(#soft)" />
        <ellipse
          cx="1148"
          cy="176"
          rx="30"
          ry="7"
          fill="#FF6A3D"
          opacity="0.30"
          filter="url(#soft)"
        />
        <rect
          x="56"
          y="216"
          width="120"
          height="8"
          rx="4"
          fill="#000"
          opacity="0.45"
          filter="url(#soft)"
        />
      </g>
      <path fill="url(#glassg)" d="M 452 142 L 604 64 Q 610 58 620 58 L 700 58 L 872 138 Z" />
      <path
        fill="none"
        stroke="url(#rimg)"
        stroke-width="2.2"
        d="M 26 250 C 34 232 48 220 66 214 L 82 208 C 132 190 220 170 320 160 C 380 154 420 148 442 144 L 600 56 C 606 50 616 46 628 46 L 700 46 C 712 46 720 50 726 56 L 890 140 C 906 150 926 154 950 156 C 1010 160 1080 162 1120 164 C 1150 166 1164 178 1170 198"
      />
      <path
        fill="none"
        stroke="#fff"
        stroke-opacity="0.09"
        stroke-width="1.4"
        d="M 440 146 L 1120 166"
      />
      <path
        fill="none"
        stroke="#fff"
        stroke-opacity="0.14"
        stroke-width="1.2"
        d="M 620 148 L 620 296"
      />
      <path
        fill="none"
        stroke="#fff"
        stroke-opacity="0.10"
        stroke-width="1"
        d="M 760 60 L 760 140"
      />
      <rect x="700" y="176" width="46" height="7" rx="3.5" fill="#fff" fill-opacity="0.18" />
      <path d="M 470 130 q 26 -8 34 6 q -14 12 -34 6 z" fill="#fff" fill-opacity="0.20" />
      <g>
        <circle cx="250" cy="285" r="85" fill="var(--tyre)" />
        <circle
          cx="250"
          cy="285"
          r="85"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.13"
          stroke-width="1.6"
        />
        <circle cx="250" cy="285" r="55" fill="var(--rimdisc)" />
        <circle
          cx="250"
          cy="285"
          r="55"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.30"
          stroke-width="1.4"
        />
        <circle cx="250" cy="285" r="9" fill="#fff" fill-opacity="0.28" />
        <path
          d="M 250 230 A 55 55 0 0 1 305 285"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.22"
          stroke-width="2"
        />
      </g>
      <g>
        <circle cx="950" cy="285" r="85" fill="var(--tyre)" />
        <circle
          cx="950"
          cy="285"
          r="85"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.13"
          stroke-width="1.6"
        />
        <circle cx="950" cy="285" r="55" fill="var(--rimdisc)" />
        <circle
          cx="950"
          cy="285"
          r="55"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.30"
          stroke-width="1.4"
        />
        <circle cx="950" cy="285" r="9" fill="#fff" fill-opacity="0.28" />
        <path
          d="M 950 230 A 55 55 0 0 1 1005 285"
          fill="none"
          stroke="#fff"
          stroke-opacity="0.22"
          stroke-width="2"
        />
      </g>
    </svg>
  );
}
