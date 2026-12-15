import { useToast } from "@/components/ui/use-toast";
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast";

export function Toaster() {
  const { toasts } = useToast();

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, onOpenChange, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="flex-1 min-w-0">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {action}
              <ToastClose onClick={(e) => { e.stopPropagation(); onOpenChange?.(false); }} />
            </div>
          </Toast>
        );
      })}
      <ToastViewport onPointerDown={(e) => e.stopPropagation()} />
    </ToastProvider>
  );
}