import express from "express";
import { uploadFiles, uploadQuestionImages } from "../controller/utilController.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

router.post("/upload", authMiddleware, uploadFiles);
router.post("/upload-images", authMiddleware, uploadQuestionImages);

export default router;
