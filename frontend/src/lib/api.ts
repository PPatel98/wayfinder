export const API_URL = "http://localhost:8000";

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