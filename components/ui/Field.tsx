// Labeled text input: 13px label above, 6px-radius bordered input.

export function Field({
  label,
  hint,
  id,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; id: string }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        className="min-h-11 rounded-[6px] border border-rule bg-card px-3 text-[16px] text-ink placeholder:text-ink-soft/70 focus:border-ink-soft"
        {...props}
      />
      {hint && <p className="text-[13px] text-ink-soft">{hint}</p>}
    </div>
  );
}
