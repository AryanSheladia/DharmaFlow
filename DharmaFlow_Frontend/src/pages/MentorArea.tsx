import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "@/utils/api";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookOpen, Edit, Trash2, ListPlus, Plus } from "lucide-react";
import { toast } from "sonner";

interface Course {
  _id: string;
  title: string;
  description: string;
  is_published: boolean;
  category?: string;
  difficulty?: string;
  duration?: string;
}

export default function MentorArea() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const res = await apiRequest("/mentor/courses", { requiresAuth: true });
        setCourses(res?.data || []);
      } catch {
        toast.error("Failed to load your courses");
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const remove = async (id: string) => {
    if (!confirm("Delete this course?")) return;
    try {
      await apiRequest(`/mentor/courses/${id}`, { requiresAuth: true, method: "DELETE" });
      setCourses((prev) => prev.filter((c) => c._id !== id));
      toast.success("Course deleted");
    } catch {
      toast.error("Delete failed");
    }
  };

  if (loading) return <div className="min-h-[60vh] grid place-items-center">Loading...</div>;

  return (
    <div className="max-w-6xl mx-auto py-10 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">
            <span className="text-primary">Mentor</span> Area
          </h1>
          <p className="text-muted-foreground">Create and manage your DharmaFlow courses</p>
        </div>
        <Button onClick={() => navigate("/mentor/courses/new")} className="gap-2">
          <Plus className="w-4 h-4" /> Create Course
        </Button>
      </div>

      {courses.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center">
            <BookOpen className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No courses yet. Create your first course.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-6">
          {courses.map((course) => (
            <Card key={course._id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-4">
                  <span className="line-clamp-1">{course.title}</span>
                  {course.is_published ? <Badge>Published</Badge> : <Badge variant="secondary">Draft</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-4 line-clamp-2">{course.description}</p>
                <div className="flex gap-2 flex-wrap">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate(`/mentor/courses/${course._id}/content`)}
                  >
                    <ListPlus className="w-4 h-4 mr-1" /> Manage content
                  </Button>
                  {/* reuse same page for meta for now, avoids 404 */}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate(`/mentor/courses/${course._id}/edit`)}
                  >
                    <Edit className="w-4 h-4 mr-1" /> Edit Course
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive"
                    onClick={() => remove(course._id)}
                  >
                    <Trash2 className="w-4 h-4 mr-1" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
