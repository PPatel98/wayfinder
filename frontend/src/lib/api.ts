import { useCallback, useEffect, useRef } from "react";
import { useAuth } from "@clerk/nextjs";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
export const KID_MODE_KEY = "wayfinder_kid_mode";

// Use in any client component: apiFetch("/kids") sends the login token automatically.
// `ready` is true once Clerk has loaded and the user is signed in; wait for it before fetching.
export function useApiFetch() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const getTokenRef = useRef(getToken);
  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  const apiFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = await getTokenRef.current();
    return fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
    });
  }, []);

  return { apiFetch, ready: Boolean(isLoaded && isSignedIn) };
}

export type Kid = {
  id: number;
  name: string;
  age: number;
  grade: string | null;
};

export type Homework = {
  id: number;
  title: string;
  details: string | null;
  assigned_date: string;
};

export type Summary = {
  id: number;
  homework_id: number;
  content: string;
  created_at: string;
};

// Today's date in the browser's own timezone, as YYYY-MM-DD.
// (Not toISOString(): that converts to UTC, which is the bug we are fixing.)
export function todayLocal(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}