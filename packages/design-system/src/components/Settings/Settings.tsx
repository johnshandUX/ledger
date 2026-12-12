import { useId, type ReactNode } from "react";

export function SettingsPage({ title, description, back, context, children }: {
  title: string;
  description: string;
  back: ReactNode;
  context?: ReactNode;
  children: ReactNode;
}) {
  return <div className="ledger-settings">
    <nav aria-label="Settings navigation">{back}</nav>
    <header className="ledger-settings__heading"><h1>{title}</h1><p>{description}</p>{context}</header>
    {children}
  </div>;
}

export function SettingsSection({ title, guidance, children }: {
  title: string;
  guidance?: string;
  children: ReactNode;
}) {
  const heading = useId();
  return <section className="ledger-settings__section" aria-labelledby={heading}>
    <h2 id={heading}>{title}</h2>
    {guidance && <p className="ledger-settings__guidance">{guidance}</p>}
    <div className="ledger-settings__rows">{children}</div>
  </section>;
}

export function SettingsRow({ label, description, descriptionId, children }: {
  label: string;
  description?: string;
  descriptionId?: string;
  children: ReactNode;
}) {
  const id = useId();
  const hintId = descriptionId ?? `${id}-hint`;
  return <div className="ledger-settings__row" role="group" aria-labelledby={id} aria-describedby={description ? hintId : undefined}>
    <div><h3 id={id}>{label}</h3>{description && <p id={hintId}>{description}</p>}</div>
    <div className="ledger-settings__control">{children}</div>
  </div>;
}

export function SettingsEmptyState() {
  return <section className="ledger-settings__section">
    <h2>No settings available</h2>
    <p className="ledger-settings__guidance">There are currently no settings available for this workspace.</p>
  </section>;
}
