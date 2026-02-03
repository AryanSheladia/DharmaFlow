import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { toast } from "sonner";

/* ------------ Types ------------ */
type Lesson = {
  title: string;
  content?: string;
  type?: "video" | "text" | "pdf" | "link";
  resourceUrl?: string;
  duration?: string;
};

type Section = {
  title: string;
  description?: string;
  lessons?: Lesson[];
};

type GatedContent = {
  courseId: string;
  title: string;
  sections: Section[];
};

type Module = {
  id: string;
  title: string;
  description?: string;
  kind: "video" | "text" | "pdf" | "link";
  url?: string;
  notes?: string;
  duration?: string;
  order: number;
  unlocked: boolean;
  completed: boolean;
};

/* ------------ Helpers ------------ */
const keyFor = (courseId: string, moduleId: string) => `learn::${courseId}::${moduleId}`;

function extractYouTubeId(url: string) {
  const m = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/))([\w-]{11})/
  );
  return m ? m[1] : "";
}

function ensureYouTubeAPI(): Promise<void> {
  return new Promise((resolve) => {
    const w = window as any;
    if (w.YT && w.YT.Player) return resolve();
    if (document.getElementById("youtube-iframe-api")) {
      w.onYouTubeIframeAPIReady = () => resolve();
      return;
    }
    const tag = document.createElement("script");
    tag.id = "youtube-iframe-api";
    tag.src = "https://www.youtube.com/iframe_api";
    w.onYouTubeIframeAPIReady = () => resolve();
    document.head.appendChild(tag);
  });
}

