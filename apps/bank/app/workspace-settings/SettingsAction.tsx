"use client";

import Link from "next/link";
import { Icon } from "@johnshandux/ledger-design-system/icons";
import { Tooltip } from "@johnshandux/ledger-design-system/tooltip";

export function SettingsAction({ href, label }: { href: string; label: string }) {
  return <Tooltip content={label}><Link href={href} aria-label={label} className="ledger-button ledger-button--secondary ledger-page-header__utility-action">
    <Icon name="settings" size="medium" aria-hidden="true" /><span className="ledger-page-header__utility-label">Settings</span>
  </Link></Tooltip>;
}
