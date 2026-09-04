import React from "react";
import { motion } from "framer-motion";

const LOGO_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-muted/40 flex flex-col items-center justify-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        <div className="flex flex-col items-center text-center mb-6">
          <img src={LOGO_URL} alt="Sqool Pilot" className="h-11 w-11 object-contain mb-3" />
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
        </div>

        <div className="rounded-2xl border border-border bg-card shadow-sm p-6">{children}</div>

        {footer}
      </motion.div>

      <footer className="mt-8 flex items-center gap-2 text-xs text-muted-foreground">
        <img src={LOGO_URL} alt="" className="h-4 w-4 object-contain opacity-50" />
        <a href="#" className="hover:text-foreground transition-colors">Privacy Policy</a>
        <span aria-hidden>·</span>
        <a href="#" className="hover:text-foreground transition-colors">Terms of Service</a>
      </footer>
    </div>
  );
}