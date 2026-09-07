import { toast as radixToast } from "@/components/ui/use-toast";

// Compatibility wrapper that matches sonner's toast API (toast.error, toast.success)
// but routes through the app's working radix-based Toaster.
export const toast = {
  error: (msg) => radixToast({ title: msg, variant: "destructive" }),
  success: (msg) => radixToast({ title: msg }),
  info: (msg) => radixToast({ title: msg }),
  warning: (msg) => radixToast({ title: msg }),
  message: (msg) => radixToast({ title: msg }),
};