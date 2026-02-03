import React, { useEffect, useState } from "react";
import { apiRequest } from "@/utils/api";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import CourseCard from "@/components/CourseCard";

interface Course {
  _id: string;
  title: string;
  description: string;
  category?: string;
  difficulty?: string;
  duration?: string;
  instructor_name?: string;
  is_published?: boolean;
  thumbnail_url?: string; // ✅ added field from DB
}

const Courses = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest("/courses", { method: "GET" });
        if (active && res?.success && Array.isArray(res.data)) {
          setCourses(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch courses:", err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const filteredCourses = courses.filter(
    (c) =>
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      (c.category || "").toLowerCase().includes(search.toLowerCase()) ||
      (c.instructor_name || "").toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-muted-foreground">
        Loading courses...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-spiritual py-16">
      <div className="max-w-6xl mx-auto px-4">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold">
            Explore <span className="text-primary">Courses</span>
          </h1>
          <p className="text-muted-foreground mt-2">
            Discover wisdom through authentic ISKCON teachings and Vedic knowledge
          </p>
        </div>

        {/* Search Bar */}
        <div className="mb-12 flex justify-center">
          <div className="relative w-full max-w-lg">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              type="text"
              placeholder="Search courses, mentors, or topics..."
              className="pl-9 bg-white/80 backdrop-blur-md border border-gray-200 focus:border-primary"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Courses Grid */}
        {filteredCourses.length === 0 ? (
          <div className="text-center text-muted-foreground">No courses found.</div>
        ) : (
          <div className="grid md:grid-cols-3 gap-8">
            {filteredCourses.map((course) => (
              <CourseCard
                key={course._id}
                course={{
                  id: course._id,
                  title: course.title,
                  description: course.description,
                  image:
                    course.thumbnail_url ||
                    "https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=1000&q=60", // ✅ use Cloudinary URL
                  category: course.category || "Spirituality",
                  difficulty: course.difficulty || "Beginner",
                  instructor_name: course.instructor_name || "DharmaFlow Mentor",
                  duration: course.duration || "8 hours",
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Courses;
