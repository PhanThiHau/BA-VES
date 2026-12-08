import type { ReactNode } from "react";

export const AUTHORING_INPUT_BASE =
  "w-full whitespace-pre-wrap rounded-xl border p-2.5 text-xs leading-5 text-[#132d49] outline-none disabled:bg-[#f5f8fa] transition-colors";

export function authoringFieldClass(hasError?: boolean, extra = ""): string {
  return [
    AUTHORING_INPUT_BASE,
    hasError
      ? "border-red-400 bg-red-50/30 focus:border-red-500"
      : "border-[#d9e4ec] bg-white focus:border-[#2f638c]",
    extra,
  ]
    .filter(Boolean)
    .join(" ");
}

export function FieldLabel({
  label,
  required = false,
  hint,
  count,
  max,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  count?: number;
  max?: number;
  children?: ReactNode;
}) {
  const over = typeof count === "number" && typeof max === "number" && count > max;
  return (
    <div className="block text-xs font-bold text-navy">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span>
          {label}
          {required ? <span className="ml-0.5 text-red-600">*</span> : null}
          {hint ? <span className="ml-1.5 text-[10px] font-medium text-slate">({hint})</span> : null}
        </span>
        {typeof count === "number" && typeof max === "number" ? (
          <span
            className={`font-mono text-[10px] font-medium ${
              over ? "text-red-600" : "text-slate/75"
            }`}
          >
            {count}/{max}
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 text-[11px] font-medium text-red-600">
      {message}
    </p>
  );
}

