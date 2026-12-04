import express from "express";

import {
    // Personnel
  

    // Leaves
    getAllLeaves,
    getLeaveById,
    addLeave,
    updateLeave,
    deleteLeave,
    exportPersonnelLeaveReportExcel,
    addBulkLeaves,
   
} from "../../controllers/admin/leaveController.js";

import userAuth from "../../middleware/userAuth.js";
import adminAuth from "../../middleware/adminAuth.js";
// import createUploader from "../../utils/upload.js";

const router = express.Router();
// const upload = createUploader();
// ========================================
// LEAVE ROUTES
// Base URL: /api/admin/personnel/leaves
// ========================================
router.get("/", userAuth, adminAuth, getAllLeaves);

router.get("/export/excel", userAuth, adminAuth, exportPersonnelLeaveReportExcel);

// Bulk route first
router.post("/bulk", userAuth, adminAuth, addBulkLeaves);

// Individual leave routes
router.get("/:leave_id", userAuth, adminAuth, getLeaveById);
router.post("/", userAuth, adminAuth, addLeave);
router.put("/:leave_id", userAuth, adminAuth, updateLeave);
router.delete("/:leave_id", userAuth, adminAuth, deleteLeave);




export default router;