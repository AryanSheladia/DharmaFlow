// src/pages/CourseDetail.tsx
import { useEffect, useMemo, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Clock, Users, Bookmark, ChevronLeft } from "lucide-react";
import { toast } from "sonner";

type AssetMeta = { url: string; resource_type?: "image" | "video" | "raw"; format?: string };
type Lesson = { title: string; content?: string; type?: "text" | "video" | "pdf" | "link"; asset?: AssetMeta };
type Section = { title: string; description?: string; lessons?: Lesson[] };
type Course = {
  _id: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  duration?: string;
  instructor_name?: string;
  is_published?: boolean;
  thumbnail_url?: string;
  sections?: Section[];
};

function isCloudinaryUrl(u?: string) {
  if (!u) return false;
  try { return new URL(u).host.includes("res.cloudinary.com"); } catch { return false; }
}
function withCloudinaryThumb(url: string, w = 1200, h = 600) {
  if (!isCloudinaryUrl(url)) return url;
  return url.replace(/(\/upload\/)(v\d+\/)?/, (_m, p1, p2 = "") => `${p1}c_fill,w_${w},h_${h},q_auto,f_auto/${p2}`);
}
function firstImageFromSections(sections?: Section[]) {
  if (!sections) return;
  for (const s of sections) {
    for (const l of s.lessons || []) {
      if (l?.asset?.url) return l.asset.url;
      if (l?.content && /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(l.content)) return l.content;
    }
  }
}

// ---- normalize helpers for apiRequest shapes ----
function pick<T = any>(obj: any, path: string): T | undefined {
  return path.split(".").reduce<any>((o, k) => (o && k in o ? o[k] : undefined), obj);
}
function readEnrolled(resp: any): boolean {
  // supports: { enrolled }, { data: { enrolled } }, { data: { data: { enrolled } } }
  return Boolean(
    pick(resp, "enrolled") ??
      pick(resp, "data.enrolled") ??
      pick(resp, "data.data.enrolled")
  );
}
function readCourse(resp: any): Course | null {
  // supports: { data: course }, { success:true,data:course }, { course }
  return (pick(resp, "data") as Course) ??
         (pick(resp, "data.data") as Course) ??
         (pick(resp, "course") as Course) ??
         null;
}

