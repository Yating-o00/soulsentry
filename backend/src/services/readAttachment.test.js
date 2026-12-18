import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import JSZip from "jszip";
import { decodeRtfText, extractFileText, readAttachmentText, reflowPdfText } from "./readAttachment.js";

test("PDF 软换行会接回同一段，句末才分段", () => {
  const text = reflowPdfText("第一段第一行\n第一段第二行。\n第一段第三行\n\n第二段。");
  assert.equal(text, "第一段第一行第一段第二行。\n\n第一段第三行\n\n第二段。");
});

test("RTF 的 GBK 十六进制转义会还原成中文", () => {
  // 「论文」的 GBK 编码是 C2 DB CE C4
  const decoded = decodeRtfText("{\\rtf1\\ansi \\'c2\\'db\\'ce\\'c4\\par 第二段}");
  assert.match(decoded, /论文/);
  assert.match(decoded, /第二段/);
});

test("RTF 的 unicode 转义会还原成中文", () => {
  const decoded = decodeRtfText("{\\rtf1 \\u35770?\\u25991?\\par}");
  assert.match(decoded, /论文/);
});

async function extractUploaded(fileName, content) {
  const uploadDir = path.resolve(process.cwd(), "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  const diskName = `test-${crypto.randomUUID()}-${fileName}`;
  const diskPath = path.join(uploadDir, diskName);
  fs.writeFileSync(diskPath, content);
  try {
    return await extractFileText(`/uploads/${diskName}`, diskName, { preserveLines: true });
  } finally {
    fs.rmSync(diskPath, { force: true });
  }
}

async function readUploadedAttachment(diskFileName, content, attachmentName = diskFileName) {
  const uploadDir = path.resolve(process.cwd(), "uploads");
  fs.mkdirSync(uploadDir, { recursive: true });
  const diskName = `test-${crypto.randomUUID()}-${diskFileName}`;
  const diskPath = path.join(uploadDir, diskName);
  fs.writeFileSync(diskPath, content);
  try {
    return await readAttachmentText(
      { url: `/uploads/${diskName}`, name: attachmentName, type: "application/octet-stream" },
      { preserveLines: true }
    );
  } finally {
    fs.rmSync(diskPath, { force: true });
  }
}

test("超长文件名会保留扩展名，不会误判为不支持的类型", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    "<w:document><w:body><w:p><w:r><w:t>长文件名论文正文仍然可以读取。</w:t></w:r></w:p></w:body></w:document>"
  );
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const longName = `${"Measurement_of_optical_fibers_".repeat(6)}paper.docx`;
  assert.ok(longName.length > 120);
  const text = await readUploadedAttachment("long-name.docx", buffer, longName);
  assert.match(text, /长文件名论文正文仍然可以读取/);
  assert.doesNotMatch(text, /不支持的文件类型/);
});

test("展示名没有扩展名时，会用磁盘文件的扩展名提取", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    "<w:document><w:body><w:p><w:r><w:t>没有扩展名也能读取。</w:t></w:r></w:p></w:body></w:document>"
  );
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  const text = await readUploadedAttachment("no-extension.docx", buffer, "paper-without-extension");
  assert.match(text, /没有扩展名也能读取/);
});

test("docx/WPS 兜底能按段落抽出文字", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    "<w:document><w:body><w:p><w:r><w:t>第一章 研究背景</w:t></w:r></w:p><w:p><w:r><w:t>论文需要逐句对照文献。</w:t></w:r></w:p></w:body></w:document>"
  );
  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  for (const name of ["sample.docx", "sample.wps"]) {
    const text = await extractUploaded(name, buffer);
    assert.match(text, /第一章 研究背景/);
    assert.match(text, /论文需要逐句对照文献/);
  }
});

test("pptx/odt 能读出文字，CAJ 给出可照做的提示", async () => {
  const pptx = new JSZip();
  pptx.file(
    "ppt/slides/slide1.xml",
    "<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>第一页 研究背景</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>"
  );
  const pptxBuffer = await pptx.generateAsync({ type: "nodebuffer" });
  assert.match(await extractUploaded("slides.pptx", pptxBuffer), /第一页 研究背景/);

  const odt = new JSZip();
  odt.file("content.xml", "<office:document><text:p>开放文档正文</text:p></office:document>");
  const odtBuffer = await odt.generateAsync({ type: "nodebuffer" });
  assert.match(await extractUploaded("paper.odt", odtBuffer), /开放文档正文/);

  const caj = await extractUploaded("paper.caj", Buffer.from("CAJ"));
  assert.match(caj, /CAJ/);
  assert.match(caj, /导出 PDF/);
});
