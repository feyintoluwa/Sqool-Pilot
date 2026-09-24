import { motion } from "framer-motion";

const LOGO_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function AppLoader({ className = "h-64" }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <motion.img src="https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/4877e0721_SP_SVG_Logo.svg"

      alt="Loading"
      animate={{ scale: [1, 1.15, 1] }}
      transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
      className="w-16 h-16" />
      
    </div>);

}