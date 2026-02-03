require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const multer = require("multer");
const cloudinary = require("cloudinary").v2;

const app = express();

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key-change-in-production";
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/dharmaflow";
const CLIENT_URL = process.env.CLIENT_URL;

// Configure Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Configure multer for memory storage
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});

app.use(express.json());
app.use(
  cors({
    origin: CLIENT_URL
      ? [CLIENT_URL]
      : [
          "http://localhost:5173",
          "http://127.0.0.1:5173",
          "http://localhost:8080",
          "http://127.0.0.1:8080",
        ],
    credentials: false,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  })
);

mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("✅ Mongo connected"))
  .catch((e) => console.error("❌ Mongo error", e.message));

// ---------- MODELS ----------
const userSchema = new mongoose.Schema(
  {
    name: String,
    email: { type: String, unique: true, index: true, lowercase: true },
    password: String,
    role: { type: String, enum: ["user", "mentor", "admin"], default: "user" },
  },
  { timestamps: true }
);

const courseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: String,
    difficulty: String,
    duration: String,
    instructor_name: String,
    thumbnail_url: String,
    is_published: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    sections: [
      {
        title: { type: String, required: true },
        description: String,
        lessons: [
          {
            title: { type: String, required: true },
            content: String,
            type: { type: String, enum: ["video", "text", "pdf", "link"], default: "text" },
            resourceUrl: String,
            duration: String,
          },
        ],
      },
    ],
  },
  { timestamps: true }
);

// NEW: enrollment model (user ↔ course)
const enrollmentSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true },
    course_id: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    progress: {
      completedLessons: { type: Number, default: 0 },
      lastLessonPath: { type: String, default: "" }, // e.g. "0:3"
    },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
const Course = mongoose.model("Course", courseSchema);
const Enrollment = mongoose.model("Enrollment", enrollmentSchema);

// ---------- AUTH ----------
const authMiddleware = async (req, res, next) => {
  try {
    const raw = req.header("Authorization") || "";
    const token = raw.startsWith("Bearer ") ? raw.slice(7) : "";
    if (!token) return res.status(401).json({ success: false, message: "Access denied. No token provided." });

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(decoded.userId).select("-password");
    if (!user) return res.status(401).json({ success: false, message: "User not found" });

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: "Invalid token" });
  }
};

// ---------- AUTH ROUTES ----------
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password, confirmPassword, role } = req.body;
    if (!name || !email || !password || !confirmPassword)
      return res.status(400).json({ success: false, message: "All fields are required" });
    if (password !== confirmPassword)
      return res.status(400).json({ success: false, message: "Passwords do not match" });

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(400).json({ success: false, message: "User already exists" });

    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hash,
      role: role === "mentor" ? "mentor" : "user",
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully!",
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (e) {
    console.error("signup:", e);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: "Email and password are required" });

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(401).json({ success: false, message: "Invalid credentials" });

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) return res.status(401).json({ success: false, message: "Invalid credentials" });

    const token = jwt.sign({ userId: user._id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, {
      expiresIn: "7d",
    });

    res.json({
      success: true,
      data: { user: { id: user._id, name: user.name, email: user.email, role: user.role }, token },
    });
  } catch (e) {
    console.error("login:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.get("/api/auth/me", authMiddleware, (req, res) => {
  res.json({
    success: true,
    data: { id: req.user._id, name: req.user.name, email: req.user.email, role: req.user.role },
  });
});

// ---------- FILE UPLOAD ----------
const requireMentor = (req, res, next) => {
  if (req.user.role !== "mentor" && req.user.role !== "admin")
    return res.status(403).json({ success: false, message: "Access denied" });
  next();
};

app.post(
  "/api/upload/thumbnail",
  authMiddleware,
  requireMentor,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, message: "No file uploaded" });
      }

      const uploadPromise = new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
          {
            folder: "course-thumbnails",
            resource_type: "image",
            transformation: [
              { width: 1200, height: 675, crop: "fill", gravity: "auto" },
              { quality: "auto", fetch_format: "auto" },
            ],
          },
          (error, result) => {
            if (error) reject(error);
            else resolve(result);
          }
        );
        uploadStream.end(req.file.buffer);
      });

      const result = await uploadPromise;

      res.json({
        success: true,
        data: {
          url: result.secure_url,
          public_id: result.public_id,
        },
      });
    } catch (e) {
      console.error("upload error:", e);
      res.status(500).json({ success: false, message: e.message || "Upload failed" });
    }
  }
);

