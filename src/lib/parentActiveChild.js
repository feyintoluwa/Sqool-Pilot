import { useSyncExternalStore } from "react";

const STORAGE_KEY = "sqool_parent_active_child";
const listeners = new Set();

function readInitial() {
  try {
    if (typeof window === "undefined") return { childId: null, schoolId: null, schoolName: null };
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return { childId: null, schoolId: null, schoolName: null };
    const parsed = JSON.parse(raw);
    return {
      childId: parsed?.childId || null,
      schoolId: parsed?.schoolId || null,
      schoolName: parsed?.schoolName || null,
    };
  } catch {
    return { childId: null, schoolId: null, schoolName: null };
  }
}

let currentSelection = readInitial();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getParentSelection() {
  return currentSelection;
}

export function setParentSelection(next) {
  const updated = {
    childId: next?.childId ?? null,
    schoolId: next?.schoolId ?? null,
    schoolName: next?.schoolName ?? null,
  };
  if (
    updated.childId === currentSelection.childId &&
    updated.schoolId === currentSelection.schoolId &&
    updated.schoolName === currentSelection.schoolName
  ) {
    return;
  }
  currentSelection = updated;
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    }
  } catch {
    // ignore storage quota errors
  }
  emit();
}

export function clearParentSelection() {
  currentSelection = { childId: null, schoolId: null, schoolName: null };
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  emit();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useParentSelection() {
  return useSyncExternalStore(subscribe, getParentSelection, getParentSelection);
}
