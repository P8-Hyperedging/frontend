import { serveFile } from "@std/http/file-server";
import { exists } from "@std/fs";
import { getValue, hasValue } from "./optional.ts";
import { Router, UrlMethod } from "./router.ts";
import { Logger } from "@deno-library/logger";
import { get_database_schema } from "./services/schema_service.ts";
import {
  get_box_plot_data,
  get_hyperparameter_tuning_data,
  get_model_names,
  get_model_outputs,
  get_parameters,
  resultsAccData,
  resultsSpeedData,
} from "./services/model_output_service.ts";
import { NotFound } from "./responses.ts";
import { WebSocketBridge } from "./services/websocket_bridge.ts";
import { get_jobs } from "./controllers/job_controller.ts";
import { runJobsAsync } from "./workers/job_worker.ts";
import post_train from "./controllers/train_controller.ts";
import { get_model_results } from "./services/results.ts";

const router = new Router();
const logger = new Logger();
const wsBridge = new WebSocketBridge(logger);

router.registerGetRoute("/api/get-database-schema", get_database_schema);
router.registerGetRoute("/api/get-model-outputs", get_model_outputs);
router.registerGetRoute("/api/model-results", get_model_results);
router.registerGetRoute("/api/jobs", get_jobs);
router.registerGetRoute("/api/get-parameters", get_parameters);
router.registerGetRoute("/api/get-model-names", get_model_names);
router.registerPostRoute("/api/train", post_train);
router.registerGetRoute("/api/get-box-plot-data", get_box_plot_data);
router.registerGetRoute("/api/results-data", resultsSpeedData);
router.registerGetRoute("/api/results-acc-data", resultsAccData);
router.registerGetRoute(
  "/api/get-hyperparameter-data",
  get_hyperparameter_tuning_data,
);

wsBridge.start();

if (Deno.env.get("RUN_JOBS") === "1") {
  runJobsAsync(wsBridge);
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  logger.debug(req.method + " " + url.pathname);
  const pathname = url.pathname;

  if (pathname === "/ws" && req.headers.get("upgrade") === "websocket") {
    return wsBridge.handleFrontendUpgrade(req);
  }

  const res = await router.route(pathname, req, req.method as UrlMethod);
  if (hasValue(res)) {
    return getValue(res);
  }

  const filePath = pathname === "/" ? "/index.html" : pathname;
  const fullPath = `./public${filePath}`;

  if (await exists(fullPath)) {
    return await serveFile(req, fullPath);
  }

  return NotFound(`Failed to find: ${pathname}`);
});
