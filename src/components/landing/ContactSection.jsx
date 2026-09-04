import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Mail, MessageSquare } from "lucide-react";

export default function ContactSection() {
  const [form, setForm] = useState({ name: "", email: "", school: "", subject: "", message: "" });
  const [sent, setSent] = useState(false);

  const update = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = (e) => {
    e.preventDefault();
    const body = `Name: ${form.name}%0DEmail: ${form.email}%0DSchool: ${form.school}%0D%0D${form.message}`;
    window.location.href = `mailto:hello@sqoolpilot.com?subject=${encodeURIComponent(form.subject || "Sqool Pilot enquiry")}&body=${body}`;
    setSent(true);
  };

  return (
    <section id="contact" className="py-16 px-4 sm:px-8 bg-background">
      <div className="max-w-5xl mx-auto grid lg:grid-cols-2 gap-10">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight">Have questions? We're here to help.</h2>
          <p className="mt-3 text-muted-foreground">Reach out and our team will get back to you as soon as possible.</p>
          <div className="mt-8 space-y-4">
            <a href="mailto:hello@sqoolpilot.com" className="flex items-center gap-3 text-sm hover:text-primary">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center"><Mail className="h-5 w-5 text-primary" /></div>
              <div><p className="font-medium">General enquiries</p><p className="text-muted-foreground">hello@sqoolpilot.com</p></div>
            </a>
            <a href="mailto:support@sqoolpilot.com" className="flex items-center gap-3 text-sm hover:text-primary">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center"><MessageSquare className="h-5 w-5 text-primary" /></div>
              <div><p className="font-medium">Customer support</p><p className="text-muted-foreground">support@sqoolpilot.com</p></div>
            </a>
          </div>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5"><Label htmlFor="name">Name</Label><Input id="name" required value={form.name} onChange={update("name")} placeholder="Your name" /></div>
            <div className="space-y-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" required value={form.email} onChange={update("email")} placeholder="you@email.com" /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="school">School Name</Label><Input id="school" value={form.school} onChange={update("school")} placeholder="Your school's name" /></div>
          <div className="space-y-1.5"><Label htmlFor="subject">Subject</Label><Input id="subject" value={form.subject} onChange={update("subject")} placeholder="How can we help?" /></div>
          <div className="space-y-1.5"><Label htmlFor="message">Message</Label><Textarea id="message" required value={form.message} onChange={update("message")} rows={4} placeholder="Tell us a bit more..." /></div>
          <Button type="submit" className="w-full rounded-xl h-11">Send Message</Button>
          {sent && <p className="text-sm text-center text-emerald-600">Opening your email app...</p>}
        </form>
      </div>
    </section>
  );
}