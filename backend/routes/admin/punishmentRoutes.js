
import express from "express";

import {
    getAllPunishments,
    getPunishmentById,
    addPunishment,
    updatePunishment,
    deletePunishment,
    exportPunishmentsExcel,
    addBulkPunishments,
} from "../../controllers/admin/punishmentController.js";

import userAuth from "../../middleware/userAuth.js";
import adminAuth from "../../middleware/adminAuth.js";

const router = express.Router();

// ========================================
// PUNISHMENT ROUTES
// Base URL: /api/admin/punishments
// ========================================

router.get("/", userAuth, adminAuth, getAllPunishments);
router.get("/export/excel",userAuth,adminAuth,exportPunishmentsExcel);
router.post("/bulk", userAuth, adminAuth, addBulkPunishments);
router.get("/:punishment_id", userAuth, adminAuth, getPunishmentById);

router.post("/", userAuth, adminAuth, addPunishment);

router.put("/:punishment_id", userAuth, adminAuth, updatePunishment);
router.delete("/:punishment_id",userAuth, adminAuth, deletePunishment);

export default router;
