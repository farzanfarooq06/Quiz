export type Profile = {
  id: string;
  full_name: string;
  email: string;
  role: "admin" | "student";
};

export type Quiz = {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  duration_minutes: number;
  status: "draft" | "scheduled" | "live" | "completed";
};

export type Question = {
  id: string;
  quiz_id: string;
  prompt: string;
  options: string[];
  correct_option: number;
  points: number;
  position: number;
};

export type Attempt = {
  id: string;
  quiz_id: string;
  student_id: string;
  score: number;
  completed_at: string | null;
  elapsed_seconds: number | null;
  assisted: boolean;
};
