import { forwardRef, type TextareaHTMLAttributes } from "react";
import { controlClasses, describedBy, FormField } from "@/components/ui/FormField";

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
  id: string;
  label: string;
  hint?: string;
  error?: string;
};

export const Textarea = forwardRef<HTMLTextAreaElement, Props>(function Textarea(
  { id, label, hint, error, required, className = "", ...props },
  ref,
) {
  return (
    <FormField id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, { hint: !!hint, error })}
        className={`${controlClasses(!!error)} min-h-28 resize-y ${className}`}
        {...props}
      />
    </FormField>
  );
});
