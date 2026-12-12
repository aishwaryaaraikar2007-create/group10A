const express = require("express");
const { requireLogin } = require("../middleware/auth");
const { computeDashboardData } = require("../services/statsService");

const router = express.Router();

router.get("/dashboard/stats", requireLogin, (req, res) => {
  const data = computeDashboardData(req.user);
  res.json(data);
});

module.exports = router;
