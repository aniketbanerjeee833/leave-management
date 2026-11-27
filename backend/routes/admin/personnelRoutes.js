import express from "express";

import {
    // Personnel
    getAllPersonnel,
    getPersonnelById,
    updatePersonnel,

    // Leaves
    getAllLeaves,
    getLeaveById,
    addLeave,
    updateLeave,
    deleteLeave,
    
    exportAllPersonnelReportExcel,
    getPersonnelBatches,
} from "../../controllers/admin/personnelController.js";

import userAuth from "../../middleware/userAuth.js";
import adminAuth from "../../middleware/adminAuth.js";
import createUploader from "../../utils/upload.js";

const router = express.Router();
const upload = createUploader();
// ========================================
// LEAVE ROUTES
// Base URL: /api/admin/personnel/leaves
// ========================================

router.get("/leaves", userAuth, adminAuth, getAllLeaves);
//router.get("/leaves/export/excel",userAuth,adminAuth,exportPersonnelLeaveReportExcel);

router.get("/leaves/:leave_id", userAuth, adminAuth, getLeaveById);

router.post("/leaves", userAuth, adminAuth, addLeave);

router.put("/leaves/:leave_id", userAuth, adminAuth, updateLeave);

router.delete("/leaves/:leave_id", userAuth, adminAuth, deleteLeave);

// ========================================
// PERSONNEL ROUTES
// Base URL: /api/admin/personnel
// ========================================

router.get("/", userAuth, adminAuth, getAllPersonnel);
router.get("/batches",userAuth, adminAuth, getPersonnelBatches);
router.get("/export/excel",userAuth,adminAuth,exportAllPersonnelReportExcel);
router.get("/:personnel_id", userAuth, adminAuth, getPersonnelById);


router.put("/:personnel_id",upload.single("personnel_image"), updatePersonnel);


export default router;