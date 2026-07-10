// Ghosted Bangla akkhor watermark — used behind gradient hero/brand panels
// across the homepage and auth pages for consistent brand identity.
export default function GhostedAkkhor() {
  const letters = [
    { ch: 'অ', className: 'top-[-10%] left-[-4%] text-[16rem] md:text-[22rem] rotate-[-8deg]' },
    { ch: 'ক', className: 'bottom-[-16%] right-[4%] text-[14rem] md:text-[20rem] rotate-[6deg]' },
    { ch: 'শ', className: 'top-[12%] right-[-6%] text-[12rem] md:text-[16rem] rotate-[10deg]' },
    { ch: 'ব', className: 'bottom-[-8%] left-[18%] text-[10rem] md:text-[14rem] rotate-[-4deg] hidden md:block' },
  ];
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
      {letters.map((l) => (
        <span key={l.ch} className={`absolute font-black text-white/[0.07] leading-none ${l.className}`}>
          {l.ch}
        </span>
      ))}
    </div>
  );
}
