import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { hasLabRoadmapAccess, readRoadmap } from "../services/labRoadmap.js";

export const labRoadmapRouter = Router();
labRoadmapRouter.get("/", (req,res,next)=>{
  res.set("Cache-Control","private, no-store").vary("Authorization");
  next();
}, requireAuth, async(req,res)=>{
  if(!await hasLabRoadmapAccess(req.user)){
    return res.status(403).json({error:"FORBIDDEN",message:"此账号没有开发路线图查看权限"});
  }
  try { return res.json(await readRoadmap()); }
  catch { return res.status(503).json({error:"ROADMAP_UNAVAILABLE",message:"路线图暂时不可用，请稍后重试"}); }
});
