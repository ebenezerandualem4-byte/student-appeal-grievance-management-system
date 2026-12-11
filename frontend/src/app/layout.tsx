import type { Metadata } from "next";
import { Roboto } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const roboto = Roboto({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-roboto",
});

export const metadata: Metadata = {
  title: "Student Appeal and Grievance System | Debre Berhan University",
  description: "Submit and track appeals and grievances for the College of Computing.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={roboto.variable} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <Script id="theme-init" strategy="beforeInteractive">
          {`(() => {
            let theme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
            try {
              const savedTheme = window.localStorage.getItem("theme");
              if (savedTheme === "light" || savedTheme === "dark") theme = savedTheme;
            } catch (error) {
              console.warn("Could not read the saved theme preference.", error);
            }
            document.documentElement.dataset.theme = theme;
          })();`}
        </Script>
        {children}
      </body>
    </html>
  );
}