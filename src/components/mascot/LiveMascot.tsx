'use client';

interface LiveMascotProps {
  state: 'idle' | 'connecting' | 'listening' | 'speaking' | 'paused' | 'panic';
  rmsLevel: number;
}

export function LiveMascot({ state, rmsLevel }: LiveMascotProps) {
  const pulseScale =
    state === 'speaking' || state === 'listening'
      ? 1 + Math.min(0.24, rmsLevel * 0.3)
      : state === 'panic'
        ? 1.15
        : 1;
  const mouthOpen =
    state === 'speaking' ? Math.max(4, Math.min(18, 4 + rmsLevel * 18)) : 0;

  return (
    <div className="relative flex items-center justify-center py-6 select-none">
      {/* Cincin denyut reaktif */}
      <div
        className={`absolute h-36 w-52 rounded-full transition-transform duration-100 motion-reduce:transition-none ${
          state === 'panic' ? 'animate-pulse' : ''
        }`}
        style={{
          transform: `scale(${pulseScale})`,
          background:
            state === 'panic'
              ? 'radial-gradient(circle, rgba(239,68,68,0.34) 0%, rgba(239,68,68,0) 70%)'
              : state === 'speaking'
                ? 'radial-gradient(circle, rgba(2,132,199,0.24) 0%, rgba(56,189,248,0) 70%)'
                : state === 'listening'
                  ? 'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(56,189,248,0) 70%)'
                  : 'radial-gradient(circle, rgba(56,189,248,0.14) 0%, rgba(56,189,248,0) 70%)',
        }}
      />

      {/* Wajah pill-face Sky Blue & White (berubah merah saat panic) */}
      <div
        className={`relative z-10 flex h-24 w-40 items-center justify-center rounded-full border-[6px] bg-white transition-all duration-150 motion-reduce:transition-none ${
          state === 'panic'
            ? 'border-red-500 shadow-[0_12px_28px_rgba(239,68,68,0.32)] animate-mascot-boop'
            : 'border-[#38BDF8] shadow-[0_12px_28px_rgba(2,132,199,0.14)]'
        } ${state === 'connecting' ? 'animate-pulse' : ''}`}
        style={{
          transform:
            state === 'speaking'
              ? `scale(${1 + Math.min(0.05, rmsLevel * 0.06)})`
              : 'scale(1)',
        }}
      >
        <svg
          width="96"
          height="52"
          viewBox="0 0 96 52"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {state === 'paused' ? (
            <>
              <path
                d="M18 22C21 26 27 26 30 22"
                stroke="#0F172A"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M66 22C69 26 75 26 78 22"
                stroke="#0F172A"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            </>
          ) : state === 'panic' ? (
            <>
              <circle cx="25" cy="21" r="9" fill="#0F172A" />
              <circle cx="22" cy="18" r="2.8" fill="#FFFFFF" />
              <circle cx="71" cy="21" r="9" fill="#0F172A" />
              <circle cx="68" cy="18" r="2.8" fill="#FFFFFF" />
            </>
          ) : (
            <>
              <rect
                x="18"
                y={state === 'listening' ? '10' : '11'}
                width="13"
                height={state === 'listening' ? '23' : '21'}
                rx="6.5"
                fill="#0F172A"
              />
              <circle cx="22.5" cy="16" r="2.2" fill="#FFFFFF" />
              <rect
                x="65"
                y={state === 'listening' ? '10' : '11'}
                width="13"
                height={state === 'listening' ? '23' : '21'}
                rx="6.5"
                fill="#0F172A"
              />
              <circle cx="69.5" cy="16" r="2.2" fill="#FFFFFF" />
            </>
          )}

          {state === 'panic' ? (
            <ellipse cx="48" cy="37" rx="7" ry="8.5" fill="#EF4444" />
          ) : state === 'speaking' ? (
            <rect
              x="40"
              y={32 - mouthOpen / 4}
              width="16"
              height={Math.max(8, mouthOpen)}
              rx="8"
              fill="#0F172A"
            />
          ) : state === 'paused' ? (
            <path
              d="M42 36H54"
              stroke="#0F172A"
              strokeWidth="4"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M39 34C42 40 54 40 57 34"
              stroke="#0F172A"
              strokeWidth="4.2"
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
