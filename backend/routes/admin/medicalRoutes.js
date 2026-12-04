import express from "express";

import {
    getAllMedicalLeaves,
    getMedicalLeaveById,
    addMedicalLeave,
    updateMedicalLeave,
    deleteMedicalLeave,
    exportMedicalLeavesExcel,
    addBulkMedicalLeaves,
} from "../../controllers/admin/medicalController.js";

import userAuth from "../../middleware/userAuth.js";
import adminAuth from "../../middleware/adminAuth.js";

const router = express.Router();

// Get all medical leave records
router.get("/", userAuth, adminAuth, getAllMedicalLeaves);
router.get("/export/excel", userAuth, adminAuth, exportMedicalLeavesExcel);
router.post("/bulk", userAuth, adminAuth, addBulkMedicalLeaves);
// Get single medical leave record
router.get("/:medical_leave_id", userAuth, adminAuth, getMedicalLeaveById);

// Add medical leave
router.post("/", userAuth, adminAuth, addMedicalLeave);

// Update medical leave
router.put("/:medical_leave_id", userAuth, adminAuth, updateMedicalLeave);
router.delete("/:medical_leave_id",userAuth, adminAuth, deleteMedicalLeave);

export default router;