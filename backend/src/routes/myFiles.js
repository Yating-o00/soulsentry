import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import express, { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { verifyAccessToken } from "../lib/jwt.js";
import { createPrivateFile } from "../services/myFileCreation.js";
import {
  fileMetadata, listFiles, readDownload, readFile,
} from "../services/myFiles.js";

export const myFilesRouter = Router();
myFilesRouter.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
myFilesRouter.use(async (req, res, next) => {
  const header = req.headers.authorization || "";
  if (header.startsWith("Bearer ")) {
    let identity;
    try {
      identity = verifyAccessToken(header.slice(7));
    } catch {
      return res.status(401).json({ error: "UNAUTHORIZED", message: "访问令牌无效" });
    }
    const user = await prisma.user.findUnique({ where: { id: identity.sub }, select: { id: true } });
    if (user) {
      req.user = user;
      return next();
    }
  }
  return res.status(401).json({ error: "UNAUTHORIZED", message: "需要有效的登录会话" });
});
myFilesRouter.use(express.json({
  limit: "2mb",
  verify(req, _res, buffer, encoding) {
    if (req.method !== "POST" || req.path !== "/") return;
    const json = new TextDecoder(encoding).decode(buffer);
    // JSON.parse collapses duplicate keys. Count top-level request IDs before parsing.
    let depth = 0;
    let requestIds = 0;
    for (const [token, key] of json.matchAll(/("(?:[^"\\]|\\[\s\S])*")\s*:|"(?:[^"\\]|\\[\s\S])*"|[{}\[\]]/g)) {
      if (key && depth === 1 && JSON.parse(key) === "request_id" && ++requestIds > 1) {
        req.hasDuplicateFileRequestId = true;
        break;
      }
      if (token === "{" || token === "[") depth++;
      if (token === "}" || token === "]") depth--;
    }
  },
}));

const metadata = {
  name: z.string().trim().min(1).max(200),
  category: z.string().trim().min(1).max(80),
};
const version = z.number().int().min(1).max(2147483646);
const content = z.string().max(250000);
const request_id = z.string().uuid().transform(value => value.toLowerCase());
const textInput = z.object({ ...metadata, content, request_id }).strict();
const uploadInput = z.object({ ...metadata, request_id }).strict();
const editInput = z.object({ ...metadata, version, content: content.optional() }).strict();
const deleteInput = z.object({ version }).strict();

const maxUploadBytes = 10 * 1024 * 1024;
const extensions = new Set([
  ".txt", ".md", ".csv", ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".rtf", ".odt", ".ods", ".odp",
  ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".tif", ".tiff", ".heic", ".heif", ".avif",
]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxUploadBytes + 1, files: 1, fields: 4, fieldSize: 4096, parts: 6 },
}).single("file");

function receiveUpload(req, res, next) {
  if (!req.is("multipart/form-data")) return next();
  upload(req, res, error => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "FILE_TOO_LARGE" });
    return res.status(400).json({ error: "INVALID_UPLOAD", message: "请检查上传内容，并只提交一个有效的请求编号。" });
  });
}

function fileName(value) {
  return String(value || "").split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, "").trim();
}

function uploadName(value) {
  // Browser multipart filename parameters use UTF-8 bytes. Busboy decodes its
  // ordinary filename parameter as Latin-1, while filename* can already be Unicode.
  if (/[^\u0000-\u00ff]/u.test(value)) return fileName(value);
  try {
    return fileName(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.from(value, "latin1")));
  } catch {
    return fileName(value);
  }
}

const invalid = res => res.status(400).json({ error: "INVALID_INPUT" });
const invalidRequestId = res => res.status(400).json({
  error: "INVALID_REQUEST_ID",
  message: "新建或上传文件需要且只能提交一个有效的请求编号（UUID）。请重新发起保存。",
});
const missing = res => res.status(404).json({ error: "NOT_FOUND" });
const concurrent = res => res.status(409).json({ error: "FILE_VERSION_CONFLICT" });

function mutation(handler) {
  return async (req, res) => {
    try {
      return await handler(req, res);
    } catch (error) {
      if (["P2002", "P2034", "P2028", "P1008"].includes(error.code)) return concurrent(res);
      throw error;
    }
  };
}

