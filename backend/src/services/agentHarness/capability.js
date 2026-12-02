export function defineCapability({ name, description, effect, input, modelInput, authorize, prepare, execute, verify, requiresEvidence = true, outputFields,outputTitle,deliveryKind="operation",evidenceFrom=[] }) {
  if (typeof name !== "string" || !name.trim() || typeof description !== "string" || !description.trim()
    || !["read", "write"].includes(effect) || typeof input?.parse !== "function" || typeof execute !== "function"
    || [authorize, prepare, verify].some((handler) => handler !== undefined && typeof handler !== "function")) {
    throw new TypeError("Invalid Harness capability registration");
  }
  if(!Array.isArray(evidenceFrom)||evidenceFrom.some(name=>typeof name!=="string"||!name.trim()))throw new TypeError("Invalid evidence sources");
  if(!["operation","automation","schedule"].includes(deliveryKind))throw new TypeError("Invalid delivery kind");
  if(outputTitle!==undefined&&(typeof outputTitle!=='string'||!outputTitle.trim()||outputTitle.length>200))throw new TypeError('Invalid output title');
  if(outputFields&&(typeof outputFields!=='object'||Array.isArray(outputFields)||Object.values(outputFields).some(label=>typeof label!=='string'||!label.trim()||label.length>200)))throw new TypeError('Invalid output field declaration');
  return Object.freeze({ evidenceFrom:Object.freeze([...evidenceFrom]),deliveryKind,outputTitle,outputFields:outputFields?Object.freeze({...outputFields}):undefined,name, description, effect, input, modelInput, authorize, prepare, execute, verify, requiresEvidence });
}

export async function invokeCapability(capability, rawArgs, context, { signal = context?.signal, phase = "execute" } = {}) {
  if (!["execute", "prepare", "verify"].includes(phase) || typeof capability[phase] !== "function") {
    throw new TypeError(`Unsupported Harness capability phase: ${phase}`);
  }
  signal?.throwIfAborted();
  const args = capability.input.parse(rawArgs);
  const execution = { ...context, signal };
  if (capability.authorize && await capability.authorize(args, execution) !== true) {
    throw Object.assign(new Error("Capability is not authorized"), { code: "FORBIDDEN" });
  }
  signal?.throwIfAborted();
  return capability[phase](args, execution);
}