/* ------------ Page ------------ */
export default function LearnCourse() {
  const { id: courseId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<any>(null);
  const ytIntervalRef = useRef<any>(null);

  const [loading, setLoading] = useState(true);
  const [courseTitle, setCourseTitle] = useState("");
  const [modules, setModules] = useState<Module[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);

  const [currentTab, setCurrentTab] =
    useState<"overview" | "resources" | "discussion">("overview");
  const [playedSeconds, setPlayedSeconds] = useState(0);
  const [checkboxComplete, setCheckboxComplete] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!courseId) return;
        const r = await apiRequest(`/courses/${courseId}/content`, {
          method: "GET",
          requiresAuth: true,
        });
        const payload = (r?.data || r) as GatedContent;
        if (!payload || !Array.isArray(payload.sections))
          throw new Error("Invalid content");

        const flat: Module[] = [];
        let order = 0;
        payload.sections.forEach((sec, si) => {
          (sec.lessons || []).forEach((l, li) => {
            const kind = (l.type || "text") as Module["kind"];
            const id = `${si}:${li}`;
            const url =
              kind === "video" || kind === "pdf" || kind === "link"
                ? l.resourceUrl || l.content || ""
                : undefined;
            flat.push({
              id,
              order: order++,
              title: l.title,
              description: sec.description || "",
              kind,
              url,
              notes: kind === "text" ? l.content || "" : undefined,
              duration: l.duration,
              unlocked: false,
              completed: false,
            });
          });
        });

        // restore state
        flat.forEach((m, idx) => {
          const saved = localStorage.getItem(keyFor(courseId, m.id));
          if (saved === "completed") m.completed = true;
          if (idx === 0) m.unlocked = true;
          else m.unlocked = flat[idx - 1].completed;
        });

        if (!cancelled) {
          setCourseTitle(payload.title);
          setModules(flat);
          setCurrentIdx(0);
          setLoading(false);
          setCheckboxComplete(flat[0]?.completed || false);
          setPlayedSeconds(0);
        }
      } catch (e: any) {
        console.error(e);
        toast.error(e?.message || "Failed to load course content");
        setLoading(false);
        navigate(-1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [courseId, navigate]);

  const current = modules[currentIdx];

  const overallPercent = useMemo(() => {
    if (!modules.length) return 0;
    const done = modules.filter((m) => m.completed).length;
    return Math.round((done / modules.length) * 100);
  }, [modules]);

  /* ------------ YouTube lifecycle ------------ */
  useEffect(() => {
    if (ytIntervalRef.current) {
      clearInterval(ytIntervalRef.current);
      ytIntervalRef.current = null;
    }
    if (ytPlayerRef.current?.destroy) {
      try {
        ytPlayerRef.current.destroy();
      } catch {}
      ytPlayerRef.current = null;
    }

    if (!current || current.kind !== "video" || !current.url) return;
    const videoId = extractYouTubeId(current.url);
    if (!videoId || !ytContainerRef.current) return;

    let cancelled = false;
    (async () => {
      await ensureYouTubeAPI();
      if (cancelled || !ytContainerRef.current) return;

      const YT = (window as any).YT;
      ytPlayerRef.current = new YT.Player(ytContainerRef.current, {
        width: "100%",
        height: "100%",
        videoId,
        playerVars: { controls: 1, modestbranding: 1, rel: 0 },
        events: {
          onReady: () => {
            if (courseId) {
              const saved = localStorage.getItem(keyFor(courseId, current.id));
              const sec = saved && saved !== "completed" ? parseFloat(saved) : 0;
              if (sec > 0) {
                try {
                  ytPlayerRef.current.seekTo(sec, true);
                } catch {}
              }
            }
            ytIntervalRef.current = setInterval(() => {
              const p = ytPlayerRef.current;
              if (!p || typeof p.getCurrentTime !== "function") return;
              const secs = p.getCurrentTime() || 0;
              setPlayedSeconds(secs);
              if (courseId && Math.floor(secs) % 10 === 0) {
                localStorage.setItem(keyFor(courseId, current.id), String(secs));
              }
              const dur =
                typeof p.getDuration === "function" ? p.getDuration() || 0 : 0;
              if (dur > 0 && secs / dur >= 0.9 && !current.completed) {
                markComplete();
              }
            }, 1000);
          },
        },
      });
    })();

    return () => {
      cancelled = true;
      if (ytIntervalRef.current) {
        clearInterval(ytIntervalRef.current);
        ytIntervalRef.current = null;
      }
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, current?.url, current?.kind]);

  /* ------------ handlers ------------ */
  const handleChangeModule = (idx: number) => {
    if (!modules[idx]) return;
    if (!modules[idx].unlocked) return;
    setCurrentIdx(idx);
    setCheckboxComplete(modules[idx].completed);
    setPlayedSeconds(0);
  };

  const markComplete = () => {
    if (!courseId || !current) return;
    const next = [...modules];
    next[currentIdx] = { ...current, completed: true };
    if (next[currentIdx + 1]) next[currentIdx + 1].unlocked = true;
    setModules(next);
    setCheckboxComplete(true);
    localStorage.setItem(keyFor(courseId, current.id), "completed");
  };

  const handlePrevious = () => currentIdx > 0 && handleChangeModule(currentIdx - 1);
  const handleNext = () =>
    modules[currentIdx + 1]?.unlocked && handleChangeModule(currentIdx + 1);

  /* ------------ main content ------------ */
  const renderMainContent = () => {
    if (!current) return null;

    // YouTube (via API)
    if (current.kind === "video" && current.url && extractYouTubeId(current.url)) {
      return (
        <div
          className="relative rounded-lg overflow-hidden mb-6 bg-black shadow-sm"
          style={{ paddingTop: "56.25%" }}
        >
          <div ref={ytContainerRef} className="absolute inset-0 w-full h-full" />
        </div>
      );
    }

    // Generic iframe video (rare)
    if (current.kind === "video" && current.url) {
      return (
        <div
          className="relative rounded-lg overflow-hidden mb-6 bg-black shadow-sm"
          style={{ paddingTop: "56.25%" }}
        >
          <iframe
            className="absolute inset-0 w-full h-full"
            src={current.url}
            title={current.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }

    // PDF viewer with fallback
    if (current.kind === "pdf" && current.url) {
      const pdfUrl = current.url;
      return (
        <div className="rounded-lg overflow-hidden border bg-white shadow-sm mb-6">
          <object
            key={pdfUrl}
            data={`${pdfUrl}#toolbar=1&navpanes=0&view=FitH`}
            type="application/pdf"
            className="w-full h-[78vh]"
          >
            <iframe
              title={current.title}
              className="w-full h-[78vh]"
              src={`https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(
                pdfUrl
              )}`}
              allow="fullscreen"
            />
          </object>
        </div>
      );
    }

    // External resource link (small card)
    if (current.kind === "link" && current.url) {
      return (
        <div className="rounded-lg border bg-white shadow-sm mb-6 p-5">
          <a
            href={current.url}
            target="_blank"
            rel="noreferrer"
            className="text-amber-600 underline"
          >
            Open resource ↗
          </a>
        </div>
      );
    }

    // TEXT lessons — remove the top white content box
    if (current.kind === "text") {
      return null;
    }

    return null;
  };

  /* ------------ render ------------ */
  if (loading) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground">
        Loading…
      </div>
    );
  }
  if (!current) {
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground">
        No lessons available.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#fff,rgba(255,255,255,0.6))]">
      <div className="max-w-7xl mx-auto px-4 py-6 flex gap-6">
        {/* Main */}
        <div className="flex-1">
          <div className="bg-white border shadow-sm rounded-xl p-6">
            {renderMainContent()}

            {/* Title + Tabs (for TEXT lessons, this is all that shows above the fold) */}
            <h2 className="text-2xl font-bold mb-2">{current.title}</h2>

            <div className="flex border-b mb-4">
              {(["overview", "resources", "discussion"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setCurrentTab(t)}
                  className={`px-4 py-2 font-medium transition-colors -mb-px ${
                    currentTab === t
                      ? "text-amber-600 border-b-2 border-amber-600"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            <div className="min-h-[140px]">
              {currentTab === "overview" && (
                <div className="prose max-w-none">
                  {current.notes ? (
                    <div className="whitespace-pre-line">{current.notes}</div>
                  ) : (
                    <p className="text-muted-foreground">
                      No notes available for this lesson.
                    </p>
                  )}
                </div>
              )}

              {currentTab === "resources" && (
                <div className="text-foreground space-y-2">
                  {current.kind === "pdf" && current.url && (
                    <p>
                      PDF:&nbsp;
                      <a
                        href={current.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-amber-600"
                      >
                        Open in new tab
                      </a>
                    </p>
                  )}
                  {current.kind === "link" && current.url && (
                    <p>
                      Resource:&nbsp;
                      <a
                        href={current.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-amber-600"
                      >
                        Visit link
                      </a>
                    </p>
                  )}
                  {current.kind === "text" && (
                    <p className="text-muted-foreground text-sm">
                      No downloadable resources for this lesson.
                    </p>
                  )}
                </div>
              )}

              {currentTab === "discussion" && (
                <div className="text-muted-foreground">
                  Discussion feature coming soon!
                </div>
              )}
            </div>

            {/* Navigation + Complete */}
            <div className="flex items-center justify-between mt-6 pt-6 border-t">
              <button
                onClick={handlePrevious}
                disabled={currentIdx === 0}
                className={`px-5 py-2 rounded-lg font-medium transition-opacity ${
                  currentIdx === 0
                    ? "bg-muted text-muted-foreground cursor-not-allowed"
                    : "bg-amber-500 text-white hover:opacity-90"
                }`}
              >
                Previous
              </button>

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id="complete"
                  checked={checkboxComplete || current.completed}
                  onChange={markComplete}
                  className="w-5 h-5 accent-amber-600"
                />
                <label htmlFor="complete" className="font-medium">
                  Mark as Complete
                </label>
              </div>

              <button
                onClick={handleNext}
                disabled={!modules[currentIdx + 1]?.unlocked}
                className={`px-5 py-2 rounded-lg font-medium transition-opacity ${
                  !modules[currentIdx + 1]?.unlocked
                    ? "bg-muted text-muted-foreground cursor-not-allowed"
                    : "bg-amber-500 text-white hover:opacity-90"
                }`}
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <aside className="w-[320px] shrink-0">
          <div className="bg-white border shadow-sm rounded-xl p-6 sticky top-6">
            <Link
              to="/dashboard"
              className="inline-flex items-center text-muted-foreground hover:text-amber-600 mb-4"
            >
              <svg
                className="w-5 h-5 mr-2"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Back to Dashboard
            </Link>

            <h2 className="text-xl font-bold mb-3">{courseTitle || "Course"}</h2>

            {/* Progress */}
            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <span className="text-sm text-muted-foreground">Course Progress</span>
                <span className="text-sm font-semibold">{overallPercent}%</span>
              </div>
              <div className="w-full bg-muted rounded-full h-2">
                <div
                  className="bg-amber-500 h-2 rounded-full transition-all"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>
            </div>

            <h3 className="text-base font-semibold mb-3">Lessons</h3>
            <div className="space-y-2">
              {modules.map((m, idx) => {
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={m.id}
                    onClick={() => handleChangeModule(idx)}
                    className={`w-full text-left p-4 rounded-lg transition-all border ${
                      isCurrent
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : m.unlocked
                        ? "bg-white hover:bg-amber-50 border-muted"
                        : "bg-muted text-muted-foreground cursor-not-allowed"
                    }`}
                  >
                    <div className="flex items-start justify-between mb-1">
                      <div className="flex items-center gap-2">
                        {!m.unlocked && (
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                            />
                          </svg>
                        )}

                        {m.completed && m.unlocked && (
                          <svg
                            className="w-4 h-4 text-amber-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        )}

                        {isCurrent && m.unlocked && !m.completed && (
                          <svg
                            className="w-4 h-4 text-amber-600"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                            />
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                          </svg>
                        )}

                        <span className="font-medium">{m.title}</span>
                      </div>

                      <span className="text-xs opacity-75">{m.duration || ""}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
