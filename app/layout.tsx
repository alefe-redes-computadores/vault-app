// app/(app)/layout.tsx
"use client";

import {
  Suspense,
  useEffect,
} from "react";

import type {
  Viewport,
} from "next";

import localFont from "next/font/local";

import "./globals.css";
import { isVaultNative } from "@/lib/native-runtime";
import { RecoveryDeepLinkBridge } from "@/components/auth/RecoveryDeepLinkBridge";

import {
  Providers,
} from "@/components/Providers";

import {
  SplashScreen,
} from "@/components/SplashScreen";

import {
  BiometricLock,
} from "@/components/BiometricLock";

import {
  ErrorBoundary,
} from "@/components/ErrorBoundary";

import {
  ThemeProvider,
} from "@/components/ThemeProvider";

import {
  PersonProvider,
} from "@/contexts/PersonContext";


import {
  ToastProvider,
} from "@/components/ToastProvider";

import {
  AuthProvider,
} from "@/hooks/useAuth";

const display = localFont({
  src: "./fonts/space-grotesk-latin-var.woff2",
  weight: "300 700",
  style: "normal",
  display: "swap",
  variable: "--font-display",
});

const body = localFont({
  src: "./fonts/inter-latin-var.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-body",
});

const mono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-latin-500.woff2", weight: "500", style: "normal" },
  ],
  display: "swap",
  variable: "--font-mono",
});

export const viewport:
  Viewport = {
  themeColor:
    "#06090E",

  width:
    "device-width",

  initialScale:
    1,


  viewportFit:
    "cover",
};

export default function RootLayout({
  children,
}: {
  children:
    React.ReactNode;
}) {
  // ==========================================================
  // SERVICE WORKER
  // ==========================================================

  useEffect(
    () => {
      if (!isVaultNative() && "serviceWorker" in navigator) {
        void navigator.serviceWorker
          .register("/sw.js", { scope: "/" })
          .catch((error) => {
            console.error("Erro ao registrar Service Worker:", error);
          });
      }
    },
    []
  );

  return (
    <html
      lang="pt-BR"
      className={`${display.variable} ${body.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link
          rel="manifest"
          href="/manifest.json"
        />

        <link
          rel="apple-touch-icon"
          href="/apple-icon.png?v=r06"
        />

        <meta
          name="apple-mobile-web-app-capable"
          content="yes"
        />

        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />

        <meta
          name="theme-color"
          content="#06090E"
        />

        <meta
          name="msapplication-TileColor"
          content="#06090E"
        />

        <meta
          name="msapplication-TileImage"
          content="/icon-v2-512x512.png?v=r06"
        />
      </head>

      <body className="min-h-[100dvh] bg-void pb-safe pt-safe font-body antialiased transition-colors duration-300">
        <Suspense
          fallback={
            null
          }
        >
        </Suspense>

        <ErrorBoundary>
          <ThemeProvider
            attribute="class"
            defaultTheme="dark"
            enableSystem
            storageKey="vault-theme"
          >
            {/*
             * ORDEM IMPORTANTE:
             *
             * ToastProvider precisa envolver PersonProvider
             * porque PersonProvider usa useToast().
             *
             * PersonProvider precisa envolver Providers
             * porque Providers usa useActivePersonId().
             */}
            <AuthProvider>
              <RecoveryDeepLinkBridge />
              <ToastProvider>
                <PersonProvider>
                  <Providers>
                  <SplashScreen>
                    <BiometricLock>
                      {
                        children
                      }
                    </BiometricLock>
                  </SplashScreen>
                  </Providers>
                </PersonProvider>
              </ToastProvider>
            </AuthProvider>
          </ThemeProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