/* ------------------- ✅ NEW SIGNATURE ROUTE ------------------- */
/**
 * POST /api/sign-upload
 * Generates Cloudinary upload signature for client-side direct uploads
 */
app.post("/api/sign-upload", authMiddleware, requireMentor, async (req, res) => {
  try {
    const folder = req.body.folder || "dharmaflow/uploads";
    const timestamp = Math.floor(Date.now() / 1000);

    const paramsToSign = { timestamp, folder, source: "uw" }; // uw = unsigned widget
    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET
    );

    res.json({
      timestamp,
      folder,
      signature,
      apiKey: process.env.CLOUDINARY_API_KEY,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    });
  } catch (err) {
    console.error("sign-upload error:", err);
    res.status(500).json({ error: "Failed to sign upload" });
  }
});
/* -------------------------------------------------------------- */

// ---------- MENTOR COURSES ----------
app.post("/api/mentor/courses", authMiddleware, requireMentor, async (req, res) => {
  try {
    const course = await Course.create({ ...req.body, createdBy: req.user._id });
    res.json({ success: true, message: "Course created successfully", data: course });
  } catch (e) {
    console.error("create course:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.get("/api/mentor/courses", authMiddleware, requireMentor, async (req, res) => {
  try {
    const courses = await Course.find({ createdBy: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, data: courses });
  } catch (e) {
    console.error("list courses:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.put("/api/mentor/courses/:id", authMiddleware, requireMentor, async (req, res) => {
  try {
    const course = await Course.findOneAndUpdate(
      { _id: req.params.id, createdBy: req.user._id },
      req.body,
      { new: true }
    );
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    res.json({ success: true, message: "Course updated", data: course });
  } catch (e) {
    console.error("update course:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.delete("/api/mentor/courses/:id", authMiddleware, requireMentor, async (req, res) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    // Delete thumbnail from Cloudinary if exists
    if (course.thumbnail_url) {
      try {
        const publicId = course.thumbnail_url.split("/").slice(-2).join("/").split(".")[0];
        await cloudinary.uploader.destroy(publicId);
      } catch (e) {
        console.error("cloudinary delete error:", e);
      }
    }

    await Course.deleteOne({ _id: req.params.id, createdBy: req.user._id });
    res.json({ success: true, message: "Course deleted" });
  } catch (e) {
    console.error("delete course:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// add single section
app.post("/api/mentor/courses/:id/sections", authMiddleware, requireMentor, async (req, res) => {
  try {
    const course = await Course.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    const { title, description } = req.body;
    if (!title) return res.status(400).json({ success: false, message: "Section title is required" });
    course.sections.push({ title, description: description || "", lessons: [] });
    await course.save();
    res.json({ success: true, message: "Section added", data: course.sections });
  } catch (e) {
    console.error("add section:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// add single lesson
app.post(
  "/api/mentor/courses/:courseId/sections/:sectionIndex/lessons",
  authMiddleware,
  requireMentor,
  async (req, res) => {
    try {
      const { courseId, sectionIndex } = req.params;
      const { title, content, type, resourceUrl, duration } = req.body;
      const course = await Course.findOne({ _id: courseId, createdBy: req.user._id });
      if (!course) return res.status(404).json({ success: false, message: "Course not found" });
      const idx = Number(sectionIndex);
      if (Number.isNaN(idx) || !course.sections[idx])
        return res.status(400).json({ success: false, message: "Invalid section index" });

      course.sections[idx].lessons.push({
        title,
        content: content || "",
        type: ["video", "text", "pdf", "link"].includes(type) ? type : "text",
        resourceUrl: resourceUrl || "",
        duration: duration || "",
      });
      await course.save();
      res.json({ success: true, message: "Lesson added", data: course.sections[idx] });
    } catch (e) {
      console.error("add lesson:", e);
      res.status(500).json({ success: false, message: "Server error" });
    }
  }
);

// delete section
app.delete(
  "/api/mentor/courses/:courseId/sections/:sectionIndex",
  authMiddleware,
  requireMentor,
  async (req, res) => {
    try {
      const { courseId, sectionIndex } = req.params;
      const course = await Course.findOne({ _id: courseId, createdBy: req.user._id });
      if (!course) return res.status(404).json({ success: false, message: "Course not found" });
      const idx = Number(sectionIndex);
      if (Number.isNaN(idx) || !course.sections[idx])
        return res.status(400).json({ success: false, message: "Invalid section index" });
      course.sections.splice(idx, 1);
      await course.save();
      res.json({ success: true, message: "Section deleted", data: course.sections });
    } catch (e) {
      console.error("delete section:", e);
      res.status(500).json({ success: false, message: "Server error" });
    }
  }
);

// delete lesson
app.delete(
  "/api/mentor/courses/:courseId/sections/:sectionIndex/lessons/:lessonIndex",
  authMiddleware,
  requireMentor,
  async (req, res) => {
    try {
      const { courseId, sectionIndex, lessonIndex } = req.params;
      const course = await Course.findOne({ _id: courseId, createdBy: req.user._id });
      if (!course) return res.status(404).json({ success: false, message: "Course not found" });
      const si = Number(sectionIndex);
      const li = Number(lessonIndex);
      if (Number.isNaN(si) || Number.isNaN(li) || !course.sections[si] || !course.sections[si].lessons[li])
        return res.status(400).json({ success: false, message: "Invalid index" });
      course.sections[si].lessons.splice(li, 1);
      await course.save();
      res.json({ success: true, message: "Lesson deleted", data: course.sections[si] });
    } catch (e) {
      console.error("delete lesson:", e);
      res.status(500).json({ success: false, message: "Server error" });
    }
  }
);

// bulk replace sections (Save button)
app.put("/api/mentor/courses/:id/sections-bulk", authMiddleware, requireMentor, async (req, res) => {
  try {
    const { id } = req.params;
    const { sections } = req.body || {};
    if (!Array.isArray(sections))
      return res.status(400).json({ success: false, message: "sections must be an array" });

    const normalized = sections.map((s) => ({
      title: String(s.title || "").trim(),
      description: String(s.description || ""),
      lessons: Array.isArray(s.lessons)
        ? s.lessons.map((l) => ({
            title: String(l.title || "").trim(),
            content: String(l.content || ""),
            type: ["video", "text", "pdf", "link"].includes(l.type) ? l.type : "text",
            resourceUrl: String(l.resourceUrl || ""),
            duration: String(l.duration || ""),
          }))
        : [],
    }));

    if (normalized.some((s) => !s.title))
      return res.status(400).json({ success: false, message: "Each section must have a title" });
    if (normalized.some((s) => s.lessons.some((l) => !l.title)))
      return res
        .status(400)
        .json({ success: false, message: "Each lesson must have a title" });

    const course = await Course.findOne({ _id: id, createdBy: req.user._id });
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });

    course.sections = normalized;
    await course.save();
    res.json({ success: true, message: "Sections saved", data: course.sections });
  } catch (e) {
    console.error("bulk save:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------- PUBLIC COURSES ----------
app.get("/api/courses", async (_req, res) => {
  try {
    const courses = await Course.find({ is_published: true }).sort({ createdAt: -1 });
    res.json({ success: true, data: courses });
  } catch (e) {
    console.error("public list:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

app.get("/api/courses/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id))
      return res.status(404).json({ success: false, message: "Course not found" });
    const course = await Course.findById(id);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (!course.is_published) return res.status(403).json({ success: false, message: "Not published" });
    res.json({ success: true, data: course });
  } catch (e) {
    console.error("public get:", e);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ---------- ENROLLMENT (new) ----------

// enroll current user to a course
app.post("/api/courses/:id/enroll", authMiddleware, async (req, res) => {
  try {
    const courseId = req.params.id;
    const userId = String(req.user._id);

    const exists = await Enrollment.findOne({ user_id: userId, course_id: courseId }).lean();
    if (exists) return res.json({ enrolled: true, message: "Already enrolled" });

    const created = await Enrollment.create({
      user_id: userId,
      course_id: courseId,
      progress: { completedLessons: 0, lastLessonPath: "" },
    });

    res.status(201).json({ enrolled: true, enrollment: created });
  } catch (e) {
    console.error("[POST /api/courses/:id/enroll] error:", e);
    res.status(500).json({ error: "Failed to enroll" });
  }
});

// boolean: is current user enrolled?
app.get("/api/courses/:id/is-enrolled", authMiddleware, async (req, res) => {
  try {
    const courseId = req.params.id;
    const userId = String(req.user._id);
    const exists = await Enrollment.findOne({ user_id: userId, course_id: courseId }).lean();
    res.json({ enrolled: !!exists });
  } catch (e) {
    console.error("[GET /api/courses/:id/is-enrolled] error:", e);
    res.status(500).json({ error: "Failed to check enrollment" });
  }
});

// list enrolled courses for dashboard
app.get("/api/me/courses", authMiddleware, async (req, res) => {
  try {
    const userId = String(req.user._id);
    const rows = await Enrollment.find({ user_id: userId }).populate("course_id").lean();
    const courses = rows.map((r) => r.course_id).filter(Boolean);
    res.json({ courses });
  } catch (e) {
    console.error("[GET /api/me/courses] error:", e);
    res.status(500).json({ error: "Failed to fetch enrolled courses" });
  }
});

// gated content: sections only if enrolled
app.get("/api/courses/:id/content", authMiddleware, async (req, res) => {
  try {
    const courseId = req.params.id;
    const userId = String(req.user._id);

    const enrolled = await Enrollment.findOne({ user_id: userId, course_id: courseId }).lean();
    if (!enrolled) return res.status(403).json({ error: "Not enrolled" });

    const course = await Course.findById(courseId, { sections: 1, title: 1 }).lean();
    if (!course) return res.status(404).json({ error: "Course not found" });

    res.json({ courseId, title: course.title, sections: course.sections });
  } catch (e) {
    console.error("[GET /api/courses/:id/content] error:", e);
    res.status(500).json({ error: "Failed to fetch content" });
  }
});

// --- DASHBOARD AGGREGATE (matches Dashboard.tsx expectations) ---
// helper: add a small Cloudinary transform so thumbs look crisp
function clThumb(url, w = 320, h = 200) {
  if (!url) return "";
  try {
    const host = new URL(url).host || "";
    if (!host.includes("res.cloudinary.com")) return url;
    // insert transformation right after /upload/
    return url.replace(
      /(\/upload\/)(v\d+\/)?/,
      (_m, p1, p2 = "") => `${p1}c_fill,w_${w},h_${h},q_auto,f_auto/${p2}`
    );
  } catch {
    return url;
  }
}

// --- DASHBOARD AGGREGATE ---
app.get("/api/dashboard", authMiddleware, async (req, res) => {
  try {
    const userId = String(req.user._id);

    // include the fields we actually need on each course
    const rows = await Enrollment.find({ user_id: userId })
      .populate({
        path: "course_id",
        select: "title instructor_name category difficulty thumbnail_url",
      })
      .lean();

    const enrolledCourses = rows
      .map((r) => r.course_id)
      .filter(Boolean)
      .map((c) => ({
        id: String(c._id),
        title: c.title,
        mentor: c.instructor_name || "",
        category: c.category || "Spirituality",
        level: c.difficulty || "Beginner",
        thumbnail_url: clThumb(c.thumbnail_url || ""), // ✅ send a ready-to-render thumbnail
      }));

    // simple progress map (0..100). If you store percent differently, adapt here.
    const progress = rows.reduce((acc, r) => {
      const cid = String(r.course_id?._id);
      const pct =
        typeof r.progress?.percent === "number"
          ? r.progress.percent
          : (r.progress?.completedLessons ?? 0); // fallback
      acc[cid] = Math.max(0, Math.min(100, pct));
      return acc;
    }, {});

    const certificates = []; // fill if/when you track these

    res.json({ enrolledCourses, certificates, progress });
  } catch (e) {
    console.error("[GET /api/dashboard] error:", e);
    res.status(500).json({ error: "Failed to load dashboard" });
  }
});


// GET /api/enrollment-status/:courseId
app.get("/api/enrollment-status/:courseId", authMiddleware, async (req, res) => {
  try {
    const { courseId } = req.params;
    const userId = req.user._id;
    const existing = await Enrollment.findOne({ user_id: userId, course_id: courseId });
    res.json({ enrolled: !!existing });
  } catch (err) {
    console.error("[enrollment-status] error:", err);
    res.status(500).json({ error: "Failed to check enrollment" });
  }
});


// ---------- HEALTH ----------
app.get("/api/health", (_req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? "Connected" : "Disconnected",
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Server on :${PORT}`);
});
