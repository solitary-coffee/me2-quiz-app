import { publicMaintenanceGate } from './_shared/maintenance.js';
import { blockResponseForRequest } from './_shared/ip-block.js';
import { isPublicPath, notFoundResponse } from './_shared/public-paths.js';

export async function onRequest(context) {
  if (!isPublicPath(new URL(context.request.url).pathname)) return notFoundResponse(context.request);
  const blockedResponse = await blockResponseForRequest(context.request, context.env);
  if (blockedResponse) return blockedResponse;
  const maintenance = await publicMaintenanceGate(context.request, context.env, 'me2');
  if (maintenance) return maintenance;
  return context.next();
}
