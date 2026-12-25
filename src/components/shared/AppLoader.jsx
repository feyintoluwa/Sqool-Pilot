import BrandSpinner from "@/components/shared/BrandSpinner";

export default function AppLoader({ className = "h-64" }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <BrandSpinner size={32} />
    </div>
  );
}
