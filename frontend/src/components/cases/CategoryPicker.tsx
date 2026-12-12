import { CATEGORIES } from "@/constants/caseOptions";
import { FieldError, RequiredMark } from "@/components/ui/FormField";

/** The 10 SRS categories as radio cards. Native radios keep keyboard and screen-reader support. */
export function CategoryPicker({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string;
  onChange: (id: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={error ? "category-error" : "category-hint"}
      className="min-w-0"
    >
      <legend className="text-sm font-semibold text-slate-900">
        Grievance category
        <RequiredMark />
      </legend>
      <p id="category-hint" className="mt-0.5 text-sm text-slate-600">
        Choose the one that fits best. The examples can help you decide.
      </p>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {CATEGORIES.map((category, index) => (
          <label
            key={category.id}
            className={`flex cursor-pointer gap-3 rounded-lg border bg-surface p-3 transition-colors has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:ring-1 has-[:checked]:ring-brand-600 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-600 ${
              error ? "border-danger-600" : "border-slate-300 hover:border-slate-400"
            }`}
          >
            <input
              type="radio"
              name="category"
              value={category.id}
              checked={value === category.id}
              onChange={() => onChange(category.id)}
              data-field={index === 0 ? "categoryId" : undefined}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-900">{category.name}</span>
              <span className="mt-0.5 block text-xs text-slate-600">{category.examples}</span>
            </span>
          </label>
        ))}
      </div>
      <FieldError id="category" message={error} />
    </fieldset>
  );
}