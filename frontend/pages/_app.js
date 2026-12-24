// Pembungkus semua halaman: font, gaya global, status login, dan status wallet.
import "@fontsource-variable/plus-jakarta-sans";
import Head from "next/head";
import { AuthProvider } from "../state/AuthState";
import { WalletProvider } from "../state/WalletState";
import "../styles/globals.css";

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <WalletProvider>
        <Head>
          <title>GYMCHAIN</title>
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        </Head>
        <Component {...pageProps} />
      </WalletProvider>
    </AuthProvider>
  );
}
