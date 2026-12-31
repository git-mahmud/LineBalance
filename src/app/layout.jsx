import "./globals.css";
import { FAVICON_DATA_URL } from "@/lib/brandAssets.js";

export const metadata = {
  title: "LineBalance",
  description:
    "Find the slowest sewing operation and replan when an operator is absent.",
  icons: {
    icon: FAVICON_DATA_URL,
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
