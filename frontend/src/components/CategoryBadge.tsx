interface CategoryBadgeProps {
  category: string;
}

const CATEGORY_STYLES: Record<string, string> = {
  concert: 'bg-purple-50 text-purple-700 ring-purple-200',
  conference: 'bg-sky-50 text-sky-700 ring-sky-200',
  sports: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  theatre: 'bg-amber-50 text-amber-700 ring-amber-200',
  festival: 'bg-pink-50 text-pink-700 ring-pink-200',
  workshop: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
};

const DEFAULT_CATEGORY_STYLE = 'bg-slate-100 text-slate-700 ring-slate-200';

export function CategoryBadge({ category }: CategoryBadgeProps) {
  const styleClass = CATEGORY_STYLES[category.toLowerCase()] ?? DEFAULT_CATEGORY_STYLE;

  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${styleClass}`}
    >
      {category}
    </span>
  );
}
