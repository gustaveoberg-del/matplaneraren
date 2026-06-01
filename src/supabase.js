import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://hnqrykoinbdtwflypihs.supabase.co";

const supabaseAnonKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhucXJ5a29pbmJkdHdmbHlwaWhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyNjM0OTIsImV4cCI6MjA5NTgzOTQ5Mn0.-iH0WjwtnOTiNtFai6xk61DoAQDRFmULWPQm9wZ0eLo";

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);