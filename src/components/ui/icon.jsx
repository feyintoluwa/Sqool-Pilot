import React from "react";

// Parses h-N / w-N Tailwind classes to a pixel font-size for the Material Symbols font.
// Falls back to a default 24px (equivalent to h-6 w-6) when no size class is present.
function sizeFromClassName(className) {
  if (!className) return undefined;
  const match = className.match(/\bh-(\d+(?:\.\d+)?)\b/);
  if (!match) return undefined;
  const n = parseFloat(match[1]);
  // Tailwind spacing scale: 1 = 0.25rem = 4px
  return n * 4;
}

/**
 * Icon — renders a Google Material Symbols Outlined glyph.
 *
 * Drop-in replacement for lucide-react icons. Accepts the same className,
 * size, and color props; h-/w- Tailwind classes are translated to font-size.
 * Color inherits from currentColor (text-* classes work unchanged).
 */
const Icon = React.forwardRef(({ name, size, className = "", style, ...rest }, ref) => {
  const fontSize = size ? size * 4 : sizeFromClassName(className);
  return (
    <span
      ref={ref}
      className={`material-symbols-outlined leading-none ${className}`}
      style={{
        fontSize: fontSize ? `${fontSize}px` : undefined,
        fontVariationSettings: "'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        ...style,
      }}
      aria-hidden="true"
      {...rest}
    >
      {name}
    </span>
  );
});
Icon.displayName = "Icon";

export default Icon;