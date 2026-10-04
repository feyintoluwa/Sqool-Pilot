import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";

export default function usePaystackConfirmation(schoolId, onConfirmed) {
  const navigate = useNavigate();
  const urlParams = new URLSearchParams(window.location.search);
  const callbackReference = urlParams.get("reference") || urlParams.get("trxref");
  const savedReference = schoolId ? localStorage.getItem(`sqool-paystack-${schoolId}`) : null;
  const reference = callbackReference || savedReference;
  const [state, setState] = useState({ type: "idle", message: "" });
  const started = useRef("");
  const onConfirmedRef = useRef(onConfirmed);
  onConfirmedRef.current = onConfirmed;
  const check = async () => {
    if (!schoolId || !reference) return;
    setState({ type: "loading", message: "Checking your payment…" });
    try {
      const { data } = await base44.functions.invoke("verifySubscriptionPayment", { school_id: schoolId, reference });
      if (data.success || data.test_payment) {
        localStorage.removeItem(`sqool-paystack-${schoolId}`);
        await onConfirmedRef.current?.();
        const message = data.test_payment ? "Test payment confirmed. Your subscription has not changed." : data.applied === false ? "Payment confirmed. Your latest subscription remains unchanged." : "Payment confirmed. Your subscription is active.";
        setState({ type: data.test_payment ? "test" : "paid", message });
        if (callbackReference) navigate("/admin/subscription", { replace: true });
      } else {
        setState({ type: "pending", message: "Paystack has not confirmed this payment. Complete checkout, then check again." });
      }
    } catch (err) {
      setState({ type: "error", message: err.data?.error || err.response?.data?.error || "Payment could not be checked. Try again." });
    }
  };
  useEffect(() => {
    if (schoolId && callbackReference && started.current !== callbackReference) {
      started.current = callbackReference;
      check();
    }
  }, [schoolId, callbackReference]);
  return { reference, state, check };
}