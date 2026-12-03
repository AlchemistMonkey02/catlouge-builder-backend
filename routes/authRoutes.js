const express = require("express");
const bcrypt = require("bcryptjs");
const router = express.Router();
const User = require("../models/User");
const sendEmail = require("../utils/sendEmail");
const { register, login, getMe, updateCategory } = require("../controllers/authController");
const { optionalAuth } = require("../middleware/authMiddleware");

const otpStore = new Map(); // email -> { otp, expiresAt }

router.post("/register", register);
router.post("/login", login);
router.get("/me", getMe);
router.put("/category", optionalAuth, updateCategory);

// GET /api/auth/profile - returns only email, productCategory, and location
router.get("/profile", optionalAuth, async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const user = userId ? await User.findById(userId).select("email productCategory district location").lean() : null;
    if (!user) {
      return res.status(401).json({ success: false, message: "Not authenticated" });
    }
    const cat = (user.productCategory || "").toLowerCase();
    const defaultLoc =
      cat.includes("garlic") ? "Baran, Rajasthan" :
      cat.includes("kota stone") ? "Jhalawar, Rajasthan" :
      cat.includes("sand") ? "Bundi, Rajasthan" :
      cat.includes("doria") ? "Kota, Rajasthan" : "Rajasthan";
    return res.json({
      success: true,
      profile: {
        email: user.email || "",
        productCategory: user.productCategory || "General",
        location: user.district || user.location || defaultLoc,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/forgot-password - generates 6-digit OTP for email
router.post("/forgot-password", async (req, res) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }
    const user = await User.findOne({ email }).select("_id email").lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "No account found with this email" });
    }
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    otpStore.set(email, { otp, expiresAt: Date.now() + 10 * 60 * 1000 });
    await sendEmail({
      email,
      subject: "Password Reset OTP - Catalogue Builder",
      message: `Your OTP for password reset is: ${otp}. It is valid for 10 minutes.`,
      html: `<p>Your OTP for password reset is: <strong style="font-size:18px;">${otp}</strong></p><p>This code is valid for 10 minutes.</p>`,
    });
    return res.json({
      success: true,
      message: `OTP sent to ${email}`,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/reset-password - verifies OTP and updates password
router.post("/reset-password", async (req, res) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    const otp = (req.body?.otp || "").trim();
    const newPassword = req.body?.newPassword || "";
    if (!email || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: "Email, OTP, and new password are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    }
    const record = otpStore.get(email);
    if (!record || record.otp !== otp || Date.now() > record.expiresAt) {
      return res.status(400).json({ success: false, message: "Invalid or expired OTP" });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    await User.updateOne({ email }, { $set: { password: hashedPassword } });
    otpStore.delete(email);
    return res.json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
