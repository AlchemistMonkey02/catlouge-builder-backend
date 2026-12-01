const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Organization = require("../models/Organization");

const JWT_SECRET = process.env.JWT_SECRET || "ecommerce_catalogue_builder_jwt_secret_key_2026";

const generateToken = (id) => {
  return jwt.sign({ id }, JWT_SECRET, { expiresIn: "30d" });
};

const register = async (req, res, next) => {
  try {
    const { name, username, phone, email, password, companyName, productCategory } = req.body;
    const finalUsername = (username || name || "").trim().toLowerCase();
    const finalName = (name || username || "").trim();

    if (!finalUsername || !email || !password) {
      return res.status(400).json({ success: false, message: "Please provide username, email, and password" });
    }

    const existingUser = await User.findOne({
      $or: [{ email: email.toLowerCase().trim() }, { username: finalUsername }],
    });
    if (existingUser) {
      return res.status(400).json({ success: false, message: "Email or username is already registered" });
    }

    // Create organization for the new business user
    const org = await Organization.create({
      name: companyName || `${finalName}'s Catalogue Studio`,
      slug: `${(companyName || finalUsername).replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36)}`,
      businessProfile: {
        legalName: companyName || `${finalName} Enterprises`,
      },
    });

    const user = await User.create({
      name: finalName,
      username: finalUsername,
      phone: (phone || "").trim(),
      email: email.toLowerCase().trim(),
      password,
      role: "owner",
      productCategory: productCategory || "",
      organizationId: org._id,
    });

    org.members.push({ user: user._id, role: "owner" });
    await org.save();

    res.status(201).json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        username: user.username,
        phone: user.phone,
        email: user.email,
        role: user.role,
        productCategory: user.productCategory,
        organizationId: org._id,
        token: generateToken(user._id),
      },
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    const identifier = (username || email || "").trim().toLowerCase();

    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: "Please provide username and password" });
    }

    const user = await User.findOne({
      $or: [{ username: identifier }, { email: identifier }],
    });
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid username or password" });
    }

    user.lastLogin = new Date();
    await user.save();

    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        username: user.username,
        phone: user.phone,
        email: user.email,
        role: user.role,
        productCategory: user.productCategory || "",
        organizationId: user.organizationId,
        token: generateToken(user._id),
      },
    });
  } catch (error) {
    next(error);
  }
};

const updateCategory = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const { productCategory } = req.body;
    if (!productCategory) {
      return res.status(400).json({ success: false, message: "Product category is required" });
    }
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { productCategory } },
      { new: true }
    ).select("-password");

    res.json({ success: true, data: user });
  } catch (error) {
    next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: {
        user: req.user,
        organization: req.organization,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  getMe,
  updateCategory,
};
