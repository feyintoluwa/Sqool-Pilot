const HANDLE = "sqoolpilot";

const socials = [
  {
    label: "Facebook",
    href: `https://www.facebook.com/${HANDLE}`,
    path: "M14 9h3V6h-3c-2.2 0-4 1.8-4 4v2H8v3h2v6h3v-6h3l1-3h-4v-2c0-.6.4-1 1-1Z",
  },
  {
    label: "Instagram",
    href: `https://www.instagram.com/${HANDLE}`,
    path: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm0 5.75a2.25 2.25 0 1 1 0-4.5 2.25 2.25 0 0 1 0 4.5ZM16.6 6.5a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8ZM12 5.2c-1.85 0-2.08.01-2.8.04-.72.03-1.22.15-1.65.32-.45.17-.83.4-1.2.78-.38.37-.61.75-.78 1.2-.17.43-.29.93-.32 1.65-.03.72-.04.95-.04 2.81s.01 2.09.04 2.81c.03.72.15 1.22.32 1.65.17.45.4.83.78 1.2.37.38.75.61 1.2.78.43.17.93.29 1.65.32.72.03.95.04 2.8.04s2.08-.01 2.8-.04c.72-.03 1.22-.15 1.65-.32.45-.17.83-.4 1.2-.78.38-.37.61-.75.78-1.2.17-.43.29-.93.32-1.65.03-.72.04-.95.04-2.81s-.01-2.09-.04-2.81c-.03-.72-.15-1.22-.32-1.65a3.3 3.3 0 0 0-.78-1.2 3.3 3.3 0 0 0-1.2-.78c-.43-.17-.93-.29-1.65-.32-.72-.03-.95-.04-2.8-.04Zm0 1.3c1.82 0 2.03.01 2.75.04.66.03.99.14 1.22.23.31.12.53.26.76.49.23.23.37.45.49.76.09.23.2.56.23 1.22.03.72.04.93.04 2.76s-.01 2.04-.04 2.76c-.03.66-.14.99-.23 1.22a2 2 0 0 1-.49.76 2 2 0 0 1-.76.49c-.23.09-.56.2-1.22.23-.72.03-.93.04-2.75.04s-2.03-.01-2.75-.04c-.66-.03-.99-.14-1.22-.23a2 2 0 0 1-.76-.49 2 2 0 0 1-.49-.76c-.09-.23-.2-.56-.23-1.22C6.51 14.04 6.5 13.83 6.5 12s.01-2.04.04-2.76c.03-.66.14-.99.23-1.22.12-.31.26-.53.49-.76.23-.23.45-.37.76-.49.23-.09.56-.2 1.22-.23.72-.03.93-.04 2.75-.04Z",
  },
  {
    label: "X",
    href: `https://x.com/${HANDLE}`,
    path: "M13.9 10.6 19.3 5h-1.6l-4.5 4.8L9.6 5H5l5.4 7.3L5 19h1.6l4.7-5.1 3.8 5.1H20l-6.1-8.4Zm-1.7 1.8-.6-.8-4.2-5.4h1.9l3.3 4.3.6.8 4.2 5.5h-1.9l-3.3-4.4Z",
  },
  {
    label: "TikTok",
    href: `https://www.tiktok.com/@${HANDLE}`,
    path: "M16.3 5h-2.6v9.1a2.1 2.1 0 1 1-1.7-2.06V9.4a4.7 4.7 0 1 0 4.3 4.68V9.9c.72.5 1.6.79 2.5.79V8.1a2.6 2.6 0 0 1-2.5-2.6V5Z",
  },
];

export default function SocialLinks({ className = "" }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {socials.map((s) => (
        <a
          key={s.label}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Sqool Pilot on ${s.label}`}
          title={s.label}
          className="flex h-9 w-9 items-center justify-center border border-border bg-surface text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
            <path d={s.path} />
          </svg>
        </a>
      ))}
    </div>
  );
}