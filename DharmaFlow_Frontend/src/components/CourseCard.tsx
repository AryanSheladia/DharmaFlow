import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Star, Users, Clock } from "lucide-react";

type CourseCardData = {
  id: string;
  title: string;
  description: string;
  image?: string;               // direct URL (your current field)
  rating?: number;
  students?: number | string;
  duration?: string;
  difficulty?: string;
  category?: string;
  instructor_name?: string;

  // Possible backend shapes we’ll sniff:
  // (All optional and not enforced—safe checks with 'any')
  // thumbnail?: string | { url: string };
  // thumbnail_url?: string;
  // coverImage?: string;
  // photo?: string;
  // sections?: Array<{ lessons?: Array<{ content?: string; asset?: { url?: string; resource_type?: "image"|"video"|"raw" } }> }>;
};

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=60";

/** Detect Cloudinary URLs */
function isCloudinaryUrl(u?: string) {
  if (!u) return false;
  try {
    const host = new URL(u).host;
    return host.includes("res.cloudinary.com");
  } catch {
    return false;
  }
}

/** Add a small Cloudinary thumb transform if applicable */
function withCloudinaryThumb(url: string, w = 640, h = 360) {
  if (!isCloudinaryUrl(url)) return url;
  // Insert after `/upload/` and before `v123/...` if present.
  return url.replace(
    /(\/upload\/)(v\d+\/)?/,
    (_m, p1, p2 = "") => `${p1}c_fill,w_${w},h_${h},q_auto,f_auto/${p2}`
  );
}

function firstImageFromLessons(course: any): string | undefined {
  const sections = course?.sections;
  if (!Array.isArray(sections)) return;
  for (const s of sections) {
    const lessons = s?.lessons ?? [];
    for (const l of lessons) {
      // Prefer explicit asset URL if resource looks image/raw (PDF thumbs may work if enabled)
      const assetUrl: string | undefined = l?.asset?.url;
      const assetRt: string | undefined = l?.asset?.resource_type;
      if (assetUrl && (assetRt === "image" || assetRt === "raw" || isCloudinaryUrl(assetUrl))) {
        return assetUrl;
      }
      // Fallback: detect direct image link in content
      const content: string | undefined = l?.content;
      if (content && /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(content)) {
        return content;
      }
    }
  }
  return;
}

/** Resolve the best thumbnail URL from various shapes */
function resolveThumbUrl(course: any): string | undefined {
  // 1) Your existing prop
  if (course?.image) return course.image;

  // 2) Common shapes coming from backend
  if (course?.thumbnail && typeof course.thumbnail === "object" && course.thumbnail.url) {
    return course.thumbnail.url;
  }
  if (typeof course?.thumbnail === "string") return course.thumbnail;
  if (course?.thumbnail_url) return course.thumbnail_url;
  if (course?.coverImage) return course.coverImage;
  if (course?.photo) return course.photo;

  // 3) Derive from lessons if present
  const lessonDerived = firstImageFromLessons(course);
  if (lessonDerived) return lessonDerived;

  return undefined;
}

export default function CourseCard({ course }: { course: CourseCardData }) {
  const navigate = useNavigate();
  const handleLearnMore = () => {
    navigate(`/course/${course.id}`);
  };

  const rawThumb = resolveThumbUrl(course as any);
  const thumb = rawThumb ? withCloudinaryThumb(rawThumb) : FALLBACK_IMAGE;

  return (
    <Card className="overflow-hidden hover:shadow-lg transition-all duration-300 border-accent/20 bg-card">
      <img
        src={thumb}
        alt={course.title}
        className="w-full h-48 object-cover"
        loading="lazy"
      />
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          {course.difficulty && (
            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
              {course.difficulty}
            </span>
          )}
          {course.category && (
            <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-xs">
              {course.category}
            </span>
          )}
        </div>

        <div>
          <h3 className="text-xl font-semibold mb-1">{course.title}</h3>
          {course.instructor_name && (
            <p className="text-xs text-muted-foreground mb-1">by {course.instructor_name}</p>
          )}
          <p className="text-muted-foreground line-clamp-2">{course.description}</p>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 text-yellow-400" />
            <span>{course.rating ?? "—"}</span>
          </div>
          <div className="flex items-center gap-1">
            <Users className="w-4 h-4" />
            <span>{course.students ?? "—"}</span>
          </div>
          <div className="flex items-center gap-1">
            <Clock className="w-4 h-4" />
            <span>{course.duration ?? "—"}</span>
          </div>
        </div>

        <Button variant="outline" className="w-full mt-2" onClick={handleLearnMore}>
          Learn More
        </Button>
      </CardContent>
    </Card>
  );
}
