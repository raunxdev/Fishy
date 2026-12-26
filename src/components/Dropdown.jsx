import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function Dropdown({
  value,
  onChange,
  options,
  icon: Icon,
  iconClassName = '',
  variant = 'field', // 'field' | 'glass' | 'flat'
  className = '',
  menuAlign = 'left', // 'left' | 'right'
  minMenuWidth = 180,
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const selected = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const triggerClass =
    variant === 'glass'
      ? 'glass-panel h-10 px-3.5 text-[13.5px] font-bold text-white hover:bg-white/[0.08] flex items-center justify-between gap-2.5 min-w-[148px]'
      : variant === 'flat'
        ? 'bg-transparent px-1 py-1 text-[12.5px] font-bold text-[#e6e4de] hover:text-white flex items-center gap-1.5'
        : 'w-full h-10 px-3 rounded-[6px] bg-white/[0.08] hover:bg-white/[0.12] border border-white/[0.08] text-sm font-semibold text-white flex items-center justify-between gap-2';

  return (
    <div ref={ref} className={`relative ${variant === 'field' ? 'w-full' : 'inline-block'} ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`${triggerClass} transition-colors cursor-pointer select-none`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2.5 min-w-0 truncate">
          {Icon && <Icon className={`w-4 h-4 shrink-0 ${iconClassName}`} />}
          <span className="truncate">{selected?.label}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#b8b5ad] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-1.5 rounded-[8px] bg-[#22242a]/98 backdrop-blur-xl border border-white/12 shadow-[0_14px_38px_rgba(0,0,0,0.6)] py-1.5 max-h-[260px] overflow-y-auto ${
            menuAlign === 'right' ? 'right-0' : 'left-0'
          } ${variant === 'field' ? 'w-full' : ''}`}
          style={{ minWidth: variant === 'field' ? undefined : minMenuWidth }}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3 py-2 text-left text-[13px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.1] text-white font-bold'
                    : 'text-[#d6d3cb] hover:bg-white/[0.08] hover:text-white font-medium'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-accent stroke-[3] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
