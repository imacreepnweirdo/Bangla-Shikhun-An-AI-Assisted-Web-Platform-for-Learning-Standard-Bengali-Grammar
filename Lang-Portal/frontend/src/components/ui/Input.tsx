import { InputHTMLAttributes, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}

const Input = ({ label, error, helperText, icon: Icon, className, type, ...props }: InputProps) => {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword ? (revealed ? 'text' : 'password') : type;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label className="text-sm font-medium text-ink-700">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
        )}
        <input
          type={inputType}
          className={`
            w-full rounded-lg border border-ink-300 px-3 py-2.5 text-sm
            focus:outline-none focus:border-bengal-400 focus:ring-2 focus:ring-bengal-100
            disabled:bg-ink-100 disabled:text-ink-500
            ${Icon ? 'pl-10' : ''}
            ${isPassword ? 'pr-10' : ''}
            ${error ? 'border-danger' : ''}
            ${className || ''}
          `}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => setRevealed((r) => !r)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-ink-600"
            aria-label={revealed ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'}
          >
            {revealed ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {error && <span className="text-sm text-danger">{error}</span>}
      {helperText && <span className="text-xs text-ink-500">{helperText}</span>}
    </div>
  );
};

export { Input };
