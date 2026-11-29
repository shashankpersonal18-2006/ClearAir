import { handleApiRequest, type WorkerEnv } from "../../worker/api.ts";

interface PagesContext {
  request: Request;
  env: WorkerEnv;
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  return handleApiRequest(context.request, context.env);
};
