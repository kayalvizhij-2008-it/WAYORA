import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase is optional. When VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are
 * missing, WAYORA runs on the local API only and this module stays inert.
 * Only the anon key ever reaches the browser. The service-role key stays on
 * the server.
 */
const url = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

export const supabaseConfigured = Boolean(url && anonKey);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url, anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
  : null;

export interface CloudBarrierInput {
  title: string;
  category: string;
  severity: "low" | "medium" | "high";
  description: string;
  lat: number;
  lng: number;
}

export interface CloudResult {
  ok: boolean;
  message: string;
  barrierId?: string;
}

function friendlyError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("invalid login")) return "That email and password do not match an account.";
  if (text.includes("already registered")) return "This email already has an account. Sign in instead.";
  if (text.includes("row-level security")) return "This account may not change that record.";
  if (text.includes("failed to fetch")) return "No connection to the cloud service right now.";
  return message;
}

export async function cloudSignUp(name: string, email: string, password: string, language: string) {
  if (!supabase) throw new Error("Cloud sign-in is not configured.");
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: name, language } },
  });
  if (error) throw new Error(friendlyError(error.message));
  if (!data.session) {
    throw new Error("Account created. Check your email to confirm it, then sign in.");
  }
  return data.session;
}

export async function cloudSignIn(email: string, password: string) {
  if (!supabase) throw new Error("Cloud sign-in is not configured.");
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyError(error.message));
  return data.session;
}

export async function cloudSignOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut().catch(() => undefined);
}

export async function cloudProfile() {
  if (!supabase) return null;
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, language, twin_mode")
    .eq("id", userId)
    .maybeSingle();
  if (error) return null;
  return data;
}

export async function cloudSaveProfile(patch: {
  display_name?: string;
  language?: string;
  twin_mode?: string;
}) {
  if (!supabase) return { ok: false, message: "Cloud sign-in is not configured." };
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return { ok: false, message: "Sign in to save your profile." };
  const { error } = await supabase
    .from("profiles")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) return { ok: false, message: friendlyError(error.message) };
  return { ok: true, message: "Profile saved." };
}

/** Upload one evidence photo into the private bucket, under the user's folder. */
async function uploadPhoto(file: File): Promise<string | null> {
  if (!supabase) return null;
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return null;
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().slice(0, 4);
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("barrier-photos").upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || "image/jpeg",
  });
  if (error) return null;
  return path;
}

/**
 * Mirror a barrier report into Supabase. The local API stays the source for
 * the map; this copy gives the report an owner and a home in the cloud.
 */
export async function cloudCreateBarrier(
  input: CloudBarrierInput,
  photo?: File | null
): Promise<CloudResult> {
  if (!supabase) return { ok: false, message: "Cloud is not configured." };
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) return { ok: false, message: "Sign in to save this report to your account." };

  const { data, error } = await supabase
    .from("barriers")
    .insert({
      user_id: userId,
      title: input.title.slice(0, 200),
      category: input.category,
      severity: input.severity,
      description: input.description,
      lat: input.lat,
      lng: input.lng,
      status: "published",
    })
    .select("id")
    .single();

  if (error) return { ok: false, message: friendlyError(error.message) };

  const barrierId = data?.id as string | undefined;
  if (barrierId && photo) {
    const path = await uploadPhoto(photo);
    if (path) {
      await supabase
        .from("barrier_photos")
        .insert({ barrier_id: barrierId, user_id: userId, storage_path: path });
    }
  }
  return { ok: true, message: "Saved to your account.", barrierId };
}

/** Signed link for a private photo, valid for one minute. */
export async function cloudPhotoLink(storagePath: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.storage
    .from("barrier-photos")
    .createSignedUrl(storagePath, 60);
  if (error) return null;
  return data?.signedUrl ?? null;
}
