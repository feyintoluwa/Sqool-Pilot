import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import { X, ChevronRight, CheckCircle2, Circle, Sparkles, MessageCircle, HelpCircle, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { ONBOARDING_STEPS, PAGE_CONTEXT_HELP, getGreeting } from "./onboardingConfig";

const TABS = [
  { id: "onboarding", label: "Get Started", icon: Sparkles },
  { id: "help", label: "Help", icon: HelpCircle },
  { id: "chat", label: "Ask AI", icon: MessageCircle },
];

function OnboardingTab({ user, steps, completedSteps, onStepComplete, onComplete, onNavigate }) {
  const remaining = steps.filter((s) => !completedSteps.includes(s.id));
  const done = steps.filter((s) => completedSteps.includes(s.id));
  const progress = Math.round((done.length / steps.length) * 100);

  return (
    <div className="flex flex-col gap-4">
      {/* Progress */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-medium text-muted-foreground">{done.length} of {steps.length} steps</span>
          <span className="text-xs font-semibold text-primary">{progress}%</span>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-primary rounded-full"
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
      </div>

      {/* Steps */}
      <div className="space-y-2">
        {steps.map((step) => {
          const isComplete = completedSteps.includes(step.id);
          return (
            <motion.div
              key={step.id}
              layout
              className={`rounded-xl border p-3 transition-colors ${
                isComplete ? "bg-emerald-50 border-emerald-200" : "bg-card border-border hover:border-primary/30"
              }`}
            >
              <div className="flex items-start gap-3">
                <span className="text-base mt-0.5">{step.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {isComplete
                      ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      : <Circle className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    }
                    <p className={`text-sm font-medium ${isComplete ? "line-through text-muted-foreground" : ""}`}>
                      {step.title}
                    </p>
                  </div>
                  {!isComplete && (
                    <p className="text-xs text-muted-foreground mt-0.5 ml-5">{step.description}</p>
                  )}
                </div>
              </div>
              {!isComplete && (
                <div className="flex gap-2 mt-2 ml-8">
                  <Button
                    size="sm"
                    className="h-7 text-xs rounded-lg"
                    onClick={() => { onStepComplete(step.id); onNavigate(step.route); }}
                  >
                    {step.action} <ChevronRight className="h-3 w-3 ml-1" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs rounded-lg text-muted-foreground"
                    onClick={() => onStepComplete(step.id)}
                  >
                    Mark done
                  </Button>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>

      {remaining.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-center"
        >
          <p className="text-emerald-700 font-semibold text-sm">🎉 You're all set!</p>
          <p className="text-emerald-600 text-xs mt-1">You've completed your onboarding.</p>
          <Button size="sm" className="mt-3 rounded-lg" onClick={onComplete}>Done</Button>
        </motion.div>
      )}

      {remaining.length > 0 && (
        <Button variant="ghost" size="sm" className="text-muted-foreground text-xs" onClick={onComplete}>
          Skip tour
        </Button>
      )}
    </div>
  );
}

function HelpTab({ currentPath }) {
  const helpText = PAGE_CONTEXT_HELP[currentPath] || "Navigate to any page and I'll show you relevant help here.";
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-primary/5 border border-primary/20 p-4">
        <p className="text-xs font-semibold text-primary mb-1 flex items-center gap-1.5">
          <HelpCircle className="h-3.5 w-3.5" /> Current page help
        </p>
        <p className="text-sm text-foreground leading-relaxed">{helpText}</p>
      </div>
      <div>
        <p className="text-xs font-semibold text-muted-foreground mb-2">Need more help?</p>
        <p className="text-xs text-muted-foreground">Switch to the <strong>Ask AI</strong> tab to chat with Pilot AI about anything.</p>
      </div>
    </div>
  );
}

const WHATSAPP_NUMBER = "2349120363518";
const CANT_ANSWER_PHRASES = [
  "i'm not sure",
  "i don't know",
  "i cannot help",
  "i can't help",
  "contact support",
  "i don't have",
  "i'm unable",
  "beyond my knowledge",
  "not able to answer",
  "please reach out",
];

function isUncertainResponse(text) {
  const lower = (text || "").toLowerCase();
  return CANT_ANSWER_PHRASES.some((p) => lower.includes(p));
}

function WhatsAppHandover() {
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hi, I need help with Sqool Pilot.")}`;
  return (
    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-3">
      <PhoneCall className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-emerald-800 mb-1">Need human support?</p>
        <p className="text-xs text-emerald-700 mb-2">Our support team is available on WhatsApp to help you.</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
        >
          <PhoneCall className="h-3 w-3" /> Chat on WhatsApp
        </a>
      </div>
    </div>
  );
}

function ChatTab({ user, currentPath }) {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showHandover, setShowHandover] = useState(false);

  useEffect(() => {
    const init = async () => {
      const name = user?.full_name?.split(" ")[0] || "there";
      const pathHelp = PAGE_CONTEXT_HELP[currentPath] ? `\n\nContext: User is on "${currentPath}".` : "";
      const conv = await base44.agents.createConversation({
        agent_name: "pilot_ai",
        metadata: { name: "Pilot AI Session" },
      });
      setConversation(conv);
      const greeting = `Hi ${name}! I'm Pilot AI 👋 I'm here to help.${pathHelp} What would you like to know?`;
      setMessages([{ role: "assistant", content: greeting }]);
    };
    init();
  }, []);

  useEffect(() => {
    if (!conversation?.id) return;
    const unsub = base44.agents.subscribeToConversation(conversation.id, (data) => {
      const msgs = data.messages || [];
      setMessages(msgs);
      setSending(false);
      // Check last assistant message for uncertainty
      const lastAssistant = [...msgs].reverse().find((m) => m.role === "assistant");
      if (lastAssistant && isUncertainResponse(lastAssistant.content)) {
        setShowHandover(true);
      }
    });
    return unsub;
  }, [conversation?.id]);

  const send = async () => {
    if (!input.trim() || !conversation || sending) return;
    setSending(true);
    setShowHandover(false);
    const msg = input.trim();
    setInput("");
    await base44.agents.addMessage(conversation, { role: "user", content: msg });
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto space-y-3 mb-3 max-h-56 pr-1">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
              m.role === "user"
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-foreground"
            }`}>
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-2xl px-3 py-2">
              <div className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <motion.div key={i} className="w-1.5 h-1.5 bg-muted-foreground rounded-full"
                    animate={{ y: [0, -4, 0] }}
                    transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        {showHandover && <WhatsAppHandover />}
      </div>
      <div className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Ask anything…"
          className="flex-1 h-9 rounded-xl border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
        />
        <Button size="sm" className="h-9 rounded-xl" onClick={send} disabled={sending || !input.trim()}>
          Send
        </Button>
      </div>
    </div>
  );
}

export default function PilotAIPanel({ user, isOpen, onClose, onComplete, markStepComplete, schoolName }) {
  const [activeTab, setActiveTab] = useState("onboarding");
  const location = useLocation();
  const navigate = useNavigate();

  const role = user?.app_role;
  const steps = ONBOARDING_STEPS[role] || ONBOARDING_STEPS.admin;
  const completedSteps = user?.onboarding_steps_completed || [];
  const isOnboarded = user?.has_completed_onboarding;

  // Switch to help tab if already onboarded
  useEffect(() => {
    if (isOnboarded) setActiveTab("help");
  }, [isOnboarded]);

  const firstName = user?.full_name?.split(" ")[0] || "there";
  const greeting = getGreeting(user, schoolName);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop for mobile */}
          <motion.div
            className="fixed inset-0 bg-black/20 z-40 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.div
            className="fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-96 bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            style={{ maxHeight: "80vh" }}
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
          >
            {/* Header */}
            <div className="bg-primary px-4 py-3 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-xl bg-white/20 flex items-center justify-center">
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <div>
                  <p className="text-white font-semibold text-sm leading-tight">Pilot AI</p>
                  <p className="text-white/70 text-[11px]">Your Sqool Pilot assistant</p>
                </div>
              </div>
              <button onClick={onClose} className="text-white/70 hover:text-white transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Greeting — only for new users */}
            {!isOnboarded && (
              <div className="px-4 py-3 border-b border-border bg-primary/5 shrink-0">
                <p className="text-sm text-foreground leading-relaxed">{greeting}</p>
              </div>
            )}

            {/* Tabs */}
            <div className="flex border-b border-border shrink-0">
              {TABS.filter((t) => isOnboarded ? t.id !== "onboarding" : true).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-colors ${
                      activeTab === tab.id
                        ? "text-primary border-b-2 border-primary"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto p-4">
              {activeTab === "onboarding" && !isOnboarded && (
                <OnboardingTab
                  user={user}
                  steps={steps}
                  completedSteps={completedSteps}
                  onStepComplete={markStepComplete}
                  onComplete={onComplete}
                  onNavigate={(route) => { navigate(route); onClose(); }}
                />
              )}
              {activeTab === "help" && (
                <HelpTab currentPath={location.pathname} />
              )}
              {activeTab === "chat" && (
                <ChatTab user={user} currentPath={location.pathname} />
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}