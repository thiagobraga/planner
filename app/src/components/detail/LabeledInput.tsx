import { useId } from 'react';
import { Input } from '../ui/Input';
import type { InputProps } from '../../types/ui';

type LabeledInputProps = Omit<InputProps, 'id' | 'error' | 'errorText' | 'helpText'> & {
  label: string;
  help?: string;
  error?: string;
};

/** An input tied to its label, and to the help or error text below it. */
export function LabeledInput({ label, help, error, ...input }: LabeledInputProps) {
  const id = useId();
  const message = error ?? help;
  return (
    <div>
      <label htmlFor={id} className="detail-field-label">{label}</label>
      <Input
        id={id}
        error={Boolean(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={message ? `${id}-message` : undefined}
        autoComplete="off"
        {...input}
      />
      {message && (
        <p id={`${id}-message`} role={error ? 'alert' : undefined} className={`detail-field-message ${error ? 'detail-error-text' : ''}`}>
          {message}
        </p>
      )}
    </div>
  );
}
