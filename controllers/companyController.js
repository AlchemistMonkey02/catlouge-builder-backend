const Company = require("../models/Company");
const AuditLog = require("../models/AuditLog");
const { getDefaultDataBank, resolveCompanyCategory, resolveCompanyLocation } = require("../utils/defaultDataBank");

const getCompanies = async (req, res, next) => {
  try {
    if (req.user && req.user.role !== "super_admin") {
      const filter = {
        ownerId: req.user._id,
      };

      const userCat = (req.user.productCategory || "").trim();
      if (userCat && userCat.toLowerCase() !== "general") {
        const catRegex = new RegExp(userCat.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
        filter.$and = [
          {
            $or: [
              { odopProduct: catRegex },
              { industry: catRegex },
              { name: catRegex },
            ],
          },
        ];
      }

      const companies = await Company.find(filter).select("-dataBank").lean();
      return res.json({
        success: true,
        data: companies,
      });
    }

    let companies = await Company.find({ organizationId: req.organizationId }).select("-dataBank").lean();
    if (!companies || companies.length === 0) {
      companies = await Company.find({}).select("-dataBank").lean();
    }

    res.json({
      success: true,
      data: companies,
    });
  } catch (error) {
    next(error);
  }
};

const getCompanyById = async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id).lean();
    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }
    res.json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};

