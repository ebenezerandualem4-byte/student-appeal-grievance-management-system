import { forwardRef, type InputHTMLAttributes } from "react";
import { controlClasses, describedBy, FormField } from "@/components/ui/FormField";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
};

/** Label + input + hint + inline error, wired together for screen readers. */
export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  { id, label, hint, error, optional, required, className = "", ...props },
  ref,
) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required} optional={optional}>
      <input
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { hint: !!hint, error })}
        className={`${controlClasses(!!error)} ${className}`}
        {...props}
      />
    </FormField>
  );
});