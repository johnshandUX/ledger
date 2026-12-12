import type { HTMLAttributes, ReactNode } from "react";
import "./PageHeader.css";

type PageHeaderProps = Omit<HTMLAttributes<HTMLElement>, "children" | "title"> & {
  identity: ReactNode;
  utilityActions?: ReactNode;
  primaryActions?: ReactNode;
};

export function PageHeader({ identity, utilityActions, primaryActions, className, ...props }: PageHeaderProps) {
  return <header {...props} className={["ledger-page-header", className].filter(Boolean).join(" ")}>
    <div className="ledger-page-header__layout">
      <div className="ledger-page-header__identity">{identity}</div>
      {utilityActions && <div className="ledger-page-header__utilities">{utilityActions}</div>}
      {primaryActions && <div className="ledger-page-header__primary">{primaryActions}</div>}
    </div>
  </header>;
}
