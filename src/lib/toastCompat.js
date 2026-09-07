import { toast as radixToast } from "@/components/ui/use-toast";

// Compatibility wrapper that matches sonner's toast API (toast.error, toast.success)
// but routes through the app's working radix-based Toaster.
export const toast = {
  error: (msg) => radixToast({ title: msg, variant: "destructive", duration: 4000 }),
  success: (msg) => radixToast({ title: msg, duration: 3000 }),
  info: (msg) => radixToast({ title: msg, duration: 4000 }),
  warning: (msg) => radixToast({ title: msg, duration: 4000 }),
  message: (msg) => radixToast({ title: msg, duration: 3000 }),
};