// src/pages/mentor/ManageCourseContent.tsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { ChevronLeft, ListPlus, Save, Undo2 } from "lucide-react";

interface Lesson {
  title: string;
  content?: string;
  type?: "text" | "video" | "pdf" | "link";
  duration?: string;
  resourceUrl?: string;
}
interface Section {
  title: string;
  description?: string;
  lessons?: Lesson[];
}
interface Course {
  _id: string;
  title: string;
  description: string;
  is_published: boolean;
  sections?: Section[];
}

/* ---------------- Cloudinary helpers ---------------- */

// Call your backend signer (note: NO extra '/api'—apiRequest already prefixes VITE_API_BASE_URL)
async function getSignature(folder?: string) {
  const res = await apiRequest("/sign-upload", {
    method: "POST",
    requiresAuth: true,
    body: JSON.stringify({ folder: folder || "dharmaflow/uploads" }),
  });
  // support {data:{...}} or plain object
  return (res as any)?.data ?? res;
}

// Upload to Cloudinary using the "auto" endpoint so PDFs/images/videos all work
async function uploadToCloudinary(file: File): Promise<string> {
  const { timestamp, folder, signature, apiKey, cloudName } = await getSignature();

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", String(apiKey));
  form.append("timestamp", String(timestamp));
  form.append("signature", String(signature));
  form.append("folder", String(folder));

  const endpoint = `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`;
  const r = await fetch(endpoint, { method: "POST", body: form });
  const json = await r.json();

  if (!r.ok || !json.secure_url) {
    console.error("Cloudinary upload error:", json);
    throw new Error(json?.error?.message || "Upload failed");
  }
  return json.secure_url; // store in lesson.content
}

