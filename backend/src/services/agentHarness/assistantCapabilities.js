import {ownedTaskCapabilities} from './taskCapabilities.js';
import {createCapabilities} from './createCapabilities.js';
import {recordCapabilities} from './recordCapabilities.js';
import {scheduleCapabilities} from './scheduleCapabilities.js';
import {browserCapabilities} from './browserCapability.js';
import {automationCapabilities} from '../assistantAutomation/capabilities.js';

// Trusted server code registers adapters here. Model/user text cannot register
// tools or widen the account's enabled capability groups.
const extensions=new Set();
export function registerAssistantCapabilities(factory){extensions.add(factory);return ()=>extensions.delete(factory);}
export function assistantCapabilities(db){
 const enabled=new Set((process.env.GENERAL_ASSISTANT_CAPABILITIES??'records,schedule,automation,browser').split(',').map(x=>x.trim()));
 const groups={records:()=>[...ownedTaskCapabilities(db),...createCapabilities(db),...recordCapabilities(db)],schedule:()=>scheduleCapabilities(db),automation:()=>automationCapabilities(db),browser:()=>browserCapabilities(db)};
 return [...Object.entries(groups).flatMap(([group,factory])=>enabled.has(group)?factory():[]),...Array.from(extensions).flatMap(factory=>factory(db))];
}
