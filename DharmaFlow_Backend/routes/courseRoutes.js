const express = require("express");
const router = express.Router();
const Course = require("../models/Course"); // adjust path if needed

// ✅ GET all published courses
router.get("/courses", async (req, res) => {
  try {
    const courses = await Course.find({ is_published: true }).sort({ createdAt: -1 });
    res.json({ success: true, data: courses });
  } catch (err) {
    console.error("Error fetching courses:", err);
    res.status(500).json({ success: false, message: "Server error" });
  }
});

module.exports = router;