const createCompany = async (req, res, next) => {
  try {
    const {
      name,
      tagline,
      logoUrl,
      brandColors,
      contact,
      legal,
      wholesaleTerms,
      industry,
      district,
      state,
      odopProduct,
      enterpriseType,
      whatsappNumber,
      giTagNumber,
      udyamNumber,
    } = req.body;

    if (!name) {
      return res.status(400).json({ success: false, message: "Company name is required" });
    }

    let finalDistrict = (district && district.trim()) ? district.trim() : "";
    let finalOdop = (odopProduct && odopProduct.trim()) ? odopProduct.trim() : "";

    const lowerName = (name || "").toLowerCase();
    const lowerInd = (industry || "").toLowerCase();
    const lowerAddr = (contact?.address || "").toLowerCase();

    if (!finalDistrict) {
      if (lowerAddr.includes("mandsaur")) finalDistrict = "Mandsaur, MP";
      else if (lowerAddr.includes("baran")) finalDistrict = "Baran, Rajasthan";
      else if (lowerAddr.includes("jodhpur")) finalDistrict = "Jodhpur, Rajasthan";
      else if (lowerAddr.includes("bundi")) finalDistrict = "Bundi, Rajasthan";
      else if (lowerAddr.includes("jhalawar") || lowerAddr.includes("suket")) finalDistrict = "Jhalawar, Rajasthan";
      else if (lowerAddr.includes("bangalore") || lowerAddr.includes("jigani")) finalDistrict = "Bangalore, Karnataka";
      else if (finalOdop === "Garlic") finalDistrict = "Baran, Rajasthan";
      else if (finalOdop === "Kota Stone") finalDistrict = "Jhalawar, Rajasthan";
      else if (finalOdop === "Sandstone") finalDistrict = "Bundi, Rajasthan";
      else if (finalOdop === "Kota Doria") finalDistrict = "Kota, Rajasthan";
      else finalDistrict = state || "Location Pending";
    }

    if (!finalOdop) {
      if (lowerName.includes("garlic") || lowerInd.includes("garlic")) finalOdop = "Garlic";
      else if (lowerName.includes("sand") || lowerInd.includes("sand")) finalOdop = "Sandstone";
      else if (lowerName.includes("stone") || lowerInd.includes("stone")) finalOdop = "Kota Stone";
      else if (lowerName.includes("doria") || lowerInd.includes("doria")) finalOdop = "Kota Doria";
      else finalOdop = industry || "General";
    }

    const company = await Company.create({
      organizationId: (req.user && req.user.organizationId) || req.organizationId,
      ownerId: req.user ? req.user._id : undefined,
      name,
      tagline: tagline || "Product Collection",
      logoUrl: logoUrl || "",
      brandColors: brandColors || { primary: "#6366f1", secondary: "#0f172a", accent: "#10b981" },
      contact: contact || {},
      qrLinks: req.body.qrLinks || {},
      legal: legal || {},
      wholesaleTerms: wholesaleTerms || "Standard B2B terms apply.",
      industry: industry || req.user?.productCategory || "General",
      district: finalDistrict,
      state: state || "Rajasthan",
      odopProduct: req.user?.productCategory && req.user.productCategory !== "General" ? req.user.productCategory : finalOdop,
      enterpriseType: enterpriseType || "ODOP Certified Enterprise",
      whatsappNumber: whatsappNumber || (contact && (contact.phone || contact.mobile)) || "",
      giTagNumber: giTagNumber || "",
      udyamNumber: udyamNumber || "",
    });

    if (!company.qrLinks?.businessProfile) {
      const origin = (req.headers.origin || process.env.CLIENT_URL || "").replace(/\/$/, "");
      if (origin) {
        const autoProfileUrl = `${origin}/company-profile/${company._id}`;
        company.qrLinks = { ...(company.qrLinks || {}), businessProfile: autoProfileUrl };
        Company.updateOne(
          { _id: company._id },
          { $set: { "qrLinks.businessProfile": autoProfileUrl } }
        ).catch(() => {});
      }
    }

    // Fire-and-forget audit log so company creation responds immediately
    AuditLog.create({
      organizationId: req.organizationId,
      userId: req.user?._id,
      userName: req.user?.name || "System",
      action: "Created Company Profile",
      entityType: "BrandKit",
      entityId: company._id.toString(),
      details: { name: company.name },
    }).catch(() => {});

    res.status(201).json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};

const updateCompany = async (req, res, next) => {
  try {
    const updateData = { ...req.body };
    delete updateData._id;
    delete updateData.__v;
    delete updateData.createdAt;
    delete updateData.updatedAt;
    delete updateData.organizationId;

    if (updateData.contact?.phone && (!updateData.whatsappNumber || updateData.whatsappNumber === "+91 94600 77112")) {
      updateData.whatsappNumber = updateData.contact.phone;
    }

    const filter =
      req.user && req.user.role !== "super_admin"
        ? { _id: req.params.id, ownerId: req.user._id }
        : { _id: req.params.id };

    const company = await Company.findOneAndUpdate(
      filter,
      { $set: updateData },
      { new: true, runValidators: false, lean: true }
    );

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    res.json({ success: true, data: company });
  } catch (error) {
    next(error);
  }
};

const deleteCompany = async (req, res, next) => {
  try {
    const filter =
      req.user && req.user.role !== "super_admin"
        ? { _id: req.params.id, ownerId: req.user._id }
        : { _id: req.params.id };

    const company = await Company.findOneAndDelete(filter);

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    res.json({ success: true, message: "Company profile deleted successfully" });
  } catch (error) {
    next(error);
  }
};

const getCompanyDataBank = async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id)
      .select("dataBank odopProduct industry name district state")
      .lean();
    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }
    const expectedFamily = resolveCompanyCategory(company);
    let dataBank = company.dataBank;
    if (!dataBank || !dataBank.specifications || !dataBank.family || dataBank.family !== expectedFamily) {
      dataBank = getDefaultDataBank(company);
      Company.updateOne({ _id: req.params.id }, { $set: { dataBank } }).catch(() => {});
    }

    res.json({ success: true, data: dataBank });
  } catch (error) {
    next(error);
  }
};

const updateCompanyDataBank = async (req, res, next) => {
  try {
    const { dataBank } = req.body;
    if (!dataBank) {
      return res.status(400).json({ success: false, message: "dataBank payload is required" });
    }

    const filter =
      req.user && req.user.role !== "super_admin"
        ? { _id: req.params.id, ownerId: req.user._id }
        : { _id: req.params.id };

    let company = await Company.findOneAndUpdate(
      filter,
      { $set: { dataBank } },
      { new: true, runValidators: false, lean: true }
    );

    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }

    res.json({ success: true, data: company.dataBank, message: "Company Data Bank saved successfully" });
  } catch (error) {
    next(error);
  }
};

const resetCompanyDataBank = async (req, res, next) => {
  try {
    const company = await Company.findById(req.params.id);
    if (!company) {
      return res.status(404).json({ success: false, message: "Company not found" });
    }
    const freshDataBank = getDefaultDataBank(company);
    company.dataBank = freshDataBank;
    await company.save();

    res.json({ success: true, data: freshDataBank, message: "Data Bank reset to industry defaults" });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyDataBank,
  updateCompanyDataBank,
  resetCompanyDataBank,
};
