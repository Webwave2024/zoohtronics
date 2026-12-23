import express from "express";
import { rateLimit } from "express-rate-limit";
import * as inquiryController from "../controllers/inquiry.controller.js";
import validate from "../middleware/validate.js";
import asyncHandler from "../utils/async-handler.js";
import { inquiryRequest } from "../validation/schemas.js";

const router = express.Router();
const inquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many inquiries submitted. Try again later." },
});

router.post(
  "/",
  inquiryLimiter,
  validate(inquiryRequest),
  asyncHandler(inquiryController.createInquiry),
);

export default router;