myFilesRouter.get("/", async (req, res) => {
  res.json({ files: await listFiles(prisma, req.user.id) });
});

myFilesRouter.get("/:id/download", async (req, res) => {
  const result = await prisma.$transaction(tx => readDownload(tx, req.user.id, req.params.id));
  if (!result) return missing(res);
  res.attachment(fileName(result.name) || "download.txt");
  res.set("Content-Type", "application/octet-stream");
  return res.send(result.bytes);
});

myFilesRouter.get("/:id", async (req, res) => {
  const result = await prisma.$transaction(tx => readFile(tx, req.user.id, req.params.id, { detail: true }));
  if (!result) return missing(res);
  return res.json(result);
});

myFilesRouter.post("/", receiveUpload, async (req, res) => {
  if (req.hasDuplicateFileRequestId || !request_id.safeParse(req.body?.request_id).success) {
    return invalidRequestId(res);
  }
  const multipart = req.is("multipart/form-data");
  const parsed = (multipart ? uploadInput : textInput).safeParse(req.body);
  if (!parsed.success || (multipart && !req.file?.size)) return invalid(res);
  const kind = multipart ? "upload" : "text";
  const { request_id: requestId, ...fields } = parsed.data;
  const data = { ...fields, kind, id: kind + ":" + randomUUID(), userId: req.user.id };
  if (multipart) {
    if (req.file.size > maxUploadBytes) return res.status(413).json({ error: "FILE_TOO_LARGE" });
    const originalName = uploadName(req.file.originalname);
    if (originalName.length > 255 || !extensions.has(extname(originalName).toLowerCase())) {
      return res.status(415).json({ error: "UNSUPPORTED_FILE_TYPE" });
    }
    Object.assign(data, { originalName, size: req.file.size, bytes: req.file.buffer });
  }
  const result = await createPrivateFile(prisma, data, requestId);
  if (result.status === 404) return missing(res);
  if (result.status === 409) return res.status(409).json({ error: result.error });
  return res.status(201).json({ file: fileMetadata(result.row) });
});

myFilesRouter.patch("/:id", mutation(async (req, res) => {
  const parsed = editInput.safeParse(req.body);
  if (!parsed.success) return invalid(res);
  const { version: expected, ...changes } = parsed.data;
  const userId = req.user.id;
  const id = req.params.id;
  const result = await prisma.$transaction(async tx => {
    const current = await readFile(tx, userId, id);
    if (!current) return { status: 404 };
    const { file } = current;
    if (changes.content !== undefined && file.kind !== "text") return { status: 400 };
    if (file.version !== expected) return { status: 409 };

    const changed = await tx.privateFile.updateMany({
      where: { userId, id, version: expected },
      data: { ...changes, version: { increment: 1 } },
    });
    if (changed.count !== 1) return { status: 409 };
    return { status: 200, result: await readFile(tx, userId, id) };
  });
  if (result.status === 404) return missing(res);
  if (result.status === 400) return invalid(res);
  if (result.status === 409) return concurrent(res);
  return res.json({ file: result.result.file });
}));

myFilesRouter.delete("/:id", mutation(async (req, res) => {
  const parsed = deleteInput.safeParse(req.body);
  if (!parsed.success) return invalid(res);
  const userId = req.user.id;
  const id = req.params.id;
  const status = await prisma.$transaction(async tx => {
    const current = await readFile(tx, userId, id);
    if (!current) return 404;
    const deleted = await tx.privateFile.deleteMany({ where: { userId, id, version: parsed.data.version } });
    return deleted.count === 1 ? 204 : 409;
  });
  if (status === 404) return missing(res);
  if (status === 409) return concurrent(res);
  return res.status(204).end();
}));

myFilesRouter.use((_req, res) => missing(res));
myFilesRouter.use((error, _req, res, next) => {
  if (error.type === "entity.too.large") return res.status(413).json({ error: "PAYLOAD_TOO_LARGE" });
  if (error.type === "entity.verify.failed") return invalid(res);
  if (error instanceof SyntaxError && error.status === 400) return invalid(res);
  return next(error);
});
