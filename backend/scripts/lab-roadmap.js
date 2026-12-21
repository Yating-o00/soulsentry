import "dotenv/config";
import { readFileSync } from "node:fs";
import { installRoadmap, setViewer } from "../src/services/labRoadmap.js";

async function resolveMember(prisma, input, mode) {
  if (mode === "--by-id" && /^[a-zA-Z0-9_-]{1,128}$/.test(input)) {
    return prisma.user.findUnique({ where: { id: input }, select: { id: true } });
  }
  // SQLite NOCASE is limited to ASCII. For other addresses use the verified ID.
  if (mode !== undefined || !/^[\x21-\x7e]+$/.test(input) || !/^[^@]+@[^@]+$/.test(input)) {
    throw new Error("Invalid member");
  }
  const matches = await prisma.$queryRaw`
    SELECT id, email FROM "User" WHERE email = ${input} COLLATE NOCASE LIMIT 2
  `;
  if (matches.length !== 1 || matches[0].email !== input) {
    throw new Error("Unknown or ambiguous member");
  }
  return matches[0];
}

const [action, mode, ...extra] = process.argv.slice(2);
try {
  if (extra.length) throw new Error("Unexpected arguments");
  if (action === "import" && mode === undefined) {
    await installRoadmap(readFileSync(0, "utf8"));
  } else if (["grant", "revoke"].includes(action)) {
    const input = readFileSync(0, "utf8").trim();
    const { prisma } = await import("../src/lib/prisma.js");
    try {
      const member = await resolveMember(prisma, input, mode);
      if (!member) throw new Error("Unknown member");
      await setViewer(member.id, action === "grant");
    } finally {
      await prisma.$disconnect();
    }
  } else {
    throw new Error("Invalid action");
  }
  console.log("Roadmap " + action + " completed");
} catch {
  console.error("Roadmap operation failed. Check the action, exact unique email or verified --by-id input, directory and service configuration.");
  process.exitCode = 1;
}
