import type { PizzaItem } from '../types';

export function PizzaBotanicalArt({
  motif,
  name,
}: {
  motif: PizzaItem['botanicalMotif'];
  name: string;
}) {
  return (
    <div
      className="w-full h-full bg-[#ECEAE3] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden"
      aria-label={name}
    >
      <svg
        viewBox="0 0 180 140"
        className="w-40 h-32 text-[#245C3B]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Honed stone plate outline */}
        <circle cx="90" cy="70" r="54" stroke="#C8C3B6" strokeWidth="1.5" fill="#F6F5F1" />
        <circle cx="90" cy="70" r="46" stroke="#245C3B" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="3 4" />

        {motif === 'spinach' && (
          <g stroke="#245C3B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M90 98 C90 78, 72 68, 74 48 C76 34, 90 30, 90 46 C90 30, 104 34, 106 48 C108 68, 90 78, 90 98 Z" fill="#E6EFE9" />
            <path d="M90 98 L90 48" />
            <path d="M90 74 L79 64" />
            <path d="M90 66 L101 56" />
            <circle cx="72" cy="82" r="5" fill="#FFFFFF" />
            <circle cx="110" cy="78" r="4" fill="#FFFFFF" />
          </g>
        )}

        {motif === 'zucchini' && (
          <g stroke="#245C3B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="78" cy="64" rx="18" ry="11" transform="rotate(-24 78 64)" fill="#E6EFE9" />
            <ellipse cx="102" cy="76" rx="18" ry="11" transform="rotate(18 102 76)" fill="#FFFFFF" />
            <path d="M68 92 C78 86, 98 86, 112 92" />
            <circle cx="90" cy="54" r="3" fill="#245C3B" />
          </g>
        )}

        {motif === 'arugula' && (
          <g stroke="#245C3B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M68 88 C74 72, 70 54, 86 42 C82 56, 94 52, 98 40 C102 56, 112 58, 106 72 C98 84, 84 88, 68 88 Z" fill="#E6EFE9" />
            <circle cx="106" cy="84" r="7" fill="#FFFFFF" />
            <path d="M102 84 C106 80, 110 80, 110 88" />
          </g>
        )}

        {motif === 'caper' && (
          <g stroke="#245C3B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="76" cy="64" r="10" fill="#E6EFE9" />
            <circle cx="104" cy="68" r="9" fill="#E6EFE9" />
            <circle cx="88" cy="84" r="6" fill="#245C3B" fillOpacity="0.2" />
            <path d="M72 64 C76 58, 80 58, 80 68" />
            <path d="M98 46 C104 48, 108 52, 106 58" />
          </g>
        )}

        {(motif === 'mushroom' ||
          motif === 'tomato' ||
          motif === 'broccolini' ||
          motif === 'artichoke' ||
          motif === 'pepper') && (
          <g stroke="#245C3B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="90" cy="70" r="22" fill="#E6EFE9" />
            <path d="M90 48 L90 92 M68 70 L112 70" />
          </g>
        )}
      </svg>
      <span className="mt-2 text-xs font-mono text-[#556059]">Stone-Baked · Keto &amp; GF</span>
    </div>
  );
}
