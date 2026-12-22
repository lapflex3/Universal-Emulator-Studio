export function Watermark() {
  const label = 'RazifApps@Nasadef™';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[9999] pointer-events-none select-none overflow-hidden"
    >
      {/* Subtle repeating diagonal transparent watermark layer */}
      <div className="absolute -inset-[25%] grid grid-cols-3 md:grid-cols-4 gap-y-28 gap-x-10 -rotate-[22deg] opacity-[0.065] dark:opacity-[0.06] place-items-center">
        {Array.from({ length: 20 }).map((_, idx) => (
          <span
            key={idx}
            className="font-display font-semibold tracking-wider text-slate-900 dark:text-slate-100 text-lg md:text-xl whitespace-nowrap"
          >
            {label}
          </span>
        ))}
      </div>

      {/* Crisp subtle transparent corner mark */}
      <div className="fixed right-3 bottom-14 md:bottom-[58px] text-[11px] font-medium tracking-wide text-slate-900/35 dark:text-white/30">
        {label}
      </div>
    </div>
  );
}
