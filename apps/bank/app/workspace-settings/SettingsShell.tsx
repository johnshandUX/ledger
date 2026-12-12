import type { ReactNode } from "react";
import Link from "next/link";
import { SettingsPage } from "@johnshandux/ledger-design-system";
import { ProductShell } from "../ProductShell";
import type { BankNavigationRoute } from "../bank-navigation";
import "../accounts.css";
import "./workspace-settings.css";

export function SettingsShell({ route, title, description, backHref, backLabel, context, children }: {
  route: BankNavigationRoute;
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  context?: ReactNode;
  children: ReactNode;
}) {
  return <ProductShell activeRoute={route}><div className="page">
    <SettingsPage title={title} description={description} context={context}
      back={<Link className="ledger-link" href={backHref}>{backLabel}</Link>}>{children}</SettingsPage>
  </div></ProductShell>;
}
