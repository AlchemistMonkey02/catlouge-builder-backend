require("dotenv").config();
const mongoose = require("mongoose");
const Company = require("./models/Company");

const DUMMY_PATTERNS = [
  { field: "email", match: /comapny\.com|example\.com|test@/i, replace: "contact@geoplanetsolution.com" },
  { field: "website", match: /gaygone\.com|example\.com/i, replace: "https://catlouge.geoplanetsolution.com" },
];

async function run() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not set in .env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const companies = await Company.find({});
  let updatedCount = 0;

  for (const c of companies) {
    let changed = false;
    for (const rule of DUMMY_PATTERNS) {
      if (c[rule.field] && rule.match.test(c[rule.field])) {
        console.log(`[${c.name}] ${rule.field}: "${c[rule.field]}" -> "${rule.replace}"`);
        c[rule.field] = rule.replace;
        changed = true;
      }
    }
    if (changed) {
      await c.save();
      updatedCount++;
    }
  }

  console.log(`Done. Updated ${updatedCount} company profile(s).`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
