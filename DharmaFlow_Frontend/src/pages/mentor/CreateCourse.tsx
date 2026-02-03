import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";

export default function CreateCourse() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    difficulty: "Beginner",
    duration: "",
    instructor_name: "",
    is_published: false,
  });

  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [thumbnailPreview, setThumbnailPreview] = useState<string>("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleThumbSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setThumbnailFile(file);
    setThumbnailPreview(file ? URL.createObjectURL(file) : "");
  };

  const uploadToCloudinary = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await apiRequest("/upload/thumbnail", {
        requiresAuth: true,
        method: "POST",
        body: formData,
        isFormData: true,
      });

      if (!res?.data?.url) {
        throw new Error("Upload failed - no URL returned");
      }

      return res.data.url;
    } catch (error: any) {
      throw new Error(error?.message || "Failed to upload thumbnail");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim() || !form.instructor_name.trim()) {
      toast.error("Title, description and instructor are required");
      return;
    }

    try {
      setSaving(true);
      let thumbnail_url = "";

      // Upload thumbnail if selected
      if (thumbnailFile) {
        setUploading(true);
        toast.loading("Uploading thumbnail...");
        try {
          thumbnail_url = await uploadToCloudinary(thumbnailFile);
          toast.dismiss();
          toast.success("Thumbnail uploaded");
        } catch (error: any) {
          toast.dismiss();
          toast.error(error.message || "Thumbnail upload failed");
          setSaving(false);
          setUploading(false);
          return;
        } finally {
          setUploading(false);
        }
      }

      // Create course with thumbnail URL
      const res = await apiRequest("/mentor/courses", {
        requiresAuth: true,
        method: "POST",
        body: JSON.stringify({ 
          ...form,
          ...(thumbnail_url && { thumbnail_url })
        }),
      });

      toast.success("Course created successfully");
      const id = res?.data?._id;
      navigate(`/mentor/courses/${id}/content`);
    } catch (e: any) {
      toast.error(e?.message || "Create failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <Card>
        <CardHeader>
          <CardTitle>Create Course</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-5">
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
                  value={form.instructor_name}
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
                  value={form.category} 
                  onChange={(e) => setForm({ ...form, category: e.target.value })} 
                />
              </div>
              <div>
                <Label>Difficulty</Label>
                <Select 
                  value={form.difficulty} 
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
                  value={form.duration} 
                  onChange={(e) => setForm({ ...form, duration: e.target.value })} 
                />
              </div>
            </div>

            <div>
              <Label>Course Thumbnail</Label>
              <div className="flex items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleThumbSelect}
                  className="block w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:px-3 file:rounded-md file:border file:border-input file:bg-muted file:text-foreground hover:file:bg-accent"
                />
              </div>
              {thumbnailPreview && (
                <div className="mt-3">
                  <img 
                    src={thumbnailPreview} 
                    alt="thumbnail preview" 
                    className="w-full max-w-xs rounded-lg shadow border" 
                  />
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Switch 
                checked={form.is_published} 
                onCheckedChange={(v) => setForm({ ...form, is_published: v })} 
              />
              <Label>Publish immediately</Label>
            </div>

            <div className="flex gap-2">
              <Button 
                type="submit" 
                disabled={saving || uploading}
              >
                {uploading ? "Uploading..." : saving ? "Creating..." : "Create Course"}
              </Button>
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => navigate("/mentor")}
                disabled={saving || uploading}
              >
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}