import { toast as radixToast } from "@/components/ui/use-toast";

// Compatibility wrapper that matches sonner's toast API (toast.error, toast.success)
// but routes through the app's working radix-based Toaster.
export const toast = {
  error: (msg, opts) => radixToast({ title: msg, description: opts?.description, variant: "destructive", duration: 4000 }),
  success: (msg, opts) => radixToast({ title: msg, description: opts?.description, variant: "success", duration: 3000 }),
  info: (msg, opts) => radixToast({ title: msg, description: opts?.description, variant: "info", duration: 4000 }),
  warning: (msg, opts) => radixToast({ title: msg, description: opts?.description, variant: "warning", duration: 4000 }),
  message: (msg, opts) => radixToast({ title: msg, description: opts?.description, variant: "info", duration: 3000 }),
};