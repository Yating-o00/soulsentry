// 反馈与联系：保存用户反馈，并异步发送到产品邮箱。
// 邮件失败不回滚反馈；响应明确告诉前端邮件是否真正发出，避免“假成功”。
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { sendFeedbackMail } from "../services/feedbackMail.js";

export const feedbackRouter = Router();

feedbackRouter.use(requireAuth);

const feedbackSchema = z.object({
  type: z.enum(["bug", "feature", "other"]).optional().default("other"),
  content: z.string().trim().min(1).max(4000),
  contact_info: z.string().trim().min(1).max(200),
  images: z.array(z.string().trim().min(1).max(1000)).max(5).optional().default([]),
  page: z.string().trim().max(300).optional().default(""),
});

feedbackRouter.post("/", async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: "INVALID_INPUT", details: parsed.error.flatten() });
  }
  const { type, content, contact_info, images, page } = parsed.data;

  let feedback;
  try {
    feedback = await prisma.feedback.create({
      data: {
        userId: req.user.id,
        type,
        content,
        contactInfo: contact_info,
        ...(images.length > 0 ? { images } : {}),
      },
    });
  } catch (error) {
    console.error("[feedback] 保存反馈失败:", error?.message || error);
    return res.status(500).json({ error: "SAVE_FAILED", message: "反馈保存失败，请稍后重试" });
  }

  let mail = { sent: false, reason: "not_configured" };
  try {
    mail = await sendFeedbackMail({ feedback, user: req.user, page });
  } catch (error) {
    console.error("[feedback] 邮件通知失败:", error?.message || error);
    mail = { sent: false, reason: "send_failed" };
  }

  return res.status(201).json({
    ok: true,
    feedback_id: feedback.id,
    email_sent: mail.sent === true,
    email_status: mail.sent ? "sent" : mail.reason || "not_configured",
  });
});
