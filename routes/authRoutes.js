const express = require("express");
const router = express.Router();
const { register, login, getMe, updateCategory } = require("../controllers/authController");
const { optionalAuth } = require("../middleware/authMiddleware");

router.post("/register", register);
router.post("/login", login);
router.get("/me", getMe);
router.put("/category", optionalAuth, updateCategory);

module.exports = router;
