import {z} from 'zod';
export const contractSchema=z.object({
 goal:z.string().min(1).max(2000),
 deliverables:z.array(z.object({kind:z.enum(['content','account','schedule','automation','operation']),description:z.string().min(1).max(2000),stage:z.enum(['content','preview','execute']).optional(),capability:z.preprocess(v=>v===''?undefined:v,z.string().min(1).max(128).optional())}).strict()).min(1).max(20),
 requirements:z.array(z.object({description:z.string().min(1).max(2000),strength:z.enum(['hard','preference','assumption']),source:z.enum(['current_user','history','memory','inference'])}).strict()).max(50).default([]),
 executionSubject:z.enum(['user','system','mixed']).optional(),
}).strict();
