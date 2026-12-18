// Fault-injection runner: synthetic databases only, never a production worker.
if(process.env.NODE_ENV!=='test'||!process.env.DATABASE_URL?.includes('soulsentry-harness-eval-'))throw new Error('Synthetic test database required');
const {prisma}=await import('../../src/lib/prisma.js');
const {tickAutomations}=await import('../../src/services/assistantAutomation/worker.js');
const [stamp,crash]=process.argv.slice(2),hooks={};
if(crash)hooks[crash]=()=>process.exit(73);
try{
 for(let attempt=0;attempt<10;attempt++){
  try{await tickAutomations(prisma,{now:new Date(stamp),hooks});break;}
  catch(error){if(!['P1008','P2028','P2034','P2002'].includes(error.code)||attempt===9)throw error;await new Promise(resolve=>setTimeout(resolve,20));}
 }
}finally{await prisma.$disconnect();}
