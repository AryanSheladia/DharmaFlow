import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BookOpen, LineChart, Award, Play, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { mockQuizzes } from "@/data/mockData"; // ✅ use mock quizzes directly

type EnrolledCourse = {
  id: string;
  title: string;
  mentor?: string;
  category?: string;
  level?: string;
  thumbnail_url?: string;
};

type DashboardPayload = {
  enrolledCourses: EnrolledCourse[];
  progress: Record<string, number>;
  certificates: any[];
};

export default function Dashboard() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardPayload>({
    enrolledCourses: [],
    progress: {},
    certificates: [],
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiRequest("/dashboard", { requiresAuth: true });
        if (!cancelled && r) {
          setData({
            enrolledCourses: r.enrolledCourses ?? r.data?.enrolledCourses ?? [],
            progress: r.progress ?? r.data?.progress ?? {},
            certificates: r.certificates ?? r.data?.certificates ?? [],
          });
        }
      } catch (e: any) {
        console.error("Dashboard load failed:", e);
        toast.error(e?.message || "Failed to load dashboard");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const enrolledCount = data.enrolledCourses.length;
  const overallPercent = useMemo(() => {
    const vals = Object.values(data.progress).map((n) =>
      typeof n === "number" && isFinite(n) ? Math.max(0, Math.min(100, n)) : 0
    );
    if (vals.length === 0) return 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [data.progress]);

  if (loading) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Stat cards */}
        <div className="grid md:grid-cols-3 gap-5 mb-8">
          <Card>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Enrolled Courses</p>
                <BookOpen className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="mt-2 text-3xl font-semibold">{enrolledCount}</div>
              <p className="text-xs text-muted-foreground mt-1">Active learning paths</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Overall Progress</p>
                <LineChart className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="mt-2 text-3xl font-semibold">{overallPercent}%</div>
              <div className="mt-3">
                <Progress value={overallPercent} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-sm text-muted-foreground">Certificates</p>
                <Award className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="mt-2 text-3xl font-semibold">{data.certificates.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Completed achievements</p>
            </CardContent>
          </Card>
        </div>

        {/* Enrolled list */}
        <div className="space-y-5">
          {data.enrolledCourses.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-muted-foreground">
                You haven’t enrolled in any course yet.
              </CardContent>
            </Card>
          ) : (
            data.enrolledCourses.map((c, index) => {
              const pct = Math.max(0, Math.min(100, data.progress[c.id] ?? 0));

              // ✅ map directly by index
              const quiz = mockQuizzes[index % mockQuizzes.length];

              return (
                <Card key={c.id} className="overflow-hidden">
                  <CardContent className="p-0">
                    <div className="p-5 grid md:grid-cols-[160px_1fr_auto] gap-5 items-center">
                      {/* thumbnail */}
                      <div className="hidden md:block">
                        {c.thumbnail_url ? (
                          <img
                            src={c.thumbnail_url}
                            alt={c.title}
                            className="w-[160px] h-[100px] object-cover rounded-md border"
                          />
                        ) : (
                          <div className="w-[160px] h-[100px] rounded-md border grid place-items-center text-xs text-muted-foreground">
                            No Image
                          </div>
                        )}
                      </div>

                      {/* middle */}
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          {c.category && <Badge variant="outline">{c.category}</Badge>}
                          {c.level && <Badge variant="secondary">{c.level}</Badge>}
                        </div>
                        <div className="text-lg font-semibold leading-snug">{c.title}</div>
                        {c.mentor && (
                          <div className="text-sm text-muted-foreground">by {c.mentor}</div>
                        )}

                        {/* progress bar */}
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                            <span>Progress</span>
                            <span>{pct}%</span>
                          </div>
                          <Progress value={pct} />
                        </div>

                        {/* buttons */}
                        <div className="mt-3 flex items-center gap-2">
                          <Button
                            size="sm"
                            className="gap-2"
                            onClick={() => nav(`/learn/${c.id}`)}
                          >
                            <Play className="w-4 h-4" /> Continue
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-2"
                            onClick={() => nav(`/quiz/${quiz.id}`)} // ✅ always available
                          >
                            Take Quiz <ChevronRight className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
