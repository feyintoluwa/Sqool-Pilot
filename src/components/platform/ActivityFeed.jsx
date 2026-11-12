import { formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";
import { Activity, Ban, CircleDollarSign, School, ShieldCheck, UserPlus } from "@/lib/icons";

const ICONS = {
  school_registered: School,
  subscription_activated: CircleDollarSign,
  subscription_request: CircleDollarSign,
  payment_received: CircleDollarSign,
  school_suspended: Ban,
  school_activated: ShieldCheck,
  platform_action: ShieldCheck,
  user_registered: UserPlus,
};

// Newest platform events, newest first. Each item links to the school it
// concerns so an operator can act on it straight away.
export default function ActivityFeed({ items, isLoading }) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="h-11 animate-pulse bg-muted/60" />
        ))}
      </div>
    );
  }

  if (!items?.length) {
    return <p className="py-6 text-center text-[11px] text-muted-foreground">No platform events recorded yet.</p>;
  }

  return (
    <ul className="divide-y divide-border -my-1">
      {items.map((item) => {
        const Icon = ICONS[item.type] || Activity;
        const body = (
          <>
            <Icon className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] text-ink leading-snug">{item.title}</p>
              <p className="text-[11px] text-muted-foreground truncate">
                {item.description}
                {item.at ? ` · ${formatDistanceToNow(new Date(item.at), { addSuffix: true })}` : ""}
              </p>
            </div>
          </>
        );

        return (
          <li key={item.id} className="py-2">
            {item.school_id ? (
              <Link to={`/platform/schools/${item.school_id}`} className="flex items-start gap-2 hover:bg-muted/40 -mx-2 px-2 py-1 transition-colors">
                {body}
              </Link>
            ) : (
              <div className="flex items-start gap-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}