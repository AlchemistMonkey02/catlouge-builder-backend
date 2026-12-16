const express = require("express");
const router = express.Router();
const { optionalAuth } = require("../middleware/authMiddleware");
const {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyDataBank,
  updateCompanyDataBank,
  resetCompanyDataBank,
} = require("../controllers/companyController");

router.use(optionalAuth);

router.get("/", getCompanies);
router.post("/", createCompany);
router.get("/:id/databank", getCompanyDataBank);
router.put("/:id/databank", updateCompanyDataBank);
router.post("/:id/databank/reset", resetCompanyDataBank);
router.get("/:id", getCompanyById);
router.put("/:id", updateCompany);
router.delete("/:id", deleteCompany);

module.exports = router;
