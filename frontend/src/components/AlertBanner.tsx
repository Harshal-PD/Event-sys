interface AlertBannerProps {
  variant: 'error' | 'success';
  message: string;
}

const VARIANT_CLASSES = {
  error: 'border-rose-200 bg-rose-50 text-rose-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
} as const;

export function AlertBanner({ variant, message }: AlertBannerProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-sm font-medium ${VARIANT_CLASSES[variant]}`}
    >
      {message}
    </div>
  );
}