export default function ManageCourseContent() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);

  // Local draft (not persisted until "Save changes")
  const [draftSections, setDraftSections] = useState<Section[]>([]);
  const [dirty, setDirty] = useState(false);

  // Add forms
  const [sectionTitle, setSectionTitle] = useState("");
  const [sectionDesc, setSectionDesc] = useState("");
  const [lessonTitle, setLessonTitle] = useState("");
  const [lessonContent, setLessonContent] = useState("");
  const [lessonType, setLessonType] = useState<"text" | "video" | "pdf" | "link">("text");
  const [selectedSectionIndex, setSelectedSectionIndex] = useState(0);

  // UI-only file pick state
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [selectedFilename, setSelectedFilename] = useState<string>("");

  const hasSections = useMemo(() => (draftSections?.length || 0) > 0, [draftSections]);

  const load = async () => {
    try {
      const res = await apiRequest("/mentor/courses", { requiresAuth: true });
      const found = (res?.data as Course[] | undefined)?.find((c) => c._id === id)
        || (res as Course[])?.find?.((c) => c._id === id)
        || null;

      setCourse(found);
      const initial = found?.sections ? JSON.parse(JSON.stringify(found.sections)) : [];
      setDraftSections(initial);
      setDirty(false);
      if (initial.length > 0) setSelectedSectionIndex(0);
    } catch (e: any) {
      toast.error(e?.message || "Failed to load course");
      navigate("/mentor");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  /* ----------------------- Local draft mutations ----------------------- */
  const addSectionLocal = () => {
    if (!sectionTitle.trim()) return toast.error("Section title required");
    setDraftSections((prev) => [
      ...prev,
      { title: sectionTitle.trim(), description: sectionDesc.trim(), lessons: [] },
    ]);
    setSectionTitle("");
    setSectionDesc("");
    setDirty(true);
  };

  const addLessonLocal = () => {
    if (!hasSections) return toast.error("Create a section first");
    if (!lessonTitle.trim()) return toast.error("Lesson title required");

    setDraftSections((prev) => {
      const copy = prev.map((s) => ({ ...s, lessons: [...(s.lessons || [])] }));
      copy[selectedSectionIndex].lessons = copy[selectedSectionIndex].lessons || [];
      copy[selectedSectionIndex].lessons!.push({
        title: lessonTitle.trim(),
        content: lessonContent.trim(), // Cloudinary URL or text
        type: lessonType,
      });
      return copy;
    });
    setLessonTitle("");
    setLessonContent("");
    setSelectedFilename("");
    setDirty(true);
  };

  const deleteSectionLocal = (sectionIndex: number) => {
    setDraftSections((prev) => {
      const copy = prev.map((s) => ({ ...s, lessons: [...(s.lessons || [])] }));
      copy.splice(sectionIndex, 1);
      return copy;
    });
    if (selectedSectionIndex >= draftSections.length - 1) {
      setSelectedSectionIndex(Math.max(0, selectedSectionIndex - 1));
    }
    setDirty(true);
  };

  const deleteLessonLocal = (sectionIndex: number, lessonIndex: number) => {
    setDraftSections((prev) => {
      const copy = prev.map((s) => ({ ...s, lessons: [...(s.lessons || [])] }));
      const lessons = copy[sectionIndex].lessons || [];
      lessons.splice(lessonIndex, 1);
      copy[sectionIndex].lessons = lessons;
      return copy;
    });
    setDirty(true);
  };

  /* ----------------------- Save / Cancel ----------------------- */
  const saveAll = async () => {
    if (!dirty) return toast.message("No changes to save");
    try {
      // Preferred bulk route
      await apiRequest(`/mentor/courses/${id}/sections-bulk`, {
        method: "PUT",
        requiresAuth: true,
        body: JSON.stringify({ sections: draftSections }),
      });
      toast.success("Content saved");
      await load();
    } catch (e: any) {
      // Fallback to generic update if bulk route not available
      if (e?.status === 404) {
        try {
          await apiRequest(`/mentor/courses/${id}`, {
            method: "PUT",
            requiresAuth: true,
            body: JSON.stringify({ sections: draftSections }),
          });
          toast.success("Content saved");
          await load();
          return;
        } catch (e2: any) {
          toast.error(e2?.message || "Save failed (fallback)");
          return;
        }
      }
      toast.error(e?.message || "Save failed");
    }
  };

  const cancelAll = async () => {
    await load(); // reset to server state
    toast.message("Changes discarded");
  };

  /* ----------------------- Asset picker -> Cloudinary ----------------------- */
  const handleAssetSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) {
      setSelectedFilename("");
      return;
    }
    setSelectedFilename(f.name);
    setUploadingAsset(true);

    try {
      // Upload to Cloudinary and put the URL into the Content/URL field
      const url = await uploadToCloudinary(f);
      setLessonContent(url);
      toast.success("Uploaded!");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploadingAsset(false);
    }
  };

  /* ----------------------- Render ----------------------- */
  if (loading) return <div className="min-h-[60vh] grid place-items-center">Loading...</div>;
  if (!course)
    return (
      <div className="min-h-[60vh] grid place-items-center text-muted-foreground">
        Course not found
      </div>
    );

  const sections = draftSections;

  return (
    <div className="max-w-5xl mx-auto py-10 px-4">
      {/* Top toolbar */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => navigate("/mentor")} className="gap-2">
            <ChevronLeft className="w-4 h-4" /> Back
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={cancelAll} disabled={!dirty} className="gap-2">
            <Undo2 className="w-4 h-4" /> Cancel
          </Button>
          <Button onClick={saveAll} disabled={!dirty} className="gap-2">
            <Save className="w-4 h-4" /> Save changes
          </Button>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Course</p>
          <h1 className="text-2xl font-bold">{course.title}</h1>
        </div>
      </div>

      {/* Existing sections */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Existing Sections</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {sections.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sections yet. Add one below.</p>
          ) : (
            sections.map((s, i) => (
              <div key={i} className="bg-muted/40 rounded-md p-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <p className="font-medium">{s.title}</p>
                    {s.description && (
                      <p className="text-xs text-muted-foreground">{s.description}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant={selectedSectionIndex === i ? "default" : "outline"}
                      onClick={() => setSelectedSectionIndex(i)}
                    >
                      Use
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => deleteSectionLocal(i)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {/* Lessons in this section */}
                {s.lessons && s.lessons.length > 0 && (
                  <div className="mt-3 space-y-1">
                    {s.lessons.map((l, li) => (
                      <div
                        key={li}
                        className="flex items-center justify-between bg-white rounded px-2 py-1 text-sm"
                      >
                        <div className="flex-1">
                          <p className="font-medium line-clamp-1">{l.title}</p>
                          {l.type && (
                            <p className="text-xs text-muted-foreground uppercase">{l.type}</p>
                          )}
                        </div>
                        <button
                          className="text-destructive text-xs underline"
                          onClick={() => deleteLessonLocal(i, li)}
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Add section / lesson */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Add Section */}
        <Card>
          <CardHeader>
            <CardTitle>Add Section</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Section title *</Label>
              <Input
                value={sectionTitle}
                onChange={(e) => setSectionTitle(e.target.value)}
                placeholder="e.g., Module 1: Foundations"
              />
            </div>
            <div>
              <Label>Description</Label>
              <Input
                value={sectionDesc}
                onChange={(e) => setSectionDesc(e.target.value)}
                placeholder="Optional short description"
              />
            </div>
            <Button onClick={addSectionLocal} className="gap-2">
              <ListPlus className="w-4 h-4" /> Add Section
            </Button>
          </CardContent>
        </Card>

        {/* Add Lesson */}
        <Card>
          <CardHeader>
            <CardTitle>
              Add Lesson {hasSections ? `(to "${sections[selectedSectionIndex]?.title}")` : ""}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Lesson title *</Label>
              <Input
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                placeholder="e.g., What is Bhakti?"
              />
            </div>
            <div>
              <Label>Lesson type</Label>
              <Select value={lessonType} onValueChange={(v: any) => setLessonType(v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="text">Text</SelectItem>
                  <SelectItem value="video">Video (URL)</SelectItem>
                  <SelectItem value="pdf">PDF link</SelectItem>
                  <SelectItem value="link">External link</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Upload (now actually uploads to Cloudinary) */}
            <div>
              <Label>Upload file (image / video / pdf)</Label>
              <div className="flex items-center gap-3">
                <input
                  type="file"
                  accept={
                    lessonType === "video"
                      ? "video/*"
                      : lessonType === "pdf"
                      ? "application/pdf,.pdf"
                      : "image/*,application/pdf,video/*"
                  }
                  onChange={handleAssetSelect}
                  className="block w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-input file:bg-muted file:text-foreground"
                />
                {uploadingAsset && (
                  <span className="text-sm text-muted-foreground">Uploading…</span>
                )}
              </div>
              {selectedFilename && (
                <p className="text-xs text-muted-foreground mt-1">
                  Selected: {selectedFilename}
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                Upload fills the URL field below with a Cloudinary link.
              </p>
            </div>

            <div>
              <Label>Content / URL</Label>
              <Textarea
                value={lessonContent}
                onChange={(e) => setLessonContent(e.target.value)}
                rows={4}
                placeholder="Paste video URL, notes, or link… (uploads will auto-fill here)"
              />
            </div>

            <Button onClick={addLessonLocal}>Add Lesson</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
