import { useState } from "react";
import { Input } from "@/components/ui/input";
import { getEmailIssue } from "@/lib/email";

// Email field that flags an incomplete or misspelled address once the user leaves it,
// and offers the corrected address in one tap.
export default function EmailInput({
  value,
  onChange,
  placeholder = "chukwu@school.com",
  className = "h-10",
  id,
  disabled,
  autoComplete = "email",
}) {
  const [touched, setTouched] = useState(false);
  const issue = touched ? getEmailIssue(value) : null;

  return (
    <div>
      <Input
        id={id}
        type="email"
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        className={className}
      />
      {issue && (
        <p className="mt-1.5 text-xs text-destructive">
          {issue.message}
          {issue.suggestion && (
            <button
              type="button"
              onClick={() => {
                onChange(issue.suggestion);
                setTouched(false);
              }}
              className="ml-1 font-medium underline underline-offset-2 hover:text-primary"
            >
              Use {issue.suggestion}
            </button>
          )}
        </p>
      )}
    </div>
  );
}