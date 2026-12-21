import "dotenv/config";
import { readFileSync } from "node:fs";
import { installRoadmap, setViewer } from "../src/services/labRoadmap.js";
const action=process.argv[2];
try {
  if(action==="import"){
    await installRoadmap(readFileSync(0,"utf8"));
  }else if(["grant","revoke"].includes(action)){
    const email=readFileSync(0,"utf8").trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error("Invalid member");
    const {prisma}=await import("../src/lib/prisma.js");
    try {
      const user=await prisma.user.findUnique({where:{email},select:{id:true}});
      if(!user)throw new Error("Unknown member");
      await setViewer(user.id,action==="grant");
    } finally {await prisma.$disconnect();}
  }else throw new Error("Invalid action");
  console.log("Roadmap "+action+" completed");
} catch {
  console.error("Roadmap operation failed. Check the action, stdin, existing account, data directory and service configuration.");
  process.exitCode=1;
}
