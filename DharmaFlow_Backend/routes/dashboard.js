import express from "express";
import { requireAuth } from "../middleware/auth.js";
const router = express.Router();

// TEMP mock: real users will be fetched from DB later
router.get("/dashboard", requireAuth, async (req, res) => {
  try {
    // Extract from JWT payload (set in requireAuth)
    const userId = req.user.id;
    const userName = req.user.name || "Devotee";

    // For now, return default dashboard structure
    res.json({
      user: {
        name: userName,
        email: req.user.email || "unknown@dharmaflow.org",
        enrolledCourses: [],
        progress: {},
        certificates: [],
      },
    });
  } catch (err) {
    console.error("Dashboard load error:", err);
    res.status(500).json({ message: "Failed to load dashboard" });
  }
});

export default router;
