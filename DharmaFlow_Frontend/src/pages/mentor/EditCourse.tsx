import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { ChevronLeft } from "lucide-react";

type Course = {
  _id: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  duration?: string;
  instructor_name?: string;
  is_published: boolean;
  thumbnail_url?: string;
};

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string;
const DEFAULT_FOLDER =
  (import.meta.env.VITE_CLOUDINARY_UPLOAD_FOLDER as string) || "dharmaflow/uploads";

export default function EditCourse() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<Course>({
    _id: "",
    title: "",
    description: "",
    category: "",
    difficulty: "Beginner",
    duration: "",
    instructor_name: "",
    is_published: false,
    thumbnail_url: "",
  });

  // Thumbnail state
  const [thumbnailPreview, setThumbnailPreview] = useState<string>(""); // local preview or existing
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [uploadedThumbUrl, setUploadedThumbUrl] = useState<string | null>(null); // final Cloudinary URL

  // Load course once
  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest("/mentor/courses", { requiresAuth: true });
        const found = (res?.data as Course[]).find((c) => c._id === id);
        if (!found) throw new Error("Course not found");
        setForm(found);
        setThumbnailPreview(found.thumbnail_url || "");
      } catch (e: any) {
        toast.error(e?.message || "Failed to load course");
        navigate("/mentor");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, navigate]);

  /** ---- Signed-upload helpers using your existing apiRequest (no proxy/base change) ---- */
  async function getSignature(folder: string) {
    // Try /api/sign-upload first
    try {
      const r1 = await apiRequest("/sign-upload", {
        method: "POST",
        requiresAuth: true,
        body: JSON.stringify({ folder }),
      });
      if (r1?.data?.signature) return r1.data;
    } catch (_) {}
    // Fallback to /sign-upload (alias)
    const r2 = await apiRequest("/sign-upload", {
      method: "POST",
      requiresAuth: true,
      body: JSON.stringify({ folder }),
    });
    if (!r2?.data?.signature) throw new Error("Upload signer not available");
    return r2.data as {
      timestamp: number;
      folder: string;
      signature: string;
      apiKey: string;
      cloudName: string;
    };
  }

  async function uploadToCloudinary(file: File) {
    const { timestamp, folder, signature, apiKey, cloudName } = await getSignature(DEFAULT_FOLDER);
    const url = `https://api.cloudinary.com/v1_1/${cloudName || CLOUD_NAME}/image/upload`;

    const fd = new FormData();
    fd.append("file", file);
    fd.append("api_key", apiKey);
    fd.append("timestamp", String(timestamp));
    fd.append("signature", signature);
    fd.append("folder", folder);

    const res = await fetch(url, { method: "POST", body: fd });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || "Cloudinary upload failed");
    }
    return res.json() as Promise<{ secure_url: string }>;
  }

  // Pick + upload thumbnail
  const onThumbSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setUploadedThumbUrl(null);
    if (!f) {
      setThumbnailPreview(form.thumbnail_url || "");
      return;
    }

    // Local preview immediately
    const localUrl = URL.createObjectURL(f);
    setThumbnailPreview(localUrl);

    // Upload
    try {
      setUploadingThumb(true);
      const result = await uploadToCloudinary(f);
      setUploadedThumbUrl(result.secure_url);
      toast.success("Thumbnail uploaded");
    } catch (err: any) {
      toast.error("Thumbnail upload failed");
      setThumbnailPreview(form.thumbnail_url || "");
    } finally {
      setUploadingThumb(false);
    }
  };

  // Save course (with possibly new thumbnail)
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      return toast.error("Please fill required fields");
    }
    try {
      setSaving(true);
      console.log("Saving with thumbnail_url:", uploadedThumbUrl || form.thumbnail_url);
      await apiRequest(`/mentor/courses/${id}`, {
        method: "PUT",
        requiresAuth: true,
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          category: form.category,
          difficulty: form.difficulty,
          duration: form.duration,
          instructor_name: form.instructor_name,
          is_published: form.is_published,
          thumbnail_url: uploadedThumbUrl || form.thumbnail_url || "",
        }),
      });
      toast.success("Course updated");
      navigate("/mentor");
    } catch (e: any) {
      toast.error(e?.message || "Update failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="min-h-[60vh] grid place-items-center">Loading...</div>;

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <div className="flex items-center justify-between mb-4">
        <Button variant="outline" onClick={() => navigate("/mentor")} className="gap-2">
          <ChevronLeft className="w-4 h-4" /> Back
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Edit Course</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label>Title *</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label>Instructor *</Label>
                <Input
                  value={form.instructor_name || ""}
                  onChange={(e) => setForm({ ...form, instructor_name: e.target.value })}
                  required
                />
              </div>
            </div>

            <div>
              <Label>Description *</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={4}
                required
              />
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <Label>Category</Label>
                <Input
                  value={form.category || ""}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </div>
              <div>
                <Label>Difficulty</Label>
                <Select
                  value={form.difficulty || "Beginner"}
                  onValueChange={(v) => setForm({ ...form, difficulty: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Beginner">Beginner</SelectItem>
                    <SelectItem value="Intermediate">Intermediate</SelectItem>
                    <SelectItem value="Advanced">Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Duration</Label>
                <Input
                  value={form.duration || ""}
                  onChange={(e) => setForm({ ...form, duration: e.target.value })}
                />
              </div>
            </div>

            {/* Thumbnail */}
            <div>
              <Label>Course Thumbnail</Label>
              <div className="flex items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={onThumbSelect}
                  disabled={uploadingThumb}
                  className="block w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-input file:bg-muted file:text-foreground disabled:opacity-60"
                />
              </div>

              {(thumbnailPreview || form.thumbnail_url) && (
                <img
                  src={thumbnailPreview || form.thumbnail_url}
                  alt="thumbnail preview"
                  className="mt-3 w-full max-w-xs rounded-lg shadow"
                />
              )}

              {uploadingThumb && (
                <p className="text-xs text-muted-foreground mt-2">Uploading thumbnail…</p>
              )}
              {uploadedThumbUrl && !uploadingThumb && (
                <p className="text-xs text-emerald-600 mt-2">New thumbnail ready to save.</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Switch
                checked={!!form.is_published}
                onCheckedChange={(v) => setForm({ ...form, is_published: v })}
              />
              <Label>Publish</Label>
            </div>

            <div className="flex gap-2">
              <Button type="submit" disabled={saving || uploadingThumb}>
                {saving ? "Saving..." : "Save"}
              </Button>
              <Button type="button" variant="outline" onClick={() => navigate("/mentor")}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
