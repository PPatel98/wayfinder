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