export default function CourseDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [course, setCourse] = useState<Course | null>(null);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [checkingEnroll, setCheckingEnroll] = useState(true);
  const [enrolling, setEnrolling] = useState(false);

  // Load course details
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiRequest(`/courses/${id}`, { method: "GET" });
        if (!cancelled) setCourse(readCourse(r));
      } catch {
        try {
          const all = await apiRequest("/courses", { method: "GET" });
          if (!cancelled && Array.isArray(all?.data)) {
            const found = (all.data as Course[]).find((c) => c._id === id) || null;
            setCourse(found);
          }
        } catch {}
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  // Check enrollment
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiRequest(`/courses/${id}/is-enrolled`, {
          method: "GET",
          requiresAuth: true,
        });
        if (!cancelled) setIsEnrolled(readEnrolled(r));
      } catch {
        // likely not logged in; keep false
      } finally {
        if (!cancelled) setCheckingEnroll(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  // Enroll / Continue handler
  const handlePrimaryAction = useCallback(async () => {
    if (!id) return;
    if (isEnrolled) {
      navigate(`/learn/${id}`);
      return;
    }
    try {
      setEnrolling(true);
      const r = await apiRequest(`/courses/${id}/enroll`, {
        method: "POST",
        requiresAuth: true,
      });
      const ok = readEnrolled(r);
      if (ok) {
        setIsEnrolled(true);
        toast.success("Enrolled! You can start learning now.");
      } else {
        toast.error("Failed to enroll");
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to enroll");
    } finally {
      setEnrolling(false);
    }
  }, [id, isEnrolled, navigate]);

  const heroUrl = useMemo(() => {
    if (!course) return undefined;
    const src = course.thumbnail_url || firstImageFromSections(course.sections);
    return src ? withCloudinaryThumb(src) : undefined;
  }, [course]);

  if (loading) {
    return <div className="min-h-[60vh] grid place-items-center">Loading...</div>;
  }
  if (!course) {
    return <div className="min-h-[60vh] grid place-items-center text-muted-foreground">Course not found</div>;
  }

  const primaryLabel = isEnrolled ? "Continue Learning" : "Enroll Now";

  return (
    <div className="min-h-screen py-6">
      {/* Back */}
      <div className="max-w-6xl mx-auto px-4">
        <Button variant="outline" className="gap-2 mb-4" onClick={() => navigate(-1)}>
          <ChevronLeft className="w-4 h-4" /> Back
        </Button>
      </div>

      {/* Layout */}
      <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-[2fr_1fr] gap-8">
        {/* Left */}
        <div>
          {/* Mobile hero */}
          <div className="mb-4 md:hidden">
            <div className="rounded-2xl overflow-hidden border bg-muted">
              {heroUrl ? (
                <img src={heroUrl} alt={course.title} className="w-full h-[220px] object-cover" />
              ) : (
                <div className="h-[220px] grid place-items-center text-muted-foreground">No thumbnail</div>
              )}
            </div>
          </div>

          <h1 className="text-3xl font-bold">{course.title}</h1>
          <p className="mt-2 text-muted-foreground">{course.description}</p>

          <div className="mt-3 flex flex-wrap gap-3 items-center text-sm">
            {course.category && <Badge variant="outline">{course.category}</Badge>}
            {course.difficulty && <Badge variant="secondary">{course.difficulty}</Badge>}
            {course.duration && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Clock className="w-4 h-4" /> {course.duration}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Users className="w-4 h-4" /> Open to all
            </span>
          </div>

          <div className="mt-5 flex items-center gap-3">
            {course.instructor_name && (
              <span className="text-sm text-muted-foreground">
                Instructor: <span className="font-medium">{course.instructor_name}</span>
              </span>
            )}
          </div>

          <Separator className="my-6" />

          <h2 className="text-xl font-semibold mb-3">Course Content</h2>
          {course.sections?.length ? (
            <div className="space-y-4">
              {course.sections!.map((sec, si) => (
                <Card key={si} className="border">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-medium">{sec.title}</p>
                        {sec.description && (
                          <p className="text-sm text-muted-foreground">{sec.description}</p>
                        )}
                      </div>
                      <Badge variant="secondary">{sec.lessons?.length || 0} lessons</Badge>
                    </div>
                    {!!sec.lessons?.length && (
                      <ul className="mt-3 space-y-2 text-sm">
                        {sec.lessons!.map((l, li) => (
                          <li key={li} className="flex items-center justify-between">
                            <span className="line-clamp-1">{l.title}</span>
                            {l.type && (
                              <span className="text-xs text-muted-foreground uppercase">{l.type}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No sections yet.</p>
          )}
        </div>

        {/* Right: sticky hero + actions */}
        <div className="md:sticky md:top-6 h-max space-y-4">
          <div className="hidden md:block rounded-2xl overflow-hidden border bg-muted">
            {heroUrl ? (
              <img src={heroUrl} alt={course.title} className="w-full h-[240px] object-cover" />
            ) : (
              <div className="h-[240px] grid place-items-center text-muted-foreground">No thumbnail</div>
            )}
          </div>

          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="text-2xl font-semibold">Free</div>
              <Button className="w-full" onClick={handlePrimaryAction} disabled={checkingEnroll || enrolling}>
                {primaryLabel}
              </Button>
              <Separator />
              <div className="text-sm text-muted-foreground space-y-1">
                <p>• Lifetime access</p>
                <p>• Self paced learning</p>
                <p>• Certificate on completion</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
