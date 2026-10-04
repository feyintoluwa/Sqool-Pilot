import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MessageSquare, ChevronDown, ChevronUp } from "@/lib/icons";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";

const typeColors = {
  question: "bg-primary-tint text-primary-deep border-primary-tint-strong",
  feedback: "bg-purple-50 text-purple-700 border-purple-200",
  complaint: "bg-red-50 text-red-700 border-red-200",
  compliment: "bg-green-50 text-green-700 border-green-200",
};

const statusColors = {
  new: "bg-warning/10 text-warning border-warning/20",
  read: "bg-gray-50 text-gray-600 border-gray-200",
  replied: "bg-green-50 text-green-700 border-green-200",
};

export default function ParentFeedbackInbox({ schoolId }) {
  const qc = useQueryClient();
  const [expanded, setExpanded] = useState(null);
  const [replyText, setReplyText] = useState({});

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ["parent-feedback", schoolId],
    queryFn: () => base44.entities.ParentFeedback.filter({ school_id: schoolId }, "-created_date"),
    enabled: !!schoolId,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ParentFeedback.update(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parent-feedback"] }),
  });

  const markRead = (msg) => {
    if (msg.status === "new") updateMutation.mutate({ id: msg.id, data: { status: "read" } });
  };

  const handleReply = async (msg) => {
    const reply = replyText[msg.id]?.trim();
    if (!reply) { toast.error("Write a reply first."); return; }
    await updateMutation.mutateAsync({ id: msg.id, data: { admin_reply: reply, status: "replied" } });
    setReplyText((r) => ({ ...r, [msg.id]: "" }));
    toast.success("Reply saved.");
  };

  const newCount = messages.filter((m) => m.status === "new").length;

  return (
    <Card className="border-0 shadow-sm mt-8">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquare className="h-4 w-4 text-primary" />
          Parent Messages
          {newCount > 0 && (
            <span className="ml-1 text-xs bg-warning text-warning-foreground rounded-md px-2 py-0.5">{newCount} new</span>
          )}
        </CardTitle>
        <p className="text-xs text-muted-foreground">Questions and feedback submitted by parents.</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : messages.length === 0 ? (
          <div className="text-sm text-muted-foreground py-4 text-center">No messages yet.</div>
        ) : (
          <div className="space-y-3">
            {messages.map((msg) => {
              const isOpen = expanded === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`rounded-xl border transition-all ${msg.status === "new" ? "border-warning/20 bg-warning/5" : "border-border bg-background"}`}
                >
                  <button
                    className="w-full flex items-start gap-3 px-4 py-3 text-left"
                    onClick={() => {
                      setExpanded(isOpen ? null : msg.id);
                      if (!isOpen) markRead(msg);
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-sm font-medium truncate">{msg.parent_email}</span>
                        {msg.student_names?.length > 0 && (
                          <span className="text-xs text-muted-foreground">re: {msg.student_names.join(", ")}</span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-xs px-2 py-0.5 rounded-md border font-medium capitalize ${typeColors[msg.type] || ""}`}>{msg.type}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-md border font-medium capitalize ${statusColors[msg.status] || ""}`}>{msg.status}</span>
                        {msg.subject && <span className="text-xs text-muted-foreground truncate max-w-[180px]">{msg.subject}</span>}
                        <span className="text-xs text-muted-foreground ml-auto">
                          {msg.created_date ? formatDistanceToNow(new Date(msg.created_date), { addSuffix: true }) : ""}
                        </span>
                      </div>
                    </div>
                    {isOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3">
                      <div className="bg-muted/40 rounded-lg px-4 py-3 text-sm whitespace-pre-wrap">{msg.message}</div>

                      {msg.admin_reply && (
                        <div className="bg-primary/5 border border-primary/20 rounded-lg px-4 py-3 text-sm">
                          <p className="text-xs text-primary font-medium mb-1">Your reply</p>
                          <p className="whitespace-pre-wrap">{msg.admin_reply}</p>
                        </div>
                      )}

                      <div className="space-y-2">
                        <Textarea
                          className="text-sm min-h-[80px] resize-none"
                          placeholder="Write a reply…"
                          value={replyText[msg.id] || ""}
                          onChange={(e) => setReplyText((r) => ({ ...r, [msg.id]: e.target.value }))}
                        />
                        <Button size="sm" onClick={() => handleReply(msg)} loading={updateMutation.isPending}>
                          {updateMutation.isPending ? "Saving…" : msg.admin_reply ? "Update Reply" : "Send Reply"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}