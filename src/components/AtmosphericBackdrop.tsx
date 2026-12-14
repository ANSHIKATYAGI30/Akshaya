import { useId, useState } from 'react';

interface AtmosphericBackdropProps {
  variant?: 'landing' | 'console';
}

export function AtmosphericBackdrop({ variant = 'console' }: AtmosphericBackdropProps) {
  const [imgError, setImgError] = useState(false);
  const isLanding = variant === 'landing';
  const uid = useId().replace(/:/g, '');
  const patternId = `akshaya-wire-net-${uid}`;
  const glowCyanId = `akshaya-glow-cyan-${uid}`;
  const glowAmberId = `akshaya-glow-amber-${uid}`;

  return (
    <div
      className="fixed inset-0 pointer-events-none select-none overflow-hidden z-0 bg-[#050505]"
      aria-hidden="true"
    >
      {/* Layer 2: Seamless repeating distributed network wire pattern */}
      <svg
        className={`absolute inset-0 w-full h-full ${
          isLanding ? 'opacity-100' : 'opacity-[0.86]'
        }`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <filter id={glowCyanId} x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="2.8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={glowAmberId} x="-120%" y="-120%" width="340%" height="340%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* 280x280 seamless tile: all edge-crossing coordinates align identically across boundaries */}
          <pattern
            id={patternId}
            width="280"
            height="280"
            patternUnits="userSpaceOnUse"
          >
            {/* Secondary steel-blue (#397B91) distributed routing trunks */}
            <path
              d="M 0 56 L 96 56 L 112 72 L 208 72 L 224 56 L 280 56"
              fill="none"
              stroke="#397B91"
              strokeWidth="1.1"
              strokeOpacity="0.28"
            />
            <path
              d="M 48 0 L 48 104 L 76 132 L 76 204 L 48 236 L 48 280"
              fill="none"
              stroke="#397B91"
              strokeWidth="1.1"
              strokeOpacity="0.26"
            />
            <path
              d="M 224 0 L 224 56 L 248 80 L 248 192 L 224 216 L 224 280"
              fill="none"
              stroke="#397B91"
              strokeWidth="1.05"
              strokeOpacity="0.26"
            />
            <path
              d="M 0 236 L 104 236 C 128 236, 136 212, 160 212 L 184 212 L 224 216 L 248 236 L 280 236"
              fill="none"
              stroke="#397B91"
              strokeWidth="1.05"
              strokeOpacity="0.24"
            />
            <path
              d="M 76 176 L 128 176"
              fill="none"
              stroke="#397B91"
              strokeWidth="1"
              strokeOpacity="0.26"
            />

            {/* Primary electric cyan (#00D9FF) interconnected network pathways */}
            <path
              d="M 0 148 L 64 148 C 92 148, 100 116, 128 116 L 184 116 L 212 148 L 280 148"
              fill="none"
              stroke="#00D9FF"
              strokeWidth="1.25"
              strokeOpacity="0.38"
            />
            <path
              d="M 128 0 L 128 176 Q 128 196 148 196 L 168 196 L 184 212 L 184 252 C 184 268, 128 260, 128 280"
              fill="none"
              stroke="#00D9FF"
              strokeWidth="1.2"
              strokeOpacity="0.34"
            />
            <path
              d="M 184 116 C 208 116, 224 92, 224 68 L 224 56"
              fill="none"
              stroke="#00D9FF"
              strokeWidth="1.1"
              strokeOpacity="0.30"
            />

            {/* Amber (#FFB000) highlighted compute & branch connections */}
            <path
              d="M 48 104 L 92 104 Q 108 104 116 116 L 128 116"
              fill="none"
              stroke="#FFB000"
              strokeWidth="1.15"
              strokeOpacity="0.34"
            />
            <path
              d="M 184 116 L 184 164 L 212 192 L 248 192"
              fill="none"
              stroke="#FFB000"
              strokeWidth="1.15"
              strokeOpacity="0.32"
            />

            {/* Steel-blue junction points */}
            <circle cx="48" cy="56" r="2.6" fill="#0B1116" stroke="#397B91" strokeWidth="1.2" strokeOpacity="0.48" />
            <circle cx="48" cy="104" r="2.4" fill="#0B1116" stroke="#397B91" strokeWidth="1.2" strokeOpacity="0.48" />
            <circle cx="48" cy="236" r="2.6" fill="#0B1116" stroke="#397B91" strokeWidth="1.2" strokeOpacity="0.48" />
            <circle cx="76" cy="176" r="2.3" fill="#397B91" fillOpacity="0.46" />
            <circle cx="224" cy="216" r="2.4" fill="#0B1116" stroke="#397B91" strokeWidth="1.2" strokeOpacity="0.46" />
            <circle cx="248" cy="192" r="2.5" fill="#0B1116" stroke="#397B91" strokeWidth="1.2" strokeOpacity="0.48" />

            {/* Cyan junction points & active glowing hubs */}
            <circle cx="128" cy="116" r="7.5" fill="none" stroke="#00D9FF" strokeWidth="0.9" strokeOpacity="0.28" />
            <circle
              cx="128"
              cy="116"
              r="3.4"
              fill="#00D9FF"
              fillOpacity="0.58"
              filter={`url(#${glowCyanId})`}
            />
            <circle cx="128" cy="176" r="2.6" fill="#050505" stroke="#00D9FF" strokeWidth="1.3" strokeOpacity="0.52" />
            <circle cx="212" cy="148" r="2.6" fill="#00D9FF" fillOpacity="0.5" />
            <circle cx="184" cy="212" r="2.5" fill="#050505" stroke="#00D9FF" strokeWidth="1.25" strokeOpacity="0.48" />
            <circle cx="224" cy="56" r="2.8" fill="#00D9FF" fillOpacity="0.48" />

            {/* Amber highlighted junction nodes */}
            <circle cx="184" cy="116" r="7" fill="none" stroke="#FFB000" strokeWidth="0.9" strokeOpacity="0.26" />
            <circle
              cx="184"
              cy="116"
              r="3.2"
              fill="#FFB000"
              fillOpacity="0.56"
              filter={`url(#${glowAmberId})`}
            />
            <circle cx="92" cy="104" r="2.4" fill="#050505" stroke="#FFB000" strokeWidth="1.25" strokeOpacity="0.5" />
            <circle cx="212" cy="192" r="2.5" fill="#FFB000" fillOpacity="0.48" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>

      {/* Layer 3: Existing AKSHAYA server/network image blended atmospherically */}
      {!imgError && (
        <img
          src="/src/assets/images/hero_distributed_mesh_1797252672945.jpg"
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`relative w-full h-full object-cover mix-blend-screen transition-opacity duration-500 ${
            isLanding
              ? 'opacity-[0.16] object-[58%_26%] scale-[1.02]'
              : 'opacity-[0.11] object-[75%_38%] scale-[1.04]'
          }`}
        />
      )}

      {/* Layer 4: Light dark translucent overlay that preserves wire contrast and foreground legibility */}
      <div
        className="absolute inset-0"
        style={{
          background: isLanding
            ? 'radial-gradient(ellipse 85% 70% at 55% 32%, rgba(5,5,5,0.06) 0%, rgba(5,5,5,0.34) 72%, rgba(5,5,5,0.62) 100%), linear-gradient(180deg, rgba(5,5,5,0.22) 0%, rgba(5,5,5,0.32) 55%, rgba(5,5,5,0.58) 100%)'
            : 'radial-gradient(ellipse 90% 80% at 68% 35%, rgba(5,5,5,0.12) 0%, rgba(5,5,5,0.42) 74%, rgba(5,5,5,0.68) 100%), linear-gradient(180deg, rgba(5,5,5,0.32) 0%, rgba(5,5,5,0.45) 65%, rgba(5,5,5,0.65) 100%)',
        }}
      />
    </div>
  );
}
