// src/utils/api.ts

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string) || "http://localhost:5000/api";

interface ApiRequestOptions extends RequestInit {
  requiresAuth?: boolean;
  /** Optional: force FormData handling; otherwise we auto-detect */
  isFormData?: boolean;
  /** Keep as BodyInit|string|null so callers can pass JSON.stringify(...) or FormData */
  body?: BodyInit | null;
}

type ApiError = {
  status: number;
  message: string;
  errors?: unknown[];
};

const getToken = () => localStorage.getItem("authToken");
const setToken = (t: string | null) =>
  t ? localStorage.setItem("authToken", t) : localStorage.removeItem("authToken");
const setUser = (u: unknown | null) =>
  u ? localStorage.setItem("user", JSON.stringify(u)) : localStorage.removeItem("user");

export const apiRequest = async (
  endpoint: string,
  options: ApiRequestOptions = {}
) => {
  const {
    requiresAuth = false,
    headers = {},
    body = null,
    isFormData: isFormDataFlag,
    ...rest
  } = options;

  // detect FormData unless explicitly forced
  const isFormData =
    isFormDataFlag ?? (typeof FormData !== "undefined" && body instanceof FormData);

  // Build headers:
  // - If FormData, DO NOT set Content-Type (browser sets boundary)
  // - If we do have a body and it's not FormData, set JSON content type (callers already stringified)
  const requestHeaders: HeadersInit = {
    ...(isFormData || body == null ? {} : { "Content-Type": "application/json" }),
    ...headers,
  };

  if (requiresAuth) {
    const token = getToken();
    if (!token) {
      const err: ApiError = { status: 401, message: "No authentication token found" };
      throw err;
    }
    (requestHeaders as Record<string, string>)["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...rest,
    headers: requestHeaders,
    // IMPORTANT: we do NOT transform body here.
    // - Pass JSON.stringify(...) from the caller for JSON
    // - Pass FormData directly for uploads
    body,
  });

  // Safely parse JSON, even for 204/empty
  const data = await res.json().catch(() => ({} as Record<string, unknown>));

  if (!res.ok) {
    // On 401/403, clear stale auth locally so UI can react
    if (res.status === 401 || res.status === 403) {
      setToken(null);
      setUser(null);
    }
    const err: ApiError = {
      status: res.status,
      message: (data as any)?.message || (data as any)?.error || "Request failed",
      errors: (data as any)?.errors || [],
    };
    throw err;
  }

  return data;
};

/* ---------------- AUTH API ---------------- */
export const authAPI = {
  login: (email: string, password: string) =>
    apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  signup: (
    name: string,
    email: string,
    password: string,
    confirmPassword: string,
    role?: "user" | "mentor"
  ) =>
    apiRequest("/auth/signup", {
      method: "POST",
      body: JSON.stringify({ name, email, password, confirmPassword, role }),
    }),

  getCurrentUser: () =>
    apiRequest("/auth/me", {
      method: "GET",
      requiresAuth: true,
    }),

  setSession: (user: any, token: string) => {
    setUser(user);
    setToken(token);
  },
  clearSession: () => {
    setUser(null);
    setToken(null);
  },
};

/* ---------------- COURSES (public/student) ---------------- */
export const courseAPI = {
  list: () => apiRequest("/courses", { method: "GET" }),
  getById: (id: string) => apiRequest(`/courses/${id}`, { method: "GET" }),
};

/* ---------------- MENTOR (mentor-only) ---------------- */
export const mentorAPI = {
  myCourses: () => apiRequest("/mentor/courses", { method: "GET", requiresAuth: true }),

  createCourse: (payload: {
    title: string;
    description: string;
    category?: string;
    difficulty?: string;
    duration?: string;
    instructor_name?: string;
    is_published?: boolean;
  }) =>
    apiRequest("/mentor/courses", {
      method: "POST",
      requiresAuth: true,
      body: JSON.stringify(payload),
    }),

  updateCourse: (
    id: string,
    payload: Partial<{
      title: string;
      description: string;
      category?: string;
      difficulty?: string;
      duration?: string;
      instructor_name?: string;
      is_published?: boolean;
    }>
  ) =>
    apiRequest(`/mentor/courses/${id}`, {
      method: "PUT",
      requiresAuth: true,
      body: JSON.stringify(payload),
    }),

  deleteCourse: (id: string) =>
    apiRequest(`/mentor/courses/${id}`, {
      method: "DELETE",
      requiresAuth: true,
    }),

  addSection: (courseId: string, payload: { title: string; description?: string }) =>
    apiRequest(`/mentor/courses/${courseId}/sections`, {
      method: "POST",
      requiresAuth: true,
      body: JSON.stringify(payload),
    }),

  addLesson: (
    courseId: string,
    sectionIndex: number,
    payload: {
      title: string;
      content?: string;
      type?: "text" | "video" | "pdf" | "link";
      duration?: string;
      resourceUrl?: string;
    }
  ) =>
    apiRequest(`/mentor/courses/${courseId}/sections/${sectionIndex}/lessons`, {
      method: "POST",
      requiresAuth: true,
      body: JSON.stringify(payload),
    }),
};

/* ---------------- Small helpers ---------------- */
export const getAuthToken = getToken;
export const clearAuthLocal = () => {
  setToken(null);
  setUser(null);
};
