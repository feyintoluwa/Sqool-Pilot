import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { MessageSquarePlus, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function FeedbackForm({ schoolId, parentEmail, parentName, studentNames = [] }) {
  const [form, setForm] = useState({ type: "feedback", subject: "", message: "" });
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    if (!form.message.trim()) { toast.error("Please write a message."); return; }
    setLoading(true);
    await base44.entities.ParentFeedback.create({
      school_id: schoolId,
      parent_email: parentEmail,
      parent_name: parentName || "",
      student_names: studentNames,
      subject: form.subject || "",
      message: form.message,
      type: form.type,
      status: "new",
    });
    setLoading(false);
    setSent(true);
  };

  if (sent) {
    return (
      <Card className="border-0 shadow-sm">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-green-500" />
          <p className="font-semibold text-lg">Message Sent!</p>
          <p className="text-sm text-muted-foreground max-w-xs">
            Your message has been delivered to the school admin. They will get back to you soon.
          </p>
          <Button variant="outline" className="mt-2" onClick={() => { setSent(false); setForm({ type: "feedback", subject: "", message: "" }); }}>
            Send Another
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquarePlus className="h-4 w-4 text-primary" />
          Message the School
        </CardTitle>
        <p className="text-xs text-muted-foreground">
          Send a question or feedback directly to the school admin.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {studentNames.length > 0 && (
          <div>
            <Label className="text-xs text-muted-foreground mb-1.5 block">Regarding</Label>
            <div className="flex flex-wrap gap-1.5">
              {studentNames.map((name) => (
                <Badge key={name} variant="secondary" className="text-xs">{name}</Badge>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Type</Label>
            <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="question">Question</SelectItem>
                <SelectItem value="feedback">Feedback</SelectItem>
                <SelectItem value="complaint">Complaint</SelectItem>
                <SelectItem value="compliment">Compliment</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Subject <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input
              className="mt-1.5"
              placeholder="e.g. Exam schedule"
              value={form.subject}
              onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            />
          </div>
        </div>

        <div>
          <Label>Message</Label>
          <Textarea
            className="mt-1.5 min-h-[110px] resize-none"
            placeholder="Type your message here…"
            value={form.message}
            onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
          />
        </div>

        <Button className="w-full" onClick={handleSubmit} disabled={loading || !form.message.trim()}>
          {loading ? "Sending…" : "Send Message"}
        </Button>
      </CardContent>
    </Card>
  );
}