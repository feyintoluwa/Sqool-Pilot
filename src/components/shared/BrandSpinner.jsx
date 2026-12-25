const EMBLEM_URL = "https://media.base44.com/images/public/69ed7d348e58964da2e6ee34/2e517e689_pILOOT.png";

export default function BrandSpinner({ className = "", size = 32 }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={`inline-flex items-center justify-center ${className}`}
    >
      <img
        src={EMBLEM_URL}
        alt=""
        width={size}
        height={size}
        decoding="sync"
        fetchPriority="high"
        style={{ width: size, height: size }}
        className="h-8 w-8 object-contain select-none animate-[spin_1.4s_linear_infinite]"
      />
    </span>
  );
}
