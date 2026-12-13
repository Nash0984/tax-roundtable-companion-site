import type { Metadata } from "next";
import { Public_Sans, Roboto_Mono, Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { IconSprite } from "@/page-parts/icons";
import { isStaticExportBuild, usesSampleContent } from "@/site-content/load-site-content";
import { SITE_NAME } from "@/site-settings/site-settings";
import "../styles/site.scss";

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  description:
    "Short how-to guides from IRS sources, corrections to IRS training pubs, and forms and desk aids for VITA and TCE volunteer tax preparers. Not an official IRS website.",
  robots: isStaticExportBuild() ? { index: false, follow: false } : undefined,
};

// Next.js downloads these Google Fonts when the site is built and serves them from the site
// itself, so readers' browsers never contact Google.
const publicSans = Public_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-public-sans", display: "swap" });
const sourceSerif = Source_Serif_4({ subsets: ["latin"], weight: ["600"], variable: "--font-source-serif", display: "swap" });
const robotoMono = Roboto_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-roboto-mono", display: "swap" });

// Marks the page as having JavaScript before it is drawn, so script-only controls
// (like the mobile menu button) never flash.
const MARK_JAVASCRIPT_ON = "document.documentElement.classList.add('js')";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${publicSans.variable} ${sourceSerif.variable} ${robotoMono.variable}`}
      data-content={usesSampleContent() ? "sample" : "live"}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_JAVASCRIPT_ON }} />
      </head>
      <body>
        <IconSprite />
        {children}
        <script src="/site-behavior.js" defer />
      </body>
    </html>
  );
}
