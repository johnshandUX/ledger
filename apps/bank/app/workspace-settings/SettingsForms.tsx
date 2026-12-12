"use client";

import type { CurrencyCode } from "@johnshandux/ledger-synthetic-finance";
import { Button, Input, Select, Textarea } from "@johnshandux/ledger-design-system";
import { useId, useState } from "react";
import { formatMinorCurrencyAmount } from "../../src/presentation/money";

export const personalGuidance = "These preferences only affect your own view.";
export const businessGuidance = "Changes apply to your business.";

export function PreferenceSelect<Value extends string>({ label, hint, descriptionId, value, options, onChange }: {
  label: string;
  hint?: string;
  descriptionId?: string;
  value: Value;
  options: readonly { value: Value; label: string; disabled?: boolean }[];
  onChange: (value: Value) => void;
}) {
  return <Select aria-describedby={descriptionId} label={label} hint={hint} value={value} options={[...options]}
    onChange={event => {
      const option = options.find(item => item.value === event.currentTarget.value);
      if (option && !option.disabled) onChange(option.value);
    }} />;
}

export function AccountTextField({ label, value, maxLength, multiline, confirmation, descriptionId, normalize, onSave }: {
  label: string;
  value: string;
  maxLength: number;
  multiline?: boolean;
  confirmation: string;
  descriptionId?: string;
  normalize?: (value: string) => string;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [submitted, setSubmitted] = useState<string>();
  const id = useId();
  const saved = submitted !== undefined && value === submitted;
  const Field = multiline ? Textarea : Input;
  return <form className="workspace-settings-form" onSubmit={event => {
    event.preventDefault();
    if (draft.trim() === value) return;
    const next = normalize?.(draft.trim()) ?? draft.trim();
    setDraft(next);
    setSubmitted(next);
    onSave(next);
  }}>
    <Field id={id} aria-describedby={descriptionId} className="workspace-settings-text-control" label={label} value={draft} maxLength={maxLength}
      onChange={(event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setDraft(event.currentTarget.value); setSubmitted(undefined); }} />
    <Button variant="secondary" size="small" type="submit" aria-disabled={draft.trim() === value}>Update {multiline ? "description" : "nickname"}</Button>
    <span role="status">{saved ? confirmation : submitted !== undefined ? "The change could not be saved. Check your access and try again." : ""}</span>
  </form>;
}

export function ThresholdForm({ label, currency, value, inherited, allowInheritance, descriptionId, onSave }: {
  label: string;
  currency: CurrencyCode;
  value: number | null | undefined;
  inherited?: number | null;
  allowInheritance?: boolean;
  descriptionId?: string;
  onSave: (value: number | null | undefined) => void;
}) {
  const active = value === undefined ? inherited : value;
  const initialMode = value === undefined && allowInheritance ? "inherit" : value == null ? "off" : "custom";
  const [mode, setMode] = useState<"inherit" | "off" | "custom">(initialMode);
  const [amount, setAmount] = useState(typeof value === "number" ? String(value / 100) : "");
  const [error, setError] = useState<string>();
  const [submitted, setSubmitted] = useState<{ value: typeof value }>();
  return <form className="workspace-settings-form" onSubmit={event => {
    event.preventDefault();
    const matched = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
    const minor = matched
      ? (Number(matched[2]) * 100 + Number((matched[3] ?? "").padEnd(2, "0"))) * (matched[1] ? -1 : 1)
      : NaN;
    if (mode === "custom" && !Number.isSafeInteger(minor)) {
      setError(`Enter an amount in ${currency} with up to two decimal places.`);
      return;
    }
    setError(undefined);
    const next = mode === "inherit" ? undefined : mode === "off" ? null : minor;
    setSubmitted({ value: next });
    onSave(next);
  }}>
    <p>{initialMode === "inherit" ? "Workspace default" : initialMode === "custom" && allowInheritance ? "Custom threshold" : "Current setting"} · {active == null ? "Monitoring off" : formatMinorCurrencyAmount(active, currency)}</p>
    <PreferenceSelect label={`${label} configuration`} descriptionId={descriptionId} value={mode} onChange={next => { setMode(next); setError(undefined); setSubmitted(undefined); }} options={[
      ...(allowInheritance ? [{ value: "inherit" as const, label: "Use workspace default" }] : []),
      { value: "custom", label: "Set a threshold" }, { value: "off", label: "Turn off monitoring" },
    ]} />
    {mode === "custom" && <Input aria-describedby={descriptionId} label={`${label} amount (${currency})`} inputMode="decimal" value={amount} error={error} onChange={event => { setAmount(event.currentTarget.value); setError(undefined); setSubmitted(undefined); }} />}
    <Button variant="secondary" size="small" type="submit">Update threshold</Button>
    <span role="status">{submitted ? value === submitted.value ? "Threshold updated." : "The threshold could not be saved. Check your access and try again." : ""}</span>
  </form>;
}
