import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { connection } from "next/server";
import "@johnshandux/ledger-design-system/styles.css";
import "./globals.css";
import { BankStateProvider } from "./BankStateProvider";
import { ReportingStateProvider } from "./ReportingStateProvider";
import { createBankRuntimeSnapshot, resolveBankDemoTemporalContext } from "../src/finance/runtime-snapshot";

const inter = Inter({
  variable: "--ledger-font-family-product",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ledger Bank · Demonstration prototype",
  description: "A fictional commercial banking reference implementation built with the Ledger Design System.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  const temporalContext = resolveBankDemoTemporalContext();
  const runtimeSnapshot = createBankRuntimeSnapshot(temporalContext);
  const serializedTemporalContext = JSON.stringify(temporalContext).replaceAll("<", "\\u003c");

  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__ledgerDemoTemporalContext ??= ${serializedTemporalContext};`,
          }}
        />
        <BankStateProvider baseline={runtimeSnapshot.baseline} runtimeData={runtimeSnapshot.runtimeData} temporalContext={temporalContext}><ReportingStateProvider>{children}</ReportingStateProvider></BankStateProvider>
      </body>
    </html>
  );
}
