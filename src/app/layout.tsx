import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const titulos = Bricolage_Grotesque({ variable: "--font-titulo", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: { default: "Agenda Local · Reservas, cobros y web para tu negocio", template: "%s · Agenda Local" },
  description:
    "Plataforma para negocios locales: web propia, reservas online, cobros con Stripe, clientes y un asistente con IA. Demostración con negocios ficticios.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geist.variable} ${titulos.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
