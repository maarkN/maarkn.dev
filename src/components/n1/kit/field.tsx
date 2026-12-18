"use client";
import clsx from "clsx";
import { useId, type InputHTMLAttributes, type Ref, type TextareaHTMLAttributes } from "react";
import styles from "./kit.module.css";

type Shared = {
  label: string;
  /** Said after the label, before the field is filled. */
  hint?: string;
  /** What is wrong with what was typed. Marks the field invalid and is read with it. */
  error?: string;
  /** The error is the whole form's, shown elsewhere: only mark the field. */
  invalid?: boolean;
  className?: string;
};

type InputProps = Shared & { multiline?: false; ref?: Ref<HTMLInputElement> } & Omit<
    InputHTMLAttributes<HTMLInputElement>,
    "className"
  >;
type AreaProps = Shared & { multiline: true; ref?: Ref<HTMLTextAreaElement> } & Omit<
    TextareaHTMLAttributes<HTMLTextAreaElement>,
    "className"
  >;

/** A labelled text field, with its hint and its error tied to it. */
export function Field(props: InputProps | AreaProps) {
  const { label, hint, error, invalid, className, multiline, ...control } = props;
  const id = useId();
  const fieldId = control.id ?? id;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = error ? `${fieldId}-error` : undefined;
  const describedBy = [hintId, errorId, control["aria-describedby"]].filter(Boolean).join(" ") || undefined;
  const shared = {
    id: fieldId,
    className: styles.input,
    "aria-describedby": describedBy,
    "aria-invalid": error || invalid ? true : undefined,
  };
  return (
    <div className={clsx(styles.field, className)}>
      <label className={styles.fieldLabel} htmlFor={fieldId}>
        {label}
      </label>
      {multiline ? (
        <textarea {...(control as TextareaHTMLAttributes<HTMLTextAreaElement>)} {...shared} />
      ) : (
        <input type="text" {...(control as InputHTMLAttributes<HTMLInputElement>)} {...shared} />
      )}
      {hint && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  );
}
