interface TitleScreenProps {
  hasSave: boolean;
  onStart: () => void;
  onContinue: () => void;
}

export function TitleScreen({ hasSave, onStart, onContinue }: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-8 py-8 sm:px-14">
      <div className="flex flex-1 items-center justify-end">
        <div className="flex max-w-md flex-col items-center text-center">
          {/* Custom SVG Nautical Devil Fruit Emblem */}
          <svg
            width="112"
            height="112"
            viewBox="0 0 120 120"
            className="mb-3"
            aria-hidden="true"
          >
            <path d="M22 98 L98 22" stroke="#0f172a" strokeWidth="14" strokeLinecap="round" />
            <path d="M22 98 L98 22" stroke="#e2e8f0" strokeWidth="7" strokeLinecap="round" />
            <path d="M98 98 L22 22" stroke="#0f172a" strokeWidth="14" strokeLinecap="round" />
            <path d="M98 98 L22 22" stroke="#facc15" strokeWidth="7" strokeLinecap="round" />
            <rect x="34" y="34" width="52" height="52" rx="14" fill="#f97316" stroke="#0f172a" strokeWidth="6" />
            <path
              d="M60 44 C70 44 74 55 68 64 C62 72 48 68 50 57 C52 50 59 50 61 55"
              fill="none"
              stroke="#fef08a"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path d="M60 34 Q63 20 73 20" fill="none" stroke="#14532d" strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="48" cy="24" rx="10" ry="6" transform="rotate(-24 48 24)" fill="#22c55e" stroke="#0f172a" strokeWidth="3.5" />
          </svg>

          <h1 className="font-display text-stroke-lg text-5xl font-extrabold leading-[0.95] tracking-tight text-amber-300 sm:text-6xl">
            BLOX SEAS 2D
          </h1>
          <p className="text-stroke-sm mt-2 text-lg font-bold text-white sm:text-xl">
            Đại Chiến Trái Ác Quỷ
          </p>

          <div className="pointer-events-auto mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="font-display cursor-pointer rounded-xl border-4 border-slate-900 bg-amber-400 px-8 py-3 text-2xl font-extrabold text-slate-950 shadow-[0_6px_0_#0f172a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-amber-300 active:translate-y-1 active:shadow-[0_2px_0_#0f172a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white whitespace-nowrap shrink-0"
            >
              Chơi Ngay
            </button>

            {hasSave && (
              <button
                type="button"
                onClick={onContinue}
                className="font-display cursor-pointer rounded-xl border-4 border-slate-900 bg-sky-500 px-6 py-3 text-2xl font-extrabold text-white shadow-[0_6px_0_#0f172a] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-sky-400 active:translate-y-1 active:shadow-[0_2px_0_#0f172a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white whitespace-nowrap shrink-0"
              >
                Tiếp Tục
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Single flat inline control hint line in bottom safe margin */}
      <p className="text-stroke-sm text-center text-sm font-bold text-white/95">
        WASD Di chuyển · Click Đánh · 1/2/3 Vũ khí · Z/X/C/V Chiêu Trái · J Haki · B Thuyền · M Chỉ số · E NPC
      </p>
    </div>
  );
}
