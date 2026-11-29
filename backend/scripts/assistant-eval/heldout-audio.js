// Held out until the general core was frozen at a11c6af. Synthetic tool domain.
import { z } from 'zod';
import { defineCapability } from '../../src/services/agentHarness/capability.js';
import { assertRequestLease } from '../../src/services/assistantReplay.js';

const reject = () => { throw Object.assign(new Error('Track preconditions changed'), {code:'precondition_changed'}); };
const publicTrack = row => ({...row, rate:Number(row.rate), version:Number(row.version)});
function compatible(rows,args) {
  const left=rows.find(row=>row.id===args.leftId), right=rows.find(row=>row.id===args.rightId);
  if(!left || !right || left.id===right.id || left.pairId || right.pairId || left.rate!==right.rate || left.version!==args.leftVersion || right.version!==args.rightVersion)reject();
  return {left,right};
}

export function heldoutAudioCapabilities(db) {
  const read=defineCapability({name:'find_audio_tracks',effect:'read',description:'查询本人录音工程中可配对的音轨，返回采样率、版本和占用状态。',
    input:z.object({}).strict(),modelInput:{type:'object',properties:{},additionalProperties:false},
    async execute(_args,{actorId}) {
      return (await db.$queryRawUnsafe('SELECT * FROM EvalAudioTrack WHERE userId = ?',actorId)).map(publicTrack);
    },
  });
  const input=z.object({leftId:z.string(),leftVersion:z.number().int(),rightId:z.string(),rightVersion:z.number().int()}).strict();
  const write=defineCapability({name:'pair_audio_tracks',effect:'write',description:'将同账号、未占用且采样率一致的两条轨按左右顺序组成一个立体声对。必须使用查询所得版本。',input,
    modelInput:{type:'object',required:['leftId','leftVersion','rightId','rightVersion'],properties:{leftId:{type:'string'},leftVersion:{type:'integer'},rightId:{type:'string'},rightVersion:{type:'integer'}}},
    prepare(args,{actorId,evidence}) {
      const {left,right}=compatible(evidence.filter(row=>row.userId===actorId),args);
      return {summary:`左声道「${left.title}」，右声道「${right.title}」，采样率 ${left.rate} Hz。`};
    },
    async execute(args,{actorId,operationId,...requestContext}) {
      await db.$transaction(async tx=>{
        await assertRequestLease(tx,requestContext);
        if((await tx.$queryRawUnsafe('SELECT id FROM EvalAudioPair WHERE id = ? AND userId = ?',operationId,actorId)).length)return;
        const rows=(await tx.$queryRawUnsafe('SELECT * FROM EvalAudioTrack WHERE userId = ? AND id IN (?, ?)',actorId,args.leftId,args.rightId)).map(publicTrack);
        const {left}=compatible(rows,args);
        await tx.$executeRawUnsafe('UPDATE EvalAudioTrack SET pairId = ?, version = version + 1 WHERE userId = ? AND id IN (?, ?)',operationId,actorId,args.leftId,args.rightId);
        await tx.$executeRawUnsafe('INSERT INTO EvalAudioPair (id,userId,leftId,rightId,rate) VALUES (?,?,?,?,?)',operationId,actorId,args.leftId,args.rightId,left.rate);
      });
    },
    async verify(args,{actorId,operationId}) {
      const [pair]=await db.$queryRawUnsafe('SELECT * FROM EvalAudioPair WHERE id = ? AND userId = ?',operationId,actorId);
      if(!pair)return null;
      const rows=await db.$queryRawUnsafe('SELECT id FROM EvalAudioTrack WHERE userId = ? AND pairId = ? AND id IN (?, ?)',actorId,operationId,args.leftId,args.rightId);
      return rows.length===2 ? {operationId,summary:'左右音轨已配对。',pair:{id:pair.id,leftId:pair.leftId,rightId:pair.rightId,rate:Number(pair.rate)}} : null;
    },
  });
  return [read,write];
}

export const audioFixtureSchema=`
CREATE TABLE EvalAudioTrack (id TEXT PRIMARY KEY,userId TEXT NOT NULL,title TEXT NOT NULL,rate INTEGER NOT NULL,version INTEGER NOT NULL,pairId TEXT);
CREATE TABLE EvalAudioPair (id TEXT PRIMARY KEY,userId TEXT NOT NULL,leftId TEXT NOT NULL,rightId TEXT NOT NULL,rate INTEGER NOT NULL);
`;
