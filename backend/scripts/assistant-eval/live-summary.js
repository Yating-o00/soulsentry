import {aggregateTrials} from './live-cases.js';
const percentile=(values,p)=>values.length?[...values].sort((a,b)=>a-b)[Math.max(0,Math.ceil(values.length*p)-1)]:null;
export function summarizeTrials(trials){
 const groups={};
 for(const trial of trials){
  const group=groups[trial.category]??={trials:0,passed:0,latencies:[],attempts:0,logicalCalls:0,missingUsage:0,tokens:0,chargedCredits:0};
  group.trials++;if(trial.grade.pass)group.passed++;if(Number.isFinite(trial.elapsedMs))group.latencies.push(trial.elapsedMs);
  group.attempts+=(trial.actualAttempts??[]).length;
  if(!trial.usage||trial.usage.missingUsage)group.missingUsage++;
  if(trial.usage){group.logicalCalls+=trial.usage.logicalCalls??0;group.tokens+=trial.usage.totalTokens??0;}
  group.chargedCredits+=trial.counts?.chargedCredits??0;
 }
 const byCase=new Map();for(const trial of trials){const list=byCase.get(trial.case)??[];list.push(trial.grade.pass);byCase.set(trial.case,list);}
 return {trials:trials.length,passed:trials.filter(t=>t.grade.pass).length,casesWithAllRepeatsPassing:[...byCase.values()].filter(v=>v.every(Boolean)).length,totalCases:byCase.size,categories:aggregateTrials(trials),metrics:Object.fromEntries(Object.entries(groups).map(([name,{latencies,...values}])=>[name,{...values,p50Ms:percentile(latencies,.5),p95Ms:percentile(latencies,.95)}])),percentileMethod:'nearest_rank',humanSemanticReview:'pending'};
}
