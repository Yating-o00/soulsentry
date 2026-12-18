import { prisma } from '../src/lib/prisma.js';
import { tickAutomations } from '../src/services/assistantAutomation/worker.js';
import { createGeneralAssistant } from '../src/services/generalAssistant.js';

if(process.env.GENERAL_ASSISTANT_WORKER_ENABLED!=='1')throw new Error('GENERAL_ASSISTANT_WORKER_ENABLED must be explicitly enabled');
const once=process.argv.includes('--once');
async function tick(){await tickAutomations(prisma,{run:createGeneralAssistant({db:prisma}),enqueue:process.env.GENERAL_ASSISTANT_ENQUEUE_ENABLED!=='0',claim:process.env.GENERAL_ASSISTANT_CLAIM_ENABLED!=='0',deliver:process.env.GENERAL_ASSISTANT_DELIVERY_ENABLED!=='0'});}
try{
  do{
    try{await tick();}catch(error){console.error('[assistantWorker]',error.code??error.name);if(once)throw error;}
    if(!once)await new Promise(resolve=>setTimeout(resolve,10000));
  }while(!once);
}finally{await prisma.$disconnect();}